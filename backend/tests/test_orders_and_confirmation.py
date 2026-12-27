"""Tests for cart math, secure confirmation IDs, order lifecycle, cancellation, and user isolation."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient

from app.models import Dish, Order, OrderConfirmation, Restaurant, utcnow
from app.services.orders import advance_order_status
from tests.conftest import make_eval_headers


def _pick_open_veg_dish(db_session, *, max_price: int = 250) -> Dish:
    return (
        db_session.query(Dish)
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .filter(
            Restaurant.is_open.is_(True),
            Restaurant.city == "Bengaluru",
            Dish.veg_type == "veg",
            Dish.price <= max_price,
        )
        .first()
    )


def test_confirmation_security_suite(client: TestClient, db_session):
    h1 = make_eval_headers(client, diet="veg", city="Bengaluru", budget=1000)
    h2 = make_eval_headers(client, diet="veg", city="Bengaluru", budget=1000)
    dish = _pick_open_veg_dish(db_session)

    # 1. Missing / fake confirmation ID rejected
    bad = client.post("/api/orders", headers=h1, json={"confirmation_id": "conf_does_not_exist"})
    assert bad.status_code == 422

    # 2. Add to cart and preview
    assert client.post("/api/cart/items", headers=h1, json={"dish_id": dish.id, "quantity": 1}).status_code == 200
    prev = client.post("/api/orders/preview", headers=h1, json={})
    assert prev.status_code == 200
    conf_id = prev.json()["confirmation_id"]
    assert conf_id.startswith("conf_")

    # 3. Cross-user confirmation rejected
    cross = client.post("/api/orders", headers=h2, json={"confirmation_id": conf_id})
    assert cross.status_code == 422

    # 4. Cart modification invalidates confirmation ID
    client.put(f"/api/cart/items/{dish.id}", headers=h1, json={"quantity": 2})
    stale = client.post("/api/orders", headers=h1, json={"confirmation_id": conf_id})
    assert stale.status_code == 409
    assert stale.json()["detail"]["code"] == "CART_MODIFIED"

    # 5. Expired confirmation rejected
    prev2 = client.post("/api/orders/preview", headers=h1, json={})
    exp_id = prev2.json()["confirmation_id"]
    row = db_session.get(OrderConfirmation, exp_id)
    row.expires_at = utcnow() - timedelta(minutes=1)
    db_session.commit()
    expired = client.post("/api/orders", headers=h1, json={"confirmation_id": exp_id})
    assert expired.status_code == 409
    assert expired.json()["detail"]["code"] == "CONFIRMATION_EXPIRED"

    # 6. Fresh confirmation succeeds once, replay fails
    prev3 = client.post("/api/orders/preview", headers=h1, json={})
    good_id = prev3.json()["confirmation_id"]
    placed = client.post("/api/orders", headers=h1, json={"confirmation_id": good_id})
    assert placed.status_code == 200
    order_id = placed.json()["order_id"]
    assert placed.json()["status"] == "PLACED"

    replay = client.post("/api/orders", headers=h1, json={"confirmation_id": good_id})
    assert replay.status_code == 409
    assert replay.json()["detail"]["code"] == "CONFIRMATION_ALREADY_USED"

    # 7. Cross-user order access rejected
    assert client.get(f"/api/orders/{order_id}", headers=h2).status_code == 404
    assert client.post(f"/api/orders/{order_id}/cancel", headers=h2, json={}).status_code == 404


def test_high_value_order_requires_extra_confirmation(client: TestClient, db_session):
    headers = make_eval_headers(client, diet="veg", city="Bengaluru", budget=5000)
    dish = (
        db_session.query(Dish)
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .filter(Restaurant.is_open.is_(True), Dish.veg_type == "veg", Dish.price >= 300)
        .first()
    )
    client.post("/api/cart/items", headers=headers, json={"dish_id": dish.id, "quantity": 10})
    prev = client.post("/api/orders/preview", headers=headers, json={})
    assert prev.status_code == 200
    assert prev.json()["requires_high_value_confirmation"] is True
    assert prev.json()["cart"]["total"] > 2000
    conf_id = prev.json()["confirmation_id"]

    blocked = client.post("/api/orders", headers=headers, json={"confirmation_id": conf_id, "high_value_confirmed": False})
    assert blocked.status_code == 422
    assert blocked.json()["detail"]["code"] == "HIGH_VALUE_CONFIRMATION_REQUIRED"

    ok = client.post("/api/orders", headers=headers, json={"confirmation_id": conf_id, "high_value_confirmed": True})
    assert ok.status_code == 200


def test_order_lifecycle_and_cancellation_rules(client: TestClient, db_session):
    headers = make_eval_headers(client, diet="veg", city="Bengaluru", budget=1000)
    dish = _pick_open_veg_dish(db_session)

    # Cancel while PLACED succeeds
    client.post("/api/cart/items", headers=headers, json={"dish_id": dish.id, "quantity": 1})
    c1 = client.post("/api/orders/preview", headers=headers, json={}).json()["confirmation_id"]
    o1 = client.post("/api/orders", headers=headers, json={"confirmation_id": c1}).json()["order_id"]
    cancel1 = client.post(f"/api/orders/{o1}/cancel", headers=headers, json={"reason": "Changed mind"})
    assert cancel1.status_code == 200
    assert cancel1.json()["status"] == "CANCELLED"

    # Advance another order to PREPARING -> cancellation blocked
    client.post("/api/cart/items", headers=headers, json={"dish_id": dish.id, "quantity": 1})
    c2 = client.post("/api/orders/preview", headers=headers, json={}).json()["confirmation_id"]
    o2 = client.post("/api/orders", headers=headers, json={"confirmation_id": c2}).json()["order_id"]
    order_row = db_session.get(Order, o2)
    assert advance_order_status(db_session, order_row) == "ACCEPTED"
    assert advance_order_status(db_session, order_row) == "PREPARING"

    blocked_cancel = client.post(f"/api/orders/{o2}/cancel", headers=headers, json={})
    assert blocked_cancel.status_code == 409
    assert blocked_cancel.json()["detail"]["code"] == "CANNOT_CANCEL"

    assert advance_order_status(db_session, order_row) == "OUT_FOR_DELIVERY"
    assert advance_order_status(db_session, order_row) == "DELIVERED"
    assert advance_order_status(db_session, order_row) is None

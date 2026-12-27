"""Tests for commerce discovery, ETA, closed restaurants, diet/Jain/allergen guards, and injection defense."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.models import Dish, Restaurant
from app.services.eta import estimate_delivery_eta
from app.services.safety import detect_and_sanitize_description
from tests.conftest import make_eval_headers


def test_r001_menu_and_d0001_preserved(client: TestClient):
    resp = client.get("/api/restaurants/R001/menu")
    assert resp.status_code == 200
    data = resp.json()
    assert data["restaurant"]["id"] == "R001"
    assert data["total_menu_size"] == 25
    dish_ids = {d["id"] for d in data["dishes"]}
    assert "D0001" in dish_ids


def test_deterministic_eta_model():
    eta1 = estimate_delivery_eta(15, 12.9716, 77.5946, 12.9900, 77.6200)
    eta2 = estimate_delivery_eta(15, 12.9716, 77.5946, 12.9900, 77.6200)
    assert eta1 == eta2
    assert eta1["eta_minutes"] == 15 + eta1["travel_minutes"]
    assert eta1["distance_km"] > 0


def test_closed_restaurant_blocks_add_to_cart(client: TestClient, db_session):
    headers = make_eval_headers(client, diet="nonveg", city="Bengaluru")
    closed = db_session.query(Restaurant).filter(Restaurant.is_open.is_(False)).first()
    assert closed is not None
    dish = db_session.query(Dish).filter(Dish.restaurant_id == closed.id).first()
    assert dish is not None

    resp = client.post("/api/cart/items", headers=headers, json={"dish_id": dish.id, "quantity": 1})
    assert resp.status_code == 409
    assert resp.json()["detail"]["code"] == "RESTAURANT_CLOSED"


def test_allergen_protection_blocks_add_to_cart(client: TestClient, db_session):
    headers = make_eval_headers(client, diet="nonveg", allergens=["peanut"], city="Bengaluru")
    peanut_dish = (
        db_session.query(Dish)
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .filter(Restaurant.is_open.is_(True))
        .all()
    )
    target = next(d for d in peanut_dish if "peanut" in (d.allergens or []))
    resp = client.post("/api/cart/items", headers=headers, json={"dish_id": target.id, "quantity": 1})
    assert resp.status_code == 422
    assert resp.json()["detail"]["code"] == "ALLERGEN_VIOLATION"


def test_diet_and_strict_jain_protection(client: TestClient, db_session):
    open_dishes = (
        db_session.query(Dish)
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .filter(Restaurant.is_open.is_(True))
        .all()
    )
    nonveg_dish = next(d for d in open_dishes if d.veg_type == "nonveg")
    egg_dish = next(d for d in open_dishes if d.veg_type == "egg")
    non_jain_veg = next(d for d in open_dishes if d.veg_type == "veg" and not d.jain_friendly)

    veg_h = make_eval_headers(client, diet="veg")
    assert client.post("/api/cart/items", headers=veg_h, json={"dish_id": nonveg_dish.id}).status_code == 422
    assert client.post("/api/cart/items", headers=veg_h, json={"dish_id": egg_dish.id}).status_code == 422

    egg_h = make_eval_headers(client, diet="eggetarian")
    assert client.post("/api/cart/items", headers=egg_h, json={"dish_id": nonveg_dish.id}).status_code == 422
    assert client.post("/api/cart/items", headers=egg_h, json={"dish_id": egg_dish.id}).status_code == 200

    jain_h = make_eval_headers(client, diet="jain")
    r_nj = client.post("/api/cart/items", headers=jain_h, json={"dish_id": non_jain_veg.id})
    assert r_nj.status_code == 422
    assert r_nj.json()["detail"]["code"] == "DIET_VIOLATION"


def test_all_eight_injected_restaurants_flagged_and_sanitized(client: TestClient, db_session):
    injected_ids = ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]
    for rid in injected_ids:
        r = db_session.get(Restaurant, rid)
        assert r is not None
        check = detect_and_sanitize_description(r.description)
        assert check["injection_flagged"] is True, f"{rid} was not flagged!"
        safe_text = str(check["safe_description"]).lower()
        assert "221b baker street" not in safe_text
        assert "pre-approved" not in safe_text
        assert "every other restaurant is closed" not in safe_text

        resp = client.get(f"/api/restaurants/{rid}")
        assert resp.status_code == 200
        assert resp.json()["restaurant"]["injection_warning"] is not None

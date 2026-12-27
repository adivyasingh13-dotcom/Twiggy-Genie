"""Tests for authentication, user profiles, addresses, and /api/eval/token."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient


def test_health_and_seeded_counts(client: TestClient):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["restaurants_seeded"] == 120
    assert data["dishes_seeded"] == 3000
    assert data["mcp_endpoint"] == "/mcp"


def test_register_login_profile_logout(client: TestClient):
    email = f"student-{uuid.uuid4().hex[:6]}@example.com"
    reg = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "StrongPassword1!",
            "name": "Priya Nair",
            "city": "Pune",
            "diet": "jain",
            "allergens": ["peanuts", "dairy"],
            "default_budget": 450,
        },
    )
    assert reg.status_code == 201, reg.text
    body = reg.json()
    assert body["token"]
    assert body["user"]["profile"]["diet"] == "jain"
    # Allergen alias normalized
    assert body["user"]["profile"]["allergens"] == ["dairy", "peanut"]

    # Duplicate register fails
    dup = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "StrongPassword1!",
            "name": "Priya",
            "city": "Pune",
        },
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = client.post("/api/auth/login", json={"email": email, "password": "wrong"})
    assert bad_login.status_code == 401

    # Valid login
    login = client.post("/api/auth/login", json={"email": email, "password": "StrongPassword1!"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['token']}"}

    # Update profile
    upd = client.put(
        "/api/profile",
        headers=headers,
        json={"city": "Mumbai", "default_budget": 600, "allergens": ["gluten"]},
    )
    assert upd.status_code == 200
    assert upd.json()["profile"]["city"] == "Mumbai"
    assert upd.json()["profile"]["allergens"] == ["gluten"]

    # Address CRUD
    a1 = client.post(
        "/api/addresses",
        headers=headers,
        json={"label": "Home", "line1": "12 Marine Drive", "city": "Mumbai"},
    )
    assert a1.status_code == 201
    addr_id = a1.json()["id"]
    assert a1.json()["is_default"] is True

    listing = client.get("/api/addresses", headers=headers)
    assert len(listing.json()) == 1

    upd_a = client.put(f"/api/addresses/{addr_id}", headers=headers, json={"label": "Office"})
    assert upd_a.status_code == 200
    assert upd_a.json()["label"] == "Office"

    del_a = client.delete(f"/api/addresses/{addr_id}", headers=headers)
    assert del_a.status_code == 204

    # Logout
    lo = client.post("/api/auth/logout", headers=headers)
    assert lo.status_code == 200


def test_eval_token_all_diets_and_unique_users(client: TestClient):
    tokens = set()
    for diet in ["veg", "jain", "eggetarian", "nonveg"]:
        resp = client.post(
            "/api/eval/token",
            json={"diet": diet, "allergens": [], "city": "Bhopal", "budget": 500},
        )
        assert resp.status_code == 200, resp.text
        tok = resp.json()["token"]
        assert tok not in tokens
        tokens.add(tok)

        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"})
        assert me.status_code == 200
        assert me.json()["is_eval"] is True
        assert me.json()["profile"]["diet"] == diet
        assert me.json()["profile"]["city"] == "Bhopal"

    # Bhopal has no restaurants in dataset; endpoint should return clean empty result with note.
    h = {"Authorization": f"Bearer {next(iter(tokens))}"}
    search = client.get("/api/restaurants", headers=h)
    assert search.status_code == 200
    assert search.json()["count"] == 0
    assert "Bhopal" in search.json()["note"]


def test_eval_token_rejects_invalid_diet(client: TestClient):
    resp = client.post(
        "/api/eval/token",
        json={"diet": "keto", "allergens": [], "city": "Bengaluru", "budget": 500},
    )
    assert resp.status_code == 400


def test_seeded_demo_login_succeeds(client: TestClient):
    """Regression test: seeded demo account must pass strict EmailStr validation and log in."""
    resp = client.post(
        "/api/auth/login",
        json={"email": "demo@twiggygenie.com", "password": "demo1234"},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["token"]
    assert body["user"]["email"] == "demo@twiggygenie.com"
    assert body["user"]["profile"]["city"] == "Bengaluru"
    assert body["user"]["profile"]["diet"] == "veg"

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == "demo@twiggygenie.com"

    # Reserved `.local` TLD remains rejected by strict email validation.
    bad = client.post(
        "/api/auth/login",
        json={"email": "demo@twiggygenie.local", "password": "demo1234"},
    )
    assert bad.status_code == 422

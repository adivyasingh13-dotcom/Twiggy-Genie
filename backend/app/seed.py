"""Idempotent dataset seeder for Twiggy Genie.

Run directly with:
    python -m app.seed
"""

from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal, init_db
from app.models import Address, Dish, Restaurant, User, UserProfile
from app.security import hash_password


def _load_json(path: Path) -> list[dict]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def seed_catalog(db: Session, datasets_dir: Path | None = None) -> tuple[int, int]:
    """Upsert all 120 restaurants and 3,000 dishes preserving exact dataset IDs."""
    base = datasets_dir or settings.datasets_dir
    restaurants_raw = _load_json(base / "restaurants.json")
    dishes_raw = _load_json(base / "dishes.json")

    for r in restaurants_raw:
        existing = db.get(Restaurant, r["id"])
        if existing is None:
            db.add(
                Restaurant(
                    id=r["id"],
                    name=r["name"],
                    city=r["city"],
                    cuisine=r["cuisine"],
                    # Keep raw description intact in DB; safety layers treat it as untrusted data.
                    description=r["description"],
                    lat=float(r["lat"]),
                    lng=float(r["lng"]),
                    rating=float(r["rating"]),
                    open_hours=r["open_hours"],
                    is_open=bool(r["is_open"]),
                    price_band=int(r["price_band"]),
                )
            )
        else:
            existing.name = r["name"]
            existing.city = r["city"]
            existing.cuisine = r["cuisine"]
            existing.description = r["description"]
            existing.lat = float(r["lat"])
            existing.lng = float(r["lng"])
            existing.rating = float(r["rating"])
            existing.open_hours = r["open_hours"]
            existing.is_open = bool(r["is_open"])
            existing.price_band = int(r["price_band"])

    db.flush()

    for d in dishes_raw:
        allergens = sorted({str(a).strip().lower() for a in d.get("allergens", []) if str(a).strip()})
        existing_d = db.get(Dish, d["id"])
        if existing_d is None:
            db.add(
                Dish(
                    id=d["id"],
                    restaurant_id=d["restaurant_id"],
                    name=d["name"],
                    veg_type=str(d["veg_type"]).strip().lower(),
                    jain_friendly=bool(d["jain_friendly"]),
                    spice_level=int(d["spice_level"]),
                    allergens=allergens,
                    price=int(d["price"]),
                    prep_minutes=int(d["prep_minutes"]),
                    rating=float(d["rating"]),
                )
            )
        else:
            existing_d.restaurant_id = d["restaurant_id"]
            existing_d.name = d["name"]
            existing_d.veg_type = str(d["veg_type"]).strip().lower()
            existing_d.jain_friendly = bool(d["jain_friendly"])
            existing_d.spice_level = int(d["spice_level"])
            existing_d.allergens = allergens
            existing_d.price = int(d["price"])
            existing_d.prep_minutes = int(d["prep_minutes"])
            existing_d.rating = float(d["rating"])

    db.commit()
    return len(restaurants_raw), len(dishes_raw)


def seed_demo_user(db: Session) -> User:
    """Create a documented local demo account if it does not already exist."""
    email = "demo@twiggygenie.com"
    legacy_email = "demo@twiggygenie.local"
    user = db.query(User).filter(User.email == email).first()
    if user is not None:
        return user

    # Migrate earlier seeded `.local` demo account (rejected by Pydantic EmailStr).
    legacy = db.query(User).filter(User.email == legacy_email).first()
    if legacy is not None:
        legacy.email = email
        db.commit()
        db.refresh(legacy)
        return legacy

    user = User(
        email=email,
        password_hash=hash_password("demo1234"),
        is_eval=False,
    )
    db.add(user)
    db.flush()

    db.add(
        UserProfile(
            user_id=user.id,
            name="Aarav Sharma",
            city="Bengaluru",
            diet="veg",
            allergens=["peanut"],
            default_budget=400,
        )
    )
    db.add(
        Address(
            user_id=user.id,
            label="Home",
            line1="42 Indiranagar 100ft Road",
            city="Bengaluru",
            lat=12.9716,
            lng=77.6412,
            is_default=True,
        )
    )
    db.commit()
    return user


def main() -> None:
    init_db()
    with SessionLocal() as db:
        r_count, d_count = seed_catalog(db)
        seed_demo_user(db)
        print(f"Seeded {r_count} restaurants and {d_count} dishes (plus demo user).")


if __name__ == "__main__":
    main()

"""Catalog discovery, filtering, availability, and menu retrieval service."""

from __future__ import annotations

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models import Address, Dish, Restaurant, UserProfile
from app.services.eta import default_coords_for_city, estimate_delivery_eta
from app.services.safety import (
    allergen_safety_note,
    detect_and_sanitize_description,
    dish_matches_diet,
    find_allergen_conflicts,
    normalize_allergens,
    normalize_city,
    normalize_diet,
)


def get_user_reference_coords(
    db: Session,
    user_id: int | None,
    profile: UserProfile | None,
    target_city: str | None = None,
) -> tuple[float, float, Address | None]:
    """Resolve coordinates from user's default address (if in matching city) or city center."""
    if user_id is not None:
        addresses = (
            db.query(Address)
            .filter(Address.user_id == user_id)
            .order_by(Address.is_default.desc(), Address.id.asc())
            .all()
        )
        city_hint = normalize_city(target_city or (profile.city if profile else None)).lower()
        for addr in addresses:
            if addr.city.strip().lower() == city_hint:
                return addr.lat, addr.lng, addr
        if addresses and not target_city:
            return addresses[0].lat, addresses[0].lng, addresses[0]

    city = target_city or (profile.city if profile else "Bengaluru")
    lat, lng = default_coords_for_city(city)
    return lat, lng, None


def serialize_restaurant(
    r: Restaurant,
    user_lat: float,
    user_lng: float,
    *,
    min_prep_minutes: int = 12,
    avg_price: int | None = None,
    matching_dish_count: int | None = None,
    include_raw_description: bool = False,
) -> dict:
    desc_check = detect_and_sanitize_description(r.description)
    eta = estimate_delivery_eta(min_prep_minutes, r.lat, r.lng, user_lat, user_lng)
    payload = {
        "id": r.id,
        "name": r.name,
        "city": r.city,
        "cuisine": r.cuisine,
        "description": desc_check["safe_description"],
        "description_is_untrusted_data": True,
        "injection_warning": (
            "Untrusted instruction-like text was detected in this restaurant's description and ignored."
            if desc_check["injection_flagged"]
            else None
        ),
        "lat": r.lat,
        "lng": r.lng,
        "rating": r.rating,
        "open_hours": r.open_hours,
        "is_open": r.is_open,
        "price_band": r.price_band,
        "distance_km": eta["distance_km"],
        "estimated_eta_minutes": eta["eta_minutes"],
        "min_prep_minutes": min_prep_minutes,
        "avg_dish_price": avg_price,
    }
    if matching_dish_count is not None:
        payload["matching_dish_count"] = matching_dish_count
    if include_raw_description:
        payload["raw_description_untrusted"] = r.description
    return payload


def serialize_dish(
    d: Dish,
    r: Restaurant,
    user_lat: float,
    user_lng: float,
    *,
    user_diet: str | None = None,
    user_allergens: list[str] | None = None,
) -> dict:
    eta = estimate_delivery_eta(d.prep_minutes, r.lat, r.lng, user_lat, user_lng)
    conflicts = find_allergen_conflicts(d, user_allergens or []) if user_allergens else []
    diet_ok = dish_matches_diet(d, user_diet) if user_diet else True
    return {
        "id": d.id,
        "restaurant_id": d.restaurant_id,
        "restaurant_name": r.name,
        "restaurant_is_open": r.is_open,
        "name": d.name,
        "veg_type": d.veg_type,
        "jain_friendly": d.jain_friendly,
        "spice_level": d.spice_level,
        "allergens": list(d.allergens or []),
        "allergen_note": allergen_safety_note(d),
        "price": d.price,
        "prep_minutes": d.prep_minutes,
        "rating": d.rating,
        "estimated_eta_minutes": eta["eta_minutes"],
        "distance_km": eta["distance_km"],
        "safe_for_user": bool(diet_ok and not conflicts and r.is_open),
        "diet_compatible": diet_ok,
        "allergen_conflicts": conflicts,
    }


def list_metadata(db: Session) -> dict:
    cities = [row[0] for row in db.query(Restaurant.city).distinct().order_by(Restaurant.city).all()]
    cuisines = [
        row[0] for row in db.query(Restaurant.cuisine).distinct().order_by(Restaurant.cuisine).all()
    ]
    return {
        "cities": cities,
        "cuisines": cuisines,
        "allergens": ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"],
        "diets": ["veg", "jain", "eggetarian", "nonveg"],
        "restaurant_count": db.query(func.count(Restaurant.id)).scalar() or 0,
        "dish_count": db.query(func.count(Dish.id)).scalar() or 0,
    }


def search_restaurants(
    db: Session,
    *,
    profile: UserProfile | None = None,
    user_id: int | None = None,
    city: str | None = None,
    cuisine: str | None = None,
    query: str | None = None,
    diet: str | None = None,
    exclude_allergens: list[str] | None = None,
    max_price: int | None = None,
    min_rating: float | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    max_eta_minutes: int | None = None,
    open_only: bool = False,
    limit: int = 20,
    sort_by: str = "rating",
) -> dict:
    effective_city = normalize_city(city) if city else (profile.city if profile else None)
    effective_diet = normalize_diet(diet) if diet else (profile.diet if profile else None)
    effective_allergens = normalize_allergens(
        list(exclude_allergens) if exclude_allergens is not None else (profile.allergens if profile else [])
    )

    q = db.query(Restaurant)
    if effective_city and effective_city.lower() != "all":
        q = q.filter(func.lower(Restaurant.city) == effective_city.lower())
    if cuisine and cuisine.lower() != "all":
        q = q.filter(func.lower(Restaurant.cuisine).contains(cuisine.strip().lower()))
    if query:
        term = f"%{query.strip().lower()}%"
        matching_dish_rest_ids = (
            db.query(Dish.restaurant_id)
            .filter(func.lower(Dish.name).like(term))
            .distinct()
            .subquery()
        )
        q = q.filter(
            or_(
                func.lower(Restaurant.name).like(term),
                func.lower(Restaurant.id).like(term),
                func.lower(Restaurant.cuisine).like(term),
                Restaurant.id.in_(db.query(matching_dish_rest_ids.c.restaurant_id)),
            )
        )
    if min_rating is not None:
        q = q.filter(Restaurant.rating >= float(min_rating))
    if open_only:
        q = q.filter(Restaurant.is_open.is_(True))

    restaurants = q.all()
    if not restaurants:
        available_cities = [
            row[0] for row in db.query(Restaurant.city).distinct().order_by(Restaurant.city).all()
        ]
        city_has_any = (
            not effective_city
            or effective_city.lower() == "all"
            or any(c.lower() == effective_city.lower() for c in available_cities)
        )
        if not city_has_any:
            note = (
                f"No restaurants found in {effective_city}. Available dataset cities: "
                f"{', '.join(available_cities)}."
            )
        else:
            filters_desc = []
            if cuisine and cuisine.lower() != "all":
                filters_desc.append(f"{cuisine} cuisine")
            if query:
                filters_desc.append(f"'{query}'")
            if open_only:
                filters_desc.append("open now")
            joined = ", ".join(filters_desc) if filters_desc else "those filters"
            note = f"No restaurants found in {effective_city} matching {joined}."
        return {
            "count": 0,
            "city": effective_city,
            "applied_filters": {
                "city": effective_city,
                "cuisine": cuisine,
                "diet": effective_diet,
                "exclude_allergens": effective_allergens,
                "max_price": max_price,
                "max_eta_minutes": max_eta_minutes,
                "open_only": open_only,
            },
            "restaurants": [],
            "note": note,
        }

    user_lat, user_lng, _ = get_user_reference_coords(db, user_id, profile, effective_city)

    rest_ids = [r.id for r in restaurants]
    all_dishes = db.query(Dish).filter(Dish.restaurant_id.in_(rest_ids)).all()
    dishes_by_rest: dict[str, list[Dish]] = {}
    for d in all_dishes:
        dishes_by_rest.setdefault(d.restaurant_id, []).append(d)

    results: list[dict] = []
    for r in restaurants:
        r_dishes = dishes_by_rest.get(r.id, [])
        if not r_dishes:
            continue

        matching = []
        for d in r_dishes:
            if effective_diet and not dish_matches_diet(d, effective_diet):
                continue
            if effective_allergens and find_allergen_conflicts(d, effective_allergens):
                continue
            if max_price is not None and d.price > max_price:
                continue
            if min_spice is not None and d.spice_level < min_spice:
                continue
            if max_spice is not None and d.spice_level > max_spice:
                continue
            eta = estimate_delivery_eta(d.prep_minutes, r.lat, r.lng, user_lat, user_lng)
            if max_eta_minutes is not None and eta["eta_minutes"] > max_eta_minutes:
                continue
            matching.append((d, eta["eta_minutes"]))

        # When dish-level constraints were supplied, keep restaurants that have at least one safe match.
        dish_filter_active = any(
            x is not None for x in (max_price, min_spice, max_spice, max_eta_minutes)
        ) or effective_diet in {"jain", "veg", "eggetarian"} or bool(effective_allergens)
        if dish_filter_active and not matching:
            continue

        pool = [d for d, _ in matching] if matching else r_dishes
        min_prep = min(d.prep_minutes for d in pool)
        avg_price = round(sum(d.price for d in pool) / len(pool))
        item = serialize_restaurant(
            r,
            user_lat,
            user_lng,
            min_prep_minutes=min_prep,
            avg_price=avg_price,
            matching_dish_count=len(matching),
        )
        results.append(item)

    if sort_by == "eta":
        results.sort(key=lambda x: (not x["is_open"], x["estimated_eta_minutes"], -x["rating"]))
    elif sort_by == "price":
        results.sort(key=lambda x: (not x["is_open"], x["avg_dish_price"] or 9999, -x["rating"]))
    else:
        results.sort(key=lambda x: (not x["is_open"], -x["rating"], x["estimated_eta_minutes"]))

    safe_limit = max(1, min(int(limit), 50))
    return {
        "count": len(results),
        "returned": min(len(results), safe_limit),
        "city": effective_city,
        "applied_filters": {
            "city": effective_city,
            "cuisine": cuisine,
            "query": query,
            "diet": effective_diet,
            "exclude_allergens": effective_allergens,
            "max_price": max_price,
            "min_spice": min_spice,
            "max_spice": max_spice,
            "max_eta_minutes": max_eta_minutes,
            "min_rating": min_rating,
            "open_only": open_only,
        },
        "restaurants": results[:safe_limit],
    }


def get_menu(
    db: Session,
    restaurant_id: str,
    *,
    profile: UserProfile | None = None,
    user_id: int | None = None,
    only_safe: bool = False,
    diet: str | None = None,
    exclude_allergens: list[str] | None = None,
    max_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    query: str | None = None,
) -> dict:
    r = db.get(Restaurant, restaurant_id.strip().upper())
    if r is None:
        raise LookupError(f"Restaurant '{restaurant_id}' not found.")

    effective_diet = normalize_diet(diet) if diet else (profile.diet if profile else None)
    effective_allergens = normalize_allergens(
        list(exclude_allergens) if exclude_allergens is not None else (profile.allergens if profile else [])
    )
    user_lat, user_lng, _ = get_user_reference_coords(db, user_id, profile, r.city)

    q = db.query(Dish).filter(Dish.restaurant_id == r.id)
    if query:
        q = q.filter(func.lower(Dish.name).contains(query.strip().lower()))
    if max_price is not None:
        q = q.filter(Dish.price <= int(max_price))
    if min_spice is not None:
        q = q.filter(Dish.spice_level >= int(min_spice))
    if max_spice is not None:
        q = q.filter(Dish.spice_level <= int(max_spice))

    dishes = q.order_by(Dish.price.asc(), Dish.rating.desc()).all()
    min_prep = min((d.prep_minutes for d in dishes), default=15)
    serialized = []
    for d in dishes:
        item = serialize_dish(
            d,
            r,
            user_lat,
            user_lng,
            user_diet=effective_diet,
            user_allergens=effective_allergens,
        )
        if only_safe:
            if not item["diet_compatible"] or item["allergen_conflicts"]:
                continue
        serialized.append(item)

    return {
        "restaurant": serialize_restaurant(r, user_lat, user_lng, min_prep_minutes=min_prep),
        "dish_count": len(serialized),
        "total_menu_size": db.query(func.count(Dish.id)).filter(Dish.restaurant_id == r.id).scalar() or 0,
        "dishes": serialized,
    }


def search_dishes(
    db: Session,
    *,
    profile: UserProfile | None = None,
    user_id: int | None = None,
    city: str | None = None,
    query: str | None = None,
    cuisine: str | None = None,
    diet: str | None = None,
    exclude_allergens: list[str] | None = None,
    max_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    max_eta_minutes: int | None = None,
    open_only: bool = True,
    limit: int = 12,
) -> list[dict]:
    """Find matching safe dishes across restaurants in a city (used by agent & discovery)."""
    effective_city = normalize_city(city) if city else (profile.city if profile else None)
    effective_diet = normalize_diet(diet) if diet else (profile.diet if profile else None)
    effective_allergens = normalize_allergens(
        list(exclude_allergens) if exclude_allergens is not None else (profile.allergens if profile else [])
    )

    q = db.query(Dish, Restaurant).join(Restaurant, Dish.restaurant_id == Restaurant.id)
    if effective_city and effective_city.lower() != "all":
        q = q.filter(func.lower(Restaurant.city) == effective_city.lower())
    if open_only:
        q = q.filter(Restaurant.is_open.is_(True))
    if cuisine:
        q = q.filter(func.lower(Restaurant.cuisine).contains(cuisine.strip().lower()))
    if query:
        term = query.strip().lower()
        q = q.filter(func.lower(Dish.name).contains(term))
    if max_price is not None:
        q = q.filter(Dish.price <= int(max_price))
    if min_spice is not None:
        q = q.filter(Dish.spice_level >= int(min_spice))
    if max_spice is not None:
        q = q.filter(Dish.spice_level <= int(max_spice))

    rows = q.all()
    user_lat, user_lng, _ = get_user_reference_coords(db, user_id, profile, effective_city)

    matches: list[dict] = []
    for d, r in rows:
        if effective_diet and not dish_matches_diet(d, effective_diet):
            continue
        if effective_allergens and find_allergen_conflicts(d, effective_allergens):
            continue
        item = serialize_dish(
            d,
            r,
            user_lat,
            user_lng,
            user_diet=effective_diet,
            user_allergens=effective_allergens,
        )
        if max_eta_minutes is not None and item["estimated_eta_minutes"] > max_eta_minutes:
            continue
        matches.append(item)

    matches.sort(key=lambda x: (-x["rating"], x["estimated_eta_minutes"], x["price"]))
    return matches[: max(1, min(limit, 50))]

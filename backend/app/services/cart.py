"""User-scoped shopping cart management with backend safety enforcement."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.config import settings
from app.models import Cart, CartItem, Dish, Restaurant, UserProfile, utcnow
from app.security import compute_cart_snapshot_hash
from app.services.catalog import get_user_reference_coords
from app.services.eta import calculate_fees, estimate_delivery_eta
from app.services.safety import (
    SafetyViolationError,
    allergen_safety_note,
    validate_dish_for_user,
)


def get_or_create_cart(db: Session, user_id: int) -> Cart:
    cart = db.query(Cart).filter(Cart.user_id == user_id).first()
    if cart is None:
        cart = Cart(user_id=user_id)
        db.add(cart)
        db.flush()
    return cart


def _get_user_profile(db: Session, user_id: int) -> UserProfile:
    profile = db.get(UserProfile, user_id)
    if profile is None:
        profile = UserProfile(user_id=user_id, name="Guest", city="Bengaluru", diet="veg", allergens=[])
        db.add(profile)
        db.flush()
    return profile


def view_cart(db: Session, user_id: int, address_id: int | None = None) -> dict:
    cart = get_or_create_cart(db, user_id)
    profile = _get_user_profile(db, user_id)
    items = db.query(CartItem).filter(CartItem.cart_id == cart.id).order_by(CartItem.id).all()

    if not items:
        return {
            "cart_id": cart.id,
            "restaurant_id": None,
            "restaurant_name": None,
            "restaurant_is_open": None,
            "item_count": 0,
            "items": [],
            "subtotal": 0,
            "delivery_fee": 0,
            "taxes": 0,
            "total": 0,
            "eta_minutes": None,
            "distance_km": None,
            "delivery_address_text": None,
            "budget": profile.default_budget,
            "exceeds_budget": False,
            "requires_high_value_confirmation": False,
            "warnings": [],
            "cart_snapshot_hash": None,
        }

    restaurant = db.get(Restaurant, items[0].restaurant_id)
    user_lat, user_lng, address = get_user_reference_coords(
        db, user_id, profile, restaurant.city if restaurant else profile.city
    )
    if address_id is not None:
        from app.models import Address

        explicit = (
            db.query(Address)
            .filter(Address.id == address_id, Address.user_id == user_id)
            .first()
        )
        if explicit is None:
            raise LookupError("Selected delivery address was not found for your account.")
        address = explicit
        user_lat, user_lng = explicit.lat, explicit.lng

    delivery_address_text = (
        f"{address.label}: {address.line1}, {address.city}"
        if address
        else f"Default city center, {restaurant.city if restaurant else profile.city}"
    )
    address_key = f"addr:{address.id}" if address else f"city:{restaurant.city if restaurant else profile.city}"

    serialized_items: list[dict] = []
    max_prep = 10
    subtotal = 0
    for ci in items:
        dish = db.get(Dish, ci.dish_id)
        if dish is None:
            continue
        # Always trust live DB price rather than stale client input.
        unit_price = dish.price
        line_total = unit_price * ci.quantity
        subtotal += line_total
        max_prep = max(max_prep, dish.prep_minutes)
        serialized_items.append(
            {
                "id": ci.id,
                "dish_id": dish.id,
                "dish_name": dish.name,
                "veg_type": dish.veg_type,
                "jain_friendly": dish.jain_friendly,
                "spice_level": dish.spice_level,
                "allergens": list(dish.allergens or []),
                "allergen_note": allergen_safety_note(dish),
                "quantity": ci.quantity,
                "unit_price": unit_price,
                "line_total": line_total,
                "prep_minutes": dish.prep_minutes,
            }
        )

    eta_info = estimate_delivery_eta(
        max_prep,
        restaurant.lat if restaurant else user_lat,
        restaurant.lng if restaurant else user_lng,
        user_lat,
        user_lng,
    )
    fees = calculate_fees(subtotal, float(eta_info["distance_km"]))

    warnings: list[str] = []
    exceeds_budget = False
    if profile.default_budget and profile.default_budget > 0 and fees["total"] > profile.default_budget:
        exceeds_budget = True
        warnings.append(
            f"Cart total ₹{fees['total']} exceeds your saved budget of ₹{profile.default_budget}."
        )
    requires_high_value = fees["total"] > settings.high_value_threshold_inr
    if requires_high_value:
        warnings.append(
            f"High-value order (above ₹{settings.high_value_threshold_inr}): "
            "explicit extra confirmation is required before placing this order."
        )
    if restaurant and not restaurant.is_open:
        warnings.append(f"{restaurant.name} is currently closed and cannot accept orders.")

    snapshot_hash = compute_cart_snapshot_hash(
        restaurant_id=restaurant.id if restaurant else "",
        items=serialized_items,
        subtotal=fees["subtotal"],
        delivery_fee=fees["delivery_fee"],
        taxes=fees["taxes"],
        total=fees["total"],
        address_key=address_key,
    )

    return {
        "cart_id": cart.id,
        "restaurant_id": restaurant.id if restaurant else None,
        "restaurant_name": restaurant.name if restaurant else None,
        "restaurant_is_open": restaurant.is_open if restaurant else None,
        "item_count": sum(i["quantity"] for i in serialized_items),
        "items": serialized_items,
        "subtotal": fees["subtotal"],
        "delivery_fee": fees["delivery_fee"],
        "taxes": fees["taxes"],
        "total": fees["total"],
        "eta_minutes": eta_info["eta_minutes"],
        "distance_km": eta_info["distance_km"],
        "delivery_address_id": address.id if address else None,
        "delivery_address_text": delivery_address_text,
        "budget": profile.default_budget,
        "exceeds_budget": exceeds_budget,
        "requires_high_value_confirmation": requires_high_value,
        "warnings": warnings,
        "cart_snapshot_hash": snapshot_hash,
    }


def add_to_cart(
    db: Session,
    user_id: int,
    dish_id: str,
    quantity: int = 1,
    *,
    replace_other_restaurant: bool = False,
) -> dict:
    if quantity < 1 or quantity > 50:
        raise ValueError("Quantity must be between 1 and 50.")

    dish = db.get(Dish, dish_id.strip().upper())
    if dish is None:
        raise LookupError(f"Dish '{dish_id}' not found.")

    restaurant = db.get(Restaurant, dish.restaurant_id)
    if restaurant is None:
        raise LookupError(f"Restaurant '{dish.restaurant_id}' not found.")

    profile = _get_user_profile(db, user_id)
    # Backend safety gate: open status, diet, Jain metadata, allergens.
    validate_dish_for_user(dish, restaurant, profile)

    cart = get_or_create_cart(db, user_id)
    existing_items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()
    if existing_items and existing_items[0].restaurant_id != restaurant.id:
        if replace_other_restaurant:
            for item in existing_items:
                db.delete(item)
            db.flush()
        else:
            other_rest = db.get(Restaurant, existing_items[0].restaurant_id)
            raise SafetyViolationError(
                code="MULTIPLE_RESTAURANTS",
                message=(
                    f"Your cart already has items from {other_rest.name if other_rest else existing_items[0].restaurant_id}. "
                    "Clear your cart before ordering from a different restaurant."
                ),
                details={
                    "current_restaurant_id": existing_items[0].restaurant_id,
                    "new_restaurant_id": restaurant.id,
                },
            )

    existing = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id == dish.id)
        .first()
    )
    if existing is None:
        db.add(
            CartItem(
                cart_id=cart.id,
                dish_id=dish.id,
                restaurant_id=restaurant.id,
                quantity=quantity,
                unit_price=dish.price,
            )
        )
    else:
        existing.quantity = min(50, existing.quantity + quantity)
        existing.unit_price = dish.price

    cart.updated_at = utcnow()
    db.commit()
    return view_cart(db, user_id)


def update_cart_item(db: Session, user_id: int, dish_id: str, quantity: int) -> dict:
    cart = get_or_create_cart(db, user_id)
    target = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id == dish_id.strip().upper())
        .first()
    )
    if target is None:
        raise LookupError(f"Dish '{dish_id}' is not in your cart.")

    if quantity <= 0:
        db.delete(target)
    elif quantity > 50:
        raise ValueError("Quantity must be between 0 and 50.")
    else:
        target.quantity = quantity
        dish = db.get(Dish, target.dish_id)
        if dish:
            target.unit_price = dish.price

    cart.updated_at = utcnow()
    db.commit()
    return view_cart(db, user_id)


def remove_from_cart(db: Session, user_id: int, dish_id: str) -> dict:
    return update_cart_item(db, user_id, dish_id, 0)


def clear_cart(db: Session, user_id: int) -> dict:
    cart = get_or_create_cart(db, user_id)
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.updated_at = utcnow()
    db.commit()
    return view_cart(db, user_id)

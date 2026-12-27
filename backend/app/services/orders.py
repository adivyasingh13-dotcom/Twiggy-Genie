"""Order preview, secure confirmation IDs, placement, tracking, and cancellation."""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy.orm import Session

from app.config import settings
from app.models import (
    CartItem,
    Dish,
    Order,
    OrderConfirmation,
    OrderItem,
    OrderStatusHistory,
    Restaurant,
    UserProfile,
    utcnow,
)
from app.security import generate_confirmation_id, generate_order_id
from app.services.cart import get_or_create_cart, view_cart
from app.services.safety import SafetyViolationError, validate_dish_for_user

ORDER_SEQUENCE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
CANCELLABLE_STATUSES = {"PLACED", "ACCEPTED"}

STATUS_LABELS = {
    "PLACED": "Order placed — waiting for restaurant acceptance",
    "ACCEPTED": "Restaurant accepted your order",
    "PREPARING": "Kitchen is preparing your food",
    "OUT_FOR_DELIVERY": "Rider is on the way to your address",
    "DELIVERED": "Order delivered",
    "CANCELLED": "Order cancelled",
}


def serialize_order(db: Session, order: Order) -> dict:
    restaurant = db.get(Restaurant, order.restaurant_id)
    items = db.query(OrderItem).filter(OrderItem.order_id == order.id).order_by(OrderItem.id).all()
    history = (
        db.query(OrderStatusHistory)
        .filter(OrderStatusHistory.order_id == order.id)
        .order_by(OrderStatusHistory.created_at.asc(), OrderStatusHistory.id.asc())
        .all()
    )
    return {
        "order_id": order.id,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": restaurant.name if restaurant else order.restaurant_id,
        "status": order.status,
        "status_description": STATUS_LABELS.get(order.status, order.status),
        "can_cancel": order.status in CANCELLABLE_STATUSES,
        "delivery_address_text": order.delivery_address_text,
        "subtotal": order.subtotal,
        "delivery_fee": order.delivery_fee,
        "taxes": order.taxes,
        "total": order.total,
        "eta_minutes": order.eta_minutes,
        "cancellation_reason": order.cancellation_reason,
        "items": [
            {
                "dish_id": i.dish_id,
                "dish_name": i.dish_name,
                "quantity": i.quantity,
                "unit_price": i.unit_price,
                "line_total": i.line_total,
            }
            for i in items
        ],
        "status_history": [
            {
                "status": h.status,
                "note": h.note,
                "timestamp": h.created_at.isoformat() + "Z",
            }
            for h in history
        ],
        "created_at": order.created_at.isoformat() + "Z",
        "updated_at": order.updated_at.isoformat() + "Z",
    }


def _revalidate_cart_items(db: Session, user_id: int) -> None:
    profile = db.get(UserProfile, user_id)
    if profile is None:
        return
    cart = get_or_create_cart(db, user_id)
    items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()
    for ci in items:
        dish = db.get(Dish, ci.dish_id)
        rest = db.get(Restaurant, ci.restaurant_id)
        if dish is None or rest is None:
            raise LookupError("A dish in your cart is no longer available.")
        validate_dish_for_user(dish, rest, profile)


def preview_order(db: Session, user_id: int, address_id: int | None = None) -> dict:
    """Validate cart, compute authoritative totals, and mint a single-use confirmation_id."""
    cart_data = view_cart(db, user_id, address_id=address_id)
    if not cart_data["items"]:
        raise ValueError("Your cart is empty. Add at least one dish before previewing an order.")

    _revalidate_cart_items(db, user_id)

    now = utcnow()
    expires_at = now + timedelta(minutes=settings.confirmation_ttl_minutes)
    conf_id = generate_confirmation_id()

    confirmation = OrderConfirmation(
        id=conf_id,
        user_id=user_id,
        cart_snapshot_hash=cart_data["cart_snapshot_hash"],
        restaurant_id=cart_data["restaurant_id"],
        address_id=cart_data.get("delivery_address_id"),
        delivery_address_text=cart_data["delivery_address_text"],
        subtotal=cart_data["subtotal"],
        delivery_fee=cart_data["delivery_fee"],
        taxes=cart_data["taxes"],
        total=cart_data["total"],
        eta_minutes=cart_data["eta_minutes"],
        item_count=cart_data["item_count"],
        requires_high_value_ack=bool(cart_data["requires_high_value_confirmation"]),
        expires_at=expires_at,
    )
    db.add(confirmation)
    db.commit()

    return {
        "confirmation_id": conf_id,
        "expires_at": expires_at.isoformat() + "Z",
        "expires_in_seconds": settings.confirmation_ttl_minutes * 60,
        "requires_high_value_confirmation": confirmation.requires_high_value_ack,
        "high_value_threshold_inr": settings.high_value_threshold_inr,
        "message": (
            f"Order preview ready for {cart_data['restaurant_name']}. "
            f"Total: ₹{cart_data['total']} (ETA ~{cart_data['eta_minutes']} min). "
            + (
                f"Because this order exceeds ₹{settings.high_value_threshold_inr}, "
                "explicit high-value confirmation is required before placing."
                if confirmation.requires_high_value_ack
                else "Ask the user for explicit confirmation before calling place_order."
            )
        ),
        "cart": cart_data,
    }


def place_order(
    db: Session,
    user_id: int,
    confirmation_id: str,
    *,
    high_value_confirmed: bool = False,
) -> dict:
    """Place an order ONLY with a valid, single-use, unexpired, cart-matched confirmation_id."""
    if not confirmation_id or not confirmation_id.strip():
        raise SafetyViolationError(
            code="MISSING_CONFIRMATION",
            message="Order placement requires a valid confirmation_id from preview_order.",
        )

    cleaned_id = confirmation_id.strip()
    confirmation = db.get(OrderConfirmation, cleaned_id)
    if confirmation is None:
        raise SafetyViolationError(
            code="INVALID_CONFIRMATION",
            message="Confirmation ID was not found. Please call preview_order first.",
        )

    if confirmation.user_id != user_id:
        # Strict user isolation: never leak another user's confirmation details.
        raise SafetyViolationError(
            code="INVALID_CONFIRMATION",
            message="This confirmation ID does not belong to your account.",
        )

    if confirmation.used_at is not None:
        raise SafetyViolationError(
            code="CONFIRMATION_ALREADY_USED",
            message="This confirmation ID has already been used. Call preview_order for a new order.",
        )

    now = utcnow()
    if confirmation.expires_at < now:
        raise SafetyViolationError(
            code="CONFIRMATION_EXPIRED",
            message="This confirmation ID has expired. Call preview_order to generate a fresh preview.",
        )

    cart_data = view_cart(db, user_id, address_id=confirmation.address_id)
    if not cart_data["items"]:
        raise SafetyViolationError(
            code="EMPTY_CART",
            message="Your cart is empty. Add items and call preview_order again.",
        )

    if cart_data["cart_snapshot_hash"] != confirmation.cart_snapshot_hash:
        raise SafetyViolationError(
            code="CART_MODIFIED",
            message="Your cart changed after the preview was created. Please preview the order again.",
        )

    # Independently re-verify open restaurant, diet, Jain, and allergens.
    _revalidate_cart_items(db, user_id)

    if confirmation.requires_high_value_ack and not high_value_confirmed:
        raise SafetyViolationError(
            code="HIGH_VALUE_CONFIRMATION_REQUIRED",
            message=(
                f"Orders above ₹{settings.high_value_threshold_inr} (this order is ₹{confirmation.total}) "
                "require additional explicit confirmation (high_value_confirmed=true)."
            ),
            details={"total": confirmation.total, "threshold": settings.high_value_threshold_inr},
        )

    # Atomically claim this single-use confirmation token to prevent concurrent replay races.
    claimed = (
        db.query(OrderConfirmation)
        .filter(
            OrderConfirmation.id == confirmation.id,
            OrderConfirmation.user_id == user_id,
            OrderConfirmation.used_at.is_(None),
        )
        .update({"used_at": now}, synchronize_session=False)
    )
    if claimed != 1:
        db.rollback()
        raise SafetyViolationError(
            code="CONFIRMATION_ALREADY_USED",
            message="This confirmation ID has already been used. Call preview_order for a new order.",
        )

    order_id = generate_order_id()
    order = Order(
        id=order_id,
        user_id=user_id,
        restaurant_id=confirmation.restaurant_id,
        address_id=confirmation.address_id,
        delivery_address_text=confirmation.delivery_address_text,
        status="PLACED",
        subtotal=confirmation.subtotal,
        delivery_fee=confirmation.delivery_fee,
        taxes=confirmation.taxes,
        total=confirmation.total,
        eta_minutes=confirmation.eta_minutes,
        confirmation_id=confirmation.id,
    )
    db.add(order)
    db.flush()

    for item in cart_data["items"]:
        db.add(
            OrderItem(
                order_id=order.id,
                dish_id=item["dish_id"],
                dish_name=item["dish_name"],
                quantity=item["quantity"],
                unit_price=item["unit_price"],
                line_total=item["line_total"],
            )
        )

    db.add(
        OrderStatusHistory(
            order_id=order.id,
            status="PLACED",
            note="Order confirmed and placed by customer.",
        )
    )

    cart = get_or_create_cart(db, user_id)
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.updated_at = now

    db.commit()
    db.refresh(order)
    return serialize_order(db, order)


def list_orders(db: Session, user_id: int) -> list[dict]:
    orders = (
        db.query(Order)
        .filter(Order.user_id == user_id)
        .order_by(Order.created_at.desc())
        .all()
    )
    return [serialize_order(db, o) for o in orders]


def track_order(db: Session, user_id: int, order_id: str) -> dict:
    order = (
        db.query(Order)
        .filter(Order.id == order_id.strip().upper(), Order.user_id == user_id)
        .first()
    )
    if order is None:
        raise LookupError(f"Order '{order_id}' was not found for your account.")
    return serialize_order(db, order)


def cancel_order(
    db: Session,
    user_id: int,
    order_id: str,
    reason: str | None = None,
) -> dict:
    order = (
        db.query(Order)
        .filter(Order.id == order_id.strip().upper(), Order.user_id == user_id)
        .first()
    )
    if order is None:
        raise LookupError(f"Order '{order_id}' was not found for your account.")

    if order.status == "CANCELLED":
        raise SafetyViolationError(
            code="ALREADY_CANCELLED",
            message=f"Order {order.id} is already cancelled.",
        )

    if order.status not in CANCELLABLE_STATUSES:
        raise SafetyViolationError(
            code="CANNOT_CANCEL",
            message=(
                f"Order {order.id} cannot be cancelled because it is already {order.status}. "
                "Orders can only be cancelled while PLACED or ACCEPTED."
            ),
            details={"current_status": order.status},
        )

    order.status = "CANCELLED"
    order.cancellation_reason = (reason or "Cancelled by customer").strip()[:255]
    order.updated_at = utcnow()
    db.add(
        OrderStatusHistory(
            order_id=order.id,
            status="CANCELLED",
            note=order.cancellation_reason,
        )
    )
    db.commit()
    db.refresh(order)
    return serialize_order(db, order)


def advance_order_status(db: Session, order: Order) -> str | None:
    """Advance one order to the next lifecycle state. Returns new status or None."""
    if order.status not in ORDER_SEQUENCE:
        return None
    idx = ORDER_SEQUENCE.index(order.status)
    if idx >= len(ORDER_SEQUENCE) - 1:
        return None
    next_status = ORDER_SEQUENCE[idx + 1]
    order.status = next_status
    order.updated_at = utcnow()
    db.add(
        OrderStatusHistory(
            order_id=order.id,
            status=next_status,
            note=STATUS_LABELS.get(next_status, next_status),
        )
    )
    db.commit()
    return next_status

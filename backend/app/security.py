"""Password hashing, JWT helpers, confirmation IDs, and cart hashing."""

from __future__ import annotations

import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt

from app.config import settings


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt with a fresh salt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Constant-time bcrypt password verification."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(
    user_id: int,
    email: str,
    *,
    is_eval: bool = False,
    expires_minutes: int | None = None,
) -> str:
    """Create a signed JWT bearer token scoped to one user."""
    now = datetime.now(timezone.utc)
    ttl = expires_minutes if expires_minutes is not None else settings.jwt_expire_minutes
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "email": email,
        "is_eval": is_eval,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ttl)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and verify a JWT token; raises jwt.PyJWTError on failure."""
    return jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
    )


def generate_confirmation_id() -> str:
    """Generate a cryptographically secure, unguessable confirmation token."""
    return f"conf_{secrets.token_urlsafe(24)}"


def generate_order_id() -> str:
    """Generate a readable unique order identifier."""
    return f"TG-{secrets.token_hex(4).upper()}"


def generate_conversation_id() -> str:
    return f"conv_{secrets.token_hex(8)}"


def compute_cart_snapshot_hash(
    restaurant_id: str,
    items: list[dict[str, Any]],
    subtotal: int,
    delivery_fee: int,
    taxes: int,
    total: int,
    address_key: str,
) -> str:
    """Compute a deterministic SHA-256 fingerprint of the cart state.

    Any item addition, removal, quantity change, price change, or address change
    produces a different hash and automatically invalidates prior confirmation IDs.
    """
    canonical = {
        "restaurant_id": restaurant_id,
        "address": address_key,
        "items": sorted(
            [
                {
                    "dish_id": item["dish_id"],
                    "quantity": int(item["quantity"]),
                    "unit_price": int(item["unit_price"]),
                }
                for item in items
            ],
            key=lambda x: x["dish_id"],
        ),
        "subtotal": int(subtotal),
        "delivery_fee": int(delivery_fee),
        "taxes": int(taxes),
        "total": int(total),
    }
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()

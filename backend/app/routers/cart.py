"""Authenticated user-scoped cart management routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import CartAddRequest, CartUpdateRequest
from app.services import cart as cart_service
from app.services.safety import SafetyViolationError

router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("")
def get_cart(
    address_id: int | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return cart_service.view_cart(db, user.id, address_id=address_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/items")
def add_item(
    payload: CartAddRequest,
    replace_restaurant: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return cart_service.add_to_cart(
            db,
            user.id,
            payload.dish_id,
            payload.quantity,
            replace_other_restaurant=replace_restaurant,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except SafetyViolationError as exc:
        code = (
            status.HTTP_409_CONFLICT
            if exc.code in {"MULTIPLE_RESTAURANTS", "RESTAURANT_CLOSED"}
            else status.HTTP_422_UNPROCESSABLE_ENTITY
        )
        raise HTTPException(
            status_code=code,
            detail={"code": exc.code, "message": exc.message, "details": exc.details},
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.put("/items/{dish_id}")
def update_item(
    dish_id: str,
    payload: CartUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return cart_service.update_cart_item(db, user.id, dish_id, payload.quantity)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/items/{dish_id}")
def remove_item(
    dish_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return cart_service.remove_from_cart(db, user.id, dish_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.delete("")
def clear(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return cart_service.clear_cart(db, user.id)

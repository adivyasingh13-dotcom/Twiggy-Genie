"""Order preview, confirmation, placement, tracking, and cancellation routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import OrderCancelRequest, OrderPlaceRequest, OrderPreviewRequest
from app.services import orders as order_service
from app.services.safety import SafetyViolationError

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/preview")
def preview(
    payload: OrderPreviewRequest = OrderPreviewRequest(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return order_service.preview_order(db, user.id, address_id=payload.address_id)
    except SafetyViolationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": exc.message, "details": exc.details},
        ) from exc
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("")
def place(
    payload: OrderPlaceRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return order_service.place_order(
            db,
            user.id,
            payload.confirmation_id,
            high_value_confirmed=payload.high_value_confirmed,
        )
    except SafetyViolationError as exc:
        http_status = (
            status.HTTP_409_CONFLICT
            if exc.code in {"CART_MODIFIED", "CONFIRMATION_ALREADY_USED", "CONFIRMATION_EXPIRED"}
            else status.HTTP_422_UNPROCESSABLE_ENTITY
        )
        raise HTTPException(
            status_code=http_status,
            detail={"code": exc.code, "message": exc.message, "details": exc.details},
        ) from exc
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("")
def list_user_orders(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    return order_service.list_orders(db, user.id)


@router.get("/{order_id}")
def track(
    order_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return order_service.track_order(db, user.id, order_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{order_id}/cancel")
def cancel(
    order_id: str,
    payload: OrderCancelRequest = OrderCancelRequest(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return order_service.cancel_order(db, user.id, order_id, reason=payload.reason)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except SafetyViolationError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": exc.code, "message": exc.message, "details": exc.details},
        ) from exc

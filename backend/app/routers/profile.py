"""User profile and delivery address management routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, get_user_profile, serialize_user
from app.models import Address, User
from app.schemas import (
    AddressCreateRequest,
    AddressOut,
    AddressUpdateRequest,
    ProfileUpdateRequest,
    UserOut,
)
from app.services.eta import default_coords_for_city
from app.services.safety import normalize_allergens, normalize_city, normalize_diet

router = APIRouter(prefix="/api", tags=["profile"])


@router.get("/profile", response_model=UserOut)
def get_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    return serialize_user(db, user)


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    profile = get_user_profile(db, user)
    if payload.name is not None:
        profile.name = payload.name.strip()
    if payload.city is not None:
        profile.city = normalize_city(payload.city)
    if payload.diet is not None:
        try:
            profile.diet = normalize_diet(payload.diet)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if payload.allergens is not None:
        profile.allergens = normalize_allergens(payload.allergens)
    if payload.default_budget is not None:
        profile.default_budget = payload.default_budget

    db.commit()
    return serialize_user(db, user)


@router.get("/addresses", response_model=list[AddressOut])
def list_addresses(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Address]:
    return (
        db.query(Address)
        .filter(Address.user_id == user.id)
        .order_by(Address.is_default.desc(), Address.id.asc())
        .all()
    )


@router.post("/addresses", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
def create_address(
    payload: AddressCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Address:
    city = normalize_city(payload.city)
    default_lat, default_lng = default_coords_for_city(city)
    lat = payload.lat if payload.lat is not None else default_lat
    lng = payload.lng if payload.lng is not None else default_lng

    existing_count = db.query(Address).filter(Address.user_id == user.id).count()
    make_default = payload.is_default or existing_count == 0
    if make_default:
        db.query(Address).filter(Address.user_id == user.id).update({"is_default": False})

    addr = Address(
        user_id=user.id,
        label=payload.label.strip(),
        line1=payload.line1.strip(),
        city=city,
        lat=lat,
        lng=lng,
        is_default=make_default,
    )
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return addr


@router.put("/addresses/{address_id}", response_model=AddressOut)
def update_address(
    address_id: int,
    payload: AddressUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Address:
    addr = (
        db.query(Address)
        .filter(Address.id == address_id, Address.user_id == user.id)
        .first()
    )
    if addr is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")

    if payload.label is not None:
        addr.label = payload.label.strip()
    if payload.line1 is not None:
        addr.line1 = payload.line1.strip()
    if payload.city is not None:
        addr.city = normalize_city(payload.city)
    if payload.lat is not None:
        addr.lat = payload.lat
    if payload.lng is not None:
        addr.lng = payload.lng
    if payload.is_default is True:
        db.query(Address).filter(Address.user_id == user.id).update({"is_default": False})
        addr.is_default = True
    elif payload.is_default is False:
        addr.is_default = False

    db.commit()
    db.refresh(addr)
    return addr


@router.delete("/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_address(
    address_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    addr = (
        db.query(Address)
        .filter(Address.id == address_id, Address.user_id == user.id)
        .first()
    )
    if addr is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")
    was_default = addr.is_default
    db.delete(addr)
    db.flush()
    if was_default:
        replacement = (
            db.query(Address)
            .filter(Address.user_id == user.id)
            .order_by(Address.id.asc())
            .first()
        )
        if replacement:
            replacement.is_default = True
    db.commit()

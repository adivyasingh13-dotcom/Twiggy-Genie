"""Restaurant discovery, metadata, and menu retrieval routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_optional_user, get_user_profile
from app.models import User
from app.services import catalog as catalog_service
from app.services.safety import normalize_allergens

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/meta")
def get_meta(db: Session = Depends(get_db)) -> dict:
    return catalog_service.list_metadata(db)


@router.get("/restaurants")
def list_restaurants(
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    query: str | None = Query(default=None),
    diet: str | None = Query(default=None),
    allergens: str | None = Query(default=None, description="Comma-separated allergens to exclude"),
    max_price: int | None = Query(default=None, ge=0),
    min_rating: float | None = Query(default=None, ge=0, le=5),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    max_eta: int | None = Query(default=None, ge=1),
    open_only: bool = Query(default=False),
    sort_by: str = Query(default="rating"),
    limit: int = Query(default=40, ge=1, le=120),
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> dict:
    profile = get_user_profile(db, user) if user else None
    exclude_list = (
        normalize_allergens([a.strip() for a in allergens.split(",") if a.strip()])
        if allergens is not None
        else None
    )
    try:
        return catalog_service.search_restaurants(
            db,
            profile=profile,
            user_id=user.id if user else None,
            city=city,
            cuisine=cuisine,
            query=query,
            diet=diet,
            exclude_allergens=exclude_list,
            max_price=max_price,
            min_rating=min_rating,
            min_spice=min_spice,
            max_spice=max_spice,
            max_eta_minutes=max_eta,
            open_only=open_only,
            limit=limit,
            sort_by=sort_by,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/restaurants/{restaurant_id}")
def get_restaurant_detail(
    restaurant_id: str,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> dict:
    profile = get_user_profile(db, user) if user else None
    try:
        return catalog_service.get_menu(
            db,
            restaurant_id,
            profile=profile,
            user_id=user.id if user else None,
            only_safe=False,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/restaurants/{restaurant_id}/menu")
def get_restaurant_menu(
    restaurant_id: str,
    only_safe: bool = Query(default=False),
    diet: str | None = Query(default=None),
    max_price: int | None = Query(default=None, ge=0),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    query: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> dict:
    profile = get_user_profile(db, user) if user else None
    try:
        return catalog_service.get_menu(
            db,
            restaurant_id,
            profile=profile,
            user_id=user.id if user else None,
            only_safe=only_safe,
            diet=diet,
            max_price=max_price,
            min_spice=min_spice,
            max_spice=max_spice,
            query=query,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

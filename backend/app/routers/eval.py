"""Automated hackathon evaluation token provisioning endpoint."""

from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Cart, User, UserProfile
from app.schemas import EvalTokenRequest, EvalTokenResponse
from app.security import create_access_token, hash_password
from app.services.safety import normalize_allergens, normalize_city, normalize_diet

router = APIRouter(prefix="/api/eval", tags=["evaluation"])


@router.post("/token", response_model=EvalTokenResponse)
def issue_eval_token(payload: EvalTokenRequest, db: Session = Depends(get_db)) -> dict:
    """Create a fresh isolated user with the requested profile and return a real JWT.

    The returned token works as the Bearer token for both `/api/*` and `/mcp`.
    """
    try:
        diet = normalize_diet(payload.diet)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    city = normalize_city(payload.city)
    allergens = normalize_allergens(payload.allergens)
    suffix = secrets.token_hex(6)
    email = f"eval-{suffix}@twiggygenie.eval"

    user = User(
        email=email,
        password_hash=hash_password(secrets.token_urlsafe(24)),
        is_eval=True,
    )
    db.add(user)
    db.flush()

    db.add(
        UserProfile(
            user_id=user.id,
            name=f"Eval User {suffix[:4]}",
            city=city,
            diet=diet,
            allergens=allergens,
            default_budget=payload.budget,
        )
    )
    db.add(Cart(user_id=user.id))
    db.commit()

    token = create_access_token(user.id, user.email, is_eval=True, expires_minutes=180)
    return {"token": token}

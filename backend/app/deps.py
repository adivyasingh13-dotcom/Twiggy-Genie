"""FastAPI authentication dependencies and user serialization helpers."""

from __future__ import annotations

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, UserProfile
from app.security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


def resolve_user_from_token(db: Session, token: str) -> User:
    """Validate JWT bearer token and load the matching User record."""
    try:
        payload = decode_access_token(token)
        raw_sub = payload.get("sub")
        user_id = int(raw_sub)
    except (jwt.PyJWTError, TypeError, ValueError) as exc:
        raise ValueError("Invalid or expired authentication token.") from exc

    user = db.get(User, user_id)
    if user is None:
        raise ValueError("Authenticated user no longer exists.")
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        return resolve_user_from_token(db, credentials.credentials)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if credentials is None or credentials.scheme.lower() != "bearer":
        return None
    try:
        return resolve_user_from_token(db, credentials.credentials)
    except ValueError:
        return None


def get_user_profile(db: Session, user: User) -> UserProfile:
    profile = db.get(UserProfile, user.id)
    if profile is None:
        profile = UserProfile(user_id=user.id, name="Guest", city="Bengaluru", diet="veg", allergens=[])
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def serialize_user(db: Session, user: User) -> dict:
    profile = get_user_profile(db, user)
    return {
        "id": user.id,
        "email": user.email,
        "is_eval": user.is_eval,
        "profile": {
            "name": profile.name,
            "city": profile.city,
            "diet": profile.diet,
            "allergens": list(profile.allergens or []),
            "default_budget": profile.default_budget,
        },
    }

"""Authentication routes: register, login, logout, and current user."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, serialize_user
from app.models import Cart, User, UserProfile
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.security import create_access_token, hash_password, verify_password
from app.services.safety import normalize_allergens, normalize_city, normalize_diet

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> dict:
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    try:
        diet = normalize_diet(payload.diet)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        is_eval=False,
    )
    db.add(user)
    db.flush()

    db.add(
        UserProfile(
            user_id=user.id,
            name=payload.name.strip(),
            city=normalize_city(payload.city),
            diet=diet,
            allergens=normalize_allergens(payload.allergens),
            default_budget=payload.default_budget,
        )
    )
    db.add(Cart(user_id=user.id))
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email, is_eval=False)
    return {"token": token, "token_type": "bearer", "user": serialize_user(db, user)}


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict:
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    token = create_access_token(user.id, user.email, is_eval=user.is_eval)
    return {"token": token, "token_type": "bearer", "user": serialize_user(db, user)}


@router.post("/logout")
def logout(user: User = Depends(get_current_user)) -> dict:
    # Stateless JWT logout: client discards its bearer token.
    return {"ok": True, "message": "Signed out successfully.", "user_id": user.id}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    return serialize_user(db, user)

"""Pydantic schemas shared across FastAPI routers and MCP tool docs."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

DietInput = Literal["veg", "nonveg", "jain", "eggetarian"]


class TokenResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    user: "UserOut | None" = None


class EvalTokenRequest(BaseModel):
    diet: str = Field(default="veg", description="veg, jain, eggetarian, or nonveg")
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru", min_length=1, max_length=80)
    budget: int | None = Field(default=500, ge=0, le=100000)


class EvalTokenResponse(BaseModel):
    token: str


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=120)
    city: str = Field(default="Bengaluru", min_length=1, max_length=80)
    diet: str = Field(default="veg")
    allergens: list[str] = Field(default_factory=list)
    default_budget: int | None = Field(default=500, ge=0, le=100000)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    city: str | None = Field(default=None, min_length=1, max_length=80)
    diet: str | None = None
    allergens: list[str] | None = None
    default_budget: int | None = Field(default=None, ge=0, le=100000)


class UserProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    city: str
    diet: str
    allergens: list[str]
    default_budget: int | None


class UserOut(BaseModel):
    id: int
    email: str
    is_eval: bool
    profile: UserProfileOut


class AddressCreateRequest(BaseModel):
    label: str = Field(default="Home", min_length=1, max_length=50)
    line1: str = Field(min_length=3, max_length=255)
    city: str = Field(min_length=1, max_length=80)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    is_default: bool = False


class AddressUpdateRequest(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=50)
    line1: str | None = Field(default=None, min_length=3, max_length=255)
    city: str | None = Field(default=None, min_length=1, max_length=80)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    is_default: bool | None = None


class AddressOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    line1: str
    city: str
    lat: float
    lng: float
    is_default: bool
    created_at: datetime


class CartAddRequest(BaseModel):
    dish_id: str = Field(min_length=1, max_length=16)
    quantity: int = Field(default=1, ge=1, le=50)


class CartUpdateRequest(BaseModel):
    quantity: int = Field(ge=0, le=50)


class OrderPreviewRequest(BaseModel):
    address_id: int | None = None


class OrderPlaceRequest(BaseModel):
    confirmation_id: str = Field(min_length=1, max_length=120)
    high_value_confirmed: bool = False


class OrderCancelRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=255)


class GenieChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    conversation_id: str | None = None


class GenieChatResponse(BaseModel):
    conversation_id: str
    reply: str
    mode: str
    tool_calls: list[dict[str, Any]]
    cart: dict[str, Any]
    preview: dict[str, Any] | None = None
    clarification_needed: bool = False
    warnings: list[str] = Field(default_factory=list)
    active_order: dict[str, Any] | None = None
    suggestions: list[dict[str, Any]] = Field(default_factory=list)
    latency_ms: int = 0
    estimated_cost_usd: float | None = None

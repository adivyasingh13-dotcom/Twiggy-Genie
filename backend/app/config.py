"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent

# Load .env from project root or backend folder if present (never commit .env).
load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BASE_DIR / ".env")


def _parse_bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(value: str | None) -> list[str]:
    if not value:
        return [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    return [origin.strip() for origin in value.split(",") if origin.strip()]


@dataclass
class Settings:
    environment: str = os.getenv("ENVIRONMENT", "development")
    database_url: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{(BASE_DIR / 'twiggy_genie.db').as_posix()}",
    )
    jwt_secret_key: str = os.getenv(
        "JWT_SECRET_KEY",
        "dev-only-twiggy-genie-secret-key-change-in-production-9f4c2a1b",
    )
    jwt_algorithm: str = os.getenv("JWT_ALGORITHM", "HS256")
    jwt_expire_minutes: int = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))

    confirmation_ttl_minutes: int = int(os.getenv("CONFIRMATION_TTL_MINUTES", "10"))
    high_value_threshold_inr: int = int(os.getenv("HIGH_VALUE_THRESHOLD_INR", "2000"))

    enable_order_simulator: bool = _parse_bool(os.getenv("ENABLE_ORDER_SIMULATOR"), True)
    simulator_tick_seconds: int = int(os.getenv("SIMULATOR_TICK_SECONDS", "15"))

    cors_origins: list[str] = field(
        default_factory=lambda: _parse_origins(os.getenv("CORS_ORIGINS"))
    )

    datasets_dir: Path = Path(
        os.getenv("DATASETS_DIR", str(PROJECT_ROOT / "datasets"))
    )

    # Optional external LLM settings for Genie AI Agent
    llm_provider: str = os.getenv("LLM_PROVIDER", "auto").strip().lower()
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "").strip()
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    llm_base_url: str = os.getenv("LLM_BASE_URL", "").strip()
    llm_model: str = os.getenv("LLM_MODEL", "").strip()

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgres")

    def resolved_llm_config(self) -> dict[str, str] | None:
        """Return active external LLM config, or None to use local planner."""
        provider = self.llm_provider
        if provider == "local":
            return None
        if provider in {"auto", "openai"} and self.openai_api_key:
            return {
                "provider": "openai",
                "api_key": self.openai_api_key,
                "base_url": self.llm_base_url or "https://api.openai.com/v1",
                "model": self.llm_model or "gpt-4o-mini",
            }
        if provider in {"auto", "gemini"} and self.gemini_api_key:
            return {
                "provider": "gemini",
                "api_key": self.gemini_api_key,
                "base_url": self.llm_base_url
                or "https://generativelanguage.googleapis.com/v1beta/openai/",
                "model": self.llm_model or "gemini-2.0-flash",
            }
        if provider == "openai_compatible" and (self.openai_api_key or self.llm_base_url):
            return {
                "provider": "openai_compatible",
                "api_key": self.openai_api_key or "not-needed",
                "base_url": self.llm_base_url,
                "model": self.llm_model or "gpt-4o-mini",
            }
        return None


settings = Settings()

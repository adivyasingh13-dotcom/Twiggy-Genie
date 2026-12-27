"""Twiggy Genie FastAPI application entrypoint."""

from __future__ import annotations

import asyncio
import contextlib
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func

from app.config import settings
from app.database import SessionLocal, init_db
from app.mcp_server import build_mcp_asgi_app, mcp
from app.models import Dish, Restaurant
from app.routers import auth, cart, eval as eval_router, genie, orders, profile, restaurants
from app.seed import seed_catalog, seed_demo_user
from app.services.simulator import run_order_simulator_loop

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@contextlib.asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.environment.lower() == "production" and "dev-only" in settings.jwt_secret_key:
        raise RuntimeError(
            "Refusing to start in production with the default development JWT_SECRET_KEY. "
            "Set a strong random JWT_SECRET_KEY environment variable."
        )
    init_db()
    with SessionLocal() as db:
        r_count = db.query(func.count(Restaurant.id)).scalar() or 0
        if r_count == 0:
            seeded_r, seeded_d = seed_catalog(db)
            logger.info("Auto-seeded %d restaurants and %d dishes.", seeded_r, seeded_d)
        seed_demo_user(db)

    stop_event = asyncio.Event()
    sim_task: asyncio.Task | None = None
    if settings.enable_order_simulator:
        sim_task = asyncio.create_task(run_order_simulator_loop(stop_event))

    # Run the official MCP Streamable HTTP session manager inside FastAPI's lifespan.
    async with mcp.session_manager.run():
        try:
            yield
        finally:
            stop_event.set()
            if sim_task is not None:
                sim_task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await sim_task


app = FastAPI(
    title="Twiggy Genie API",
    description=(
        "AI-powered food ordering platform with a commerce REST API, "
        "authenticated Streamable HTTP MCP server (/mcp), and Genie AI web agent."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", tags=["health"])
def health() -> dict:
    with SessionLocal() as db:
        r_count = db.query(func.count(Restaurant.id)).scalar() or 0
        d_count = db.query(func.count(Dish.id)).scalar() or 0
    llm_cfg = settings.resolved_llm_config()
    return {
        "status": "ok",
        "service": "twiggy-genie-backend",
        "environment": settings.environment,
        "restaurants_seeded": r_count,
        "dishes_seeded": d_count,
        "mcp_endpoint": "/mcp",
        "agent_mode": f"llm:{llm_cfg['provider']}" if llm_cfg else "local_planner",
    }


# Register REST routers
app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(eval_router.router)
app.include_router(restaurants.router)
app.include_router(cart.router)
app.include_router(orders.router)
app.include_router(genie.router)

# Rewrite exact `/mcp` requests to `/mcp/` so POST clients never hit a 307 redirect.
@app.middleware("http")
async def _normalize_mcp_path(request, call_next):
    if request.scope["path"] == "/mcp":
        request.scope["path"] = "/mcp/"
    return await call_next(request)


# Mount authenticated official Python MCP Streamable HTTP server at /mcp
mcp_asgi_app = build_mcp_asgi_app()
app.mount("/mcp", mcp_asgi_app)

"""Controlled background order lifecycle simulator.

Moves active orders steadily through:
    PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
Only one step per minimum dwell interval, so orders never jump instantly to DELIVERED.
"""

from __future__ import annotations

import asyncio
import logging

from app.config import settings
from app.database import SessionLocal
from app.models import Order, utcnow
from app.services.orders import ORDER_SEQUENCE, advance_order_status

logger = logging.getLogger(__name__)

# Minimum seconds an order stays in each state before advancing.
STATE_DWELL_SECONDS = {
    "PLACED": 25,
    "ACCEPTED": 30,
    "PREPARING": 40,
    "OUT_FOR_DELIVERY": 35,
}


def tick_order_simulator() -> int:
    """Advance eligible active orders by at most one lifecycle state."""
    advanced = 0
    now = utcnow()
    with SessionLocal() as db:
        active = (
            db.query(Order)
            .filter(Order.status.in_(ORDER_SEQUENCE[:-1]))
            .all()
        )
        for order in active:
            dwell = STATE_DWELL_SECONDS.get(order.status, 30)
            elapsed = (now - order.updated_at).total_seconds()
            if elapsed >= dwell:
                if advance_order_status(db, order):
                    advanced += 1
    return advanced


async def run_order_simulator_loop(stop_event: asyncio.Event) -> None:
    """Run simulator periodically until FastAPI shutdown."""
    interval = max(5, settings.simulator_tick_seconds)
    logger.info("Order simulator started (tick every %ss)", interval)
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval)
            break
        except asyncio.TimeoutError:
            try:
                count = await asyncio.to_thread(tick_order_simulator)
                if count:
                    logger.info("Order simulator advanced %d order(s)", count)
            except Exception:
                logger.exception("Error in order simulator tick")

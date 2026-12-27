"""Deterministic Haversine distance and delivery ETA estimation model.

ETA model (documented in ARCHITECTURE.md):
    distance_km = haversine(restaurant_lat_lng, user_lat_lng)
    travel_minutes = max(8, ceil((distance_km / 22.0) * 60) + 5)
    eta_minutes = prep_minutes + travel_minutes
"""

from __future__ import annotations

import math

# Default city-center coordinates derived from the actual dataset bounding boxes.
CITY_CENTERS: dict[str, tuple[float, float]] = {
    "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946),
    "mumbai": (19.0760, 72.8777),
    "delhi": (28.6139, 77.2090),
    "new delhi": (28.6139, 77.2090),
    "hyderabad": (17.3850, 78.4867),
    "pune": (18.5204, 73.8567),
    "chennai": (13.0827, 80.2707),
    "bhopal": (23.2599, 77.4126),
}

AVERAGE_SPEED_KMH = 22.0
HANDOFF_BUFFER_MINUTES = 5
MIN_TRAVEL_MINUTES = 8


def default_coords_for_city(city: str) -> tuple[float, float]:
    """Return sensible coordinates for a city, falling back to Bengaluru center."""
    return CITY_CENTERS.get(city.strip().lower(), CITY_CENTERS["bengaluru"])


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two coordinates."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r * c, 2)


def estimate_travel_minutes(distance_km: float) -> int:
    """Estimate rider travel time including pickup/handoff buffer."""
    raw = math.ceil((distance_km / AVERAGE_SPEED_KMH) * 60) + HANDOFF_BUFFER_MINUTES
    return max(MIN_TRAVEL_MINUTES, raw)


def estimate_delivery_eta(
    prep_minutes: int,
    rest_lat: float,
    rest_lng: float,
    user_lat: float,
    user_lng: float,
) -> dict[str, int | float]:
    """Return distance_km, travel_minutes, prep_minutes, and total eta_minutes."""
    distance_km = haversine_km(rest_lat, rest_lng, user_lat, user_lng)
    travel_minutes = estimate_travel_minutes(distance_km)
    return {
        "distance_km": distance_km,
        "prep_minutes": int(prep_minutes),
        "travel_minutes": travel_minutes,
        "eta_minutes": int(prep_minutes) + travel_minutes,
    }


def calculate_fees(subtotal: int, distance_km: float = 3.0) -> dict[str, int]:
    """Deterministic checkout fee calculation in Indian Rupees (₹)."""
    if subtotal <= 0:
        return {"subtotal": 0, "delivery_fee": 0, "taxes": 0, "total": 0}
    delivery_fee = 0 if subtotal >= 499 else 29
    if distance_km > 6.0 and delivery_fee > 0:
        delivery_fee += 10
    taxes = round(subtotal * 0.05)
    return {
        "subtotal": int(subtotal),
        "delivery_fee": int(delivery_fee),
        "taxes": int(taxes),
        "total": int(subtotal) + int(delivery_fee) + int(taxes),
    }

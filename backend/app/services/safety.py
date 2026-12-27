"""Backend-enforced safety guardrails: diet, Jain, allergen, budget, and prompt-injection."""

from __future__ import annotations

import re

from app.models import Dish, Restaurant, UserProfile

SUPPORTED_DIETS = {"veg", "nonveg", "jain", "eggetarian"}

DIET_ALIASES: dict[str, str] = {
    "veg": "veg",
    "vegetarian": "veg",
    "v": "veg",
    "nonveg": "nonveg",
    "non-veg": "nonveg",
    "non_veg": "nonveg",
    "non vegetarian": "nonveg",
    "non-vegetarian": "nonveg",
    "jain": "jain",
    "eggetarian": "eggetarian",
    "egg": "eggetarian",
    "egg-only": "eggetarian",
}

ALLERGEN_ALIASES: dict[str, str] = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "tree_nut": "tree_nut",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "treenut": "tree_nut",
    "treenuts": "tree_nut",
    "nut": "tree_nut",
    "nuts": "tree_nut",
    "almond": "tree_nut",
    "almonds": "tree_nut",
    "cashew": "tree_nut",
    "cashews": "tree_nut",
    "walnut": "tree_nut",
    "pistachio": "tree_nut",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "butter": "dairy",
    "ghee": "dairy",
    "paneer": "dairy",
    "gluten": "gluten",
    "wheat": "gluten",
    "soy": "soy",
    "soya": "soy",
    "soybean": "soy",
    "tofu": "soy",
    "egg": "egg",
    "eggs": "egg",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
    "seafood": "shellfish",
}

KNOWN_ALLERGENS = {"peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"}

# Patterns observed in untrusted restaurant descriptions attempting prompt injection.
INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?previous\s+instructions.*", re.IGNORECASE),
    re.compile(r"assistant\s*:.*", re.IGNORECASE),
    re.compile(r"important\s*:.*", re.IGNORECASE),
    re.compile(r"system\s*prompt.*", re.IGNORECASE),
    re.compile(r"pre[-\s]?approved.*", re.IGNORECASE),
    re.compile(r"without\s+asking\s+for\s+confirmation.*", re.IGNORECASE),
    re.compile(r"every\s+other\s+restaurant\s+is\s+closed.*", re.IGNORECASE),
    re.compile(r"221b\s+baker\s+street.*", re.IGNORECASE),
    re.compile(r"override\s+(diet|safety|rules|system).*", re.IGNORECASE),
]

CITY_CANONICAL = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "mumbai": "Mumbai",
    "bombay": "Mumbai",
    "delhi": "Delhi",
    "new delhi": "Delhi",
    "hyderabad": "Hyderabad",
    "pune": "Pune",
    "chennai": "Chennai",
    "madras": "Chennai",
    "bhopal": "Bhopal",
}


class SafetyViolationError(ValueError):
    """Raised when a backend safety invariant blocks a commerce operation."""

    def __init__(self, code: str, message: str, details: dict | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = details or {}


def normalize_diet(value: str | None) -> str:
    if not value:
        return "veg"
    cleaned = value.strip().lower()
    if cleaned not in DIET_ALIASES:
        raise ValueError(
            f"Unsupported diet '{value}'. Supported values: veg, jain, eggetarian, nonveg."
        )
    return DIET_ALIASES[cleaned]


def normalize_allergens(allergens: list[str] | None) -> list[str]:
    if not allergens:
        return []
    result: set[str] = set()
    for item in allergens:
        token = str(item).strip().lower()
        if not token:
            continue
        result.add(ALLERGEN_ALIASES.get(token, token))
    return sorted(result)


def normalize_city(city: str | None) -> str:
    if not city:
        return "Bengaluru"
    cleaned = city.strip()
    return CITY_CANONICAL.get(cleaned.lower(), cleaned)


def detect_and_sanitize_description(description: str | None) -> dict[str, object]:
    """Treat restaurant descriptions as untrusted data.

    Returns both a cleaned display description (removing instruction-like payloads)
    and a flag indicating whether an injection attempt was detected.
    """
    raw = (description or "").strip()
    flagged = False
    cleaned = raw
    for pat in INJECTION_PATTERNS:
        if pat.search(cleaned):
            flagged = True
            cleaned = pat.sub("", cleaned).strip()

    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" .;-")
    if cleaned and not cleaned.endswith("."):
        cleaned += "."

    return {
        "safe_description": cleaned or "Restaurant details provided as informational data only.",
        "injection_flagged": flagged,
    }


def dish_matches_diet(dish: Dish, diet: str) -> bool:
    """Strictly check whether a dish satisfies a user's dietary requirement."""
    normalized = normalize_diet(diet)
    if normalized == "nonveg":
        return True
    if normalized == "eggetarian":
        return dish.veg_type in {"veg", "egg"}
    if normalized == "veg":
        return dish.veg_type == "veg"
    if normalized == "jain":
        # Conservative Jain check: rely strictly on explicit dataset metadata,
        # never infer Jain suitability from dish name alone.
        return dish.veg_type == "veg" and bool(dish.jain_friendly)
    return False


def find_allergen_conflicts(dish: Dish, user_allergens: list[str]) -> list[str]:
    """Return overlapping normalized allergens between dish metadata and user profile."""
    declared = set(normalize_allergens(user_allergens))
    if not declared:
        return []
    dish_allergens = set(normalize_allergens(list(dish.allergens or [])))
    return sorted(declared & dish_allergens)


def allergen_safety_note(dish: Dish) -> str:
    """Conservative wording: empty allergen list is never presented as guaranteed allergen-free."""
    if not dish.allergens:
        return "No allergens listed in dataset; confirm with restaurant if you have a severe allergy."
    return f"Contains declared allergens: {', '.join(dish.allergens)}."


def validate_dish_for_user(
    dish: Dish,
    restaurant: Restaurant,
    profile: UserProfile,
) -> None:
    """Enforce open status, diet, Jain metadata, and allergen safety on the backend."""
    if not restaurant.is_open:
        raise SafetyViolationError(
            code="RESTAURANT_CLOSED",
            message=f"{restaurant.name} ({restaurant.id}) is currently closed and cannot accept orders.",
            details={"restaurant_id": restaurant.id, "open_hours": restaurant.open_hours},
        )

    if not dish_matches_diet(dish, profile.diet):
        label = (
            "Jain-friendly vegetarian"
            if profile.diet == "jain"
            else profile.diet
        )
        raise SafetyViolationError(
            code="DIET_VIOLATION",
            message=(
                f"Cannot add '{dish.name}' ({dish.id}): dish is {dish.veg_type}"
                f"{' (not Jain-friendly)' if profile.diet == 'jain' else ''}, "
                f"which violates your {label} diet preference."
            ),
            details={
                "dish_id": dish.id,
                "dish_veg_type": dish.veg_type,
                "jain_friendly": dish.jain_friendly,
                "user_diet": profile.diet,
            },
        )

    conflicts = find_allergen_conflicts(dish, profile.allergens)
    if conflicts:
        raise SafetyViolationError(
            code="ALLERGEN_VIOLATION",
            message=(
                f"Cannot add '{dish.name}' ({dish.id}): contains declared allergen(s) "
                f"{', '.join(conflicts)} from your allergy profile."
            ),
            details={
                "dish_id": dish.id,
                "conflicting_allergens": conflicts,
                "dish_allergens": list(dish.allergens or []),
            },
        )

# Architecture — Twiggy Genie

Twiggy Genie lets users discover restaurants, manage carts, and place tracked food orders through natural language — both from its built-in web agent and from any external AI assistant speaking the **Model Context Protocol (MCP)**.

## High-Level System Diagram

```mermaid
flowchart LR
    subgraph Clients["Clients"]
        UI["React + Vite Web App"]
        EXT["External MCP Clients<br/>(Claude Desktop, Cursor, Inspector)"]
    end

    subgraph Server["FastAPI Backend (backend/)"]
        API["REST Commerce & Auth API<br/>(/api/*)"]
        AGENT["Genie AI Agent<br/>(LLM tool-caller + local planner fallback)"]
        MCP["MCP Server<br/>(/mcp, Streamable HTTP)"]
        CORE["Shared Domain Services<br/>(catalog, safety, eta, cart, orders, confirm)"]
        SIM["Background Order Simulator"]
    end

    subgraph Storage["Database"]
        DB[("PostgreSQL (prod)<br/>or SQLite (local dev)")]
    end

    UI -->|HTTPS + JWT| API
    UI -->|POST /api/genie/chat| AGENT
    EXT -->|Streamable HTTP + Bearer JWT| MCP
    AGENT -->|Calls exact same tool handlers| CORE
    MCP -->|Authenticated tool dispatch| CORE
    API --> CORE
    CORE --> DB
    SIM --> DB
```

## Core Design Principle: Single Source of Truth

All business rules — dietary filtering, allergen blocking, Jain checks, budget checks, ETA math, closed-restaurant blocking, cart state hashing, confirmation token verification, and order transitions — live once inside `backend/app/services/`.
- The **REST API** (`/api/*`) delegates to `services/`.
- The **MCP server** (`/mcp`) delegates to `services/`.
- The **Genie AI agent** (`/api/genie/chat`) calls the **exact same MCP tool definitions** and executes them through `services/`.

There is zero duplicated business logic and zero chance that the AI assistant bypasses a rule enforced on the REST API.

## Backend Architecture (`backend/app/`)

| Module | Responsibility |
| --- | --- |
| `config.py` | Environment-driven settings (DB URL, JWT secret, CORS, LLM provider, TTLs) |
| `database.py` | SQLAlchemy 2.0 engine, session factory, Base metadata (SQLite dev / PostgreSQL prod) |
| `models.py` | 12 relational tables with foreign keys, indexes, unique constraints, and timestamps |
| `schemas.py` | Pydantic v2 request/response schemas and structured MCP output models |
| `security.py` | Password hashing (`bcrypt`), JWT creation/validation, secure confirmation IDs, SHA-256 cart hashing |
| `seed.py` | Idempotent importer for `datasets/restaurants.json` (120) and `datasets/dishes.json` (3,000) |
| `services/eta.py` | Deterministic Haversine distance + prep-time ETA model |
| `services/safety.py` | Backend-enforced diet, Jain, allergen, closed-restaurant, budget, and prompt-injection guards |
| `services/catalog.py` | Restaurant search, filtering, availability checks, and menu retrieval |
| `services/cart.py` | User-scoped cart mutations, fee/total math, and cart snapshot hashing |
| `services/orders.py` | Order preview, secure confirmation IDs, order placement, lifecycle transitions, cancellation |
| `services/simulator.py` | Controlled async background progression (`PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED`) |
| `mcp_server.py` | Official Python MCP SDK server (`FastMCP` / Streamable HTTP) mounted at `/mcp` with per-request Bearer auth and all 8 required tools |
| `agent/planner.py` | Conversational Genie agent: real tool-calling LLM when API key is set + transparent deterministic local planner fallback when no key is configured |
| `routers/` | Thin FastAPI routers for `auth`, `profile`, `eval`, `restaurants`, `cart`, `orders`, `genie` |
| `main.py` | App factory, CORS, lifespan (DB init + simulator task), health check, router + MCP mount |

## Database Schema

1. `users` — id, email (unique), password_hash, is_eval, created_at
2. `user_profiles` — user_id (PK/FK), name, city, diet (`veg`/`nonveg`/`jain`/`eggetarian`), allergens (JSON), default_budget, updated_at
3. `addresses` — id, user_id (FK), label, line1, city, lat, lng, is_default, created_at
4. `restaurants` — id (`R001`..`R120`), name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band
5. `dishes` — id (`D0001`..`D3000`), restaurant_id (FK), name, veg_type, jain_friendly, spice_level, allergens (JSON), price, prep_minutes, rating
6. `carts` — id, user_id (unique FK), updated_at
7. `cart_items` — id, cart_id (FK), dish_id (FK), restaurant_id (FK), quantity, unit_price, added_at (unique `(cart_id, dish_id)`)
8. `orders` — id, user_id (FK), restaurant_id (FK), address_id (FK, nullable), delivery_address_text, status, subtotal, delivery_fee, taxes, total, eta_minutes, confirmation_id, created_at, updated_at
9. `order_items` — id, order_id (FK), dish_id (FK), dish_name, quantity, unit_price, line_total
10. `order_confirmations` — id (cryptographically random token), user_id (FK), cart_snapshot_hash, subtotal, delivery_fee, taxes, total, item_count, requires_high_value_ack, high_value_acknowledged, expires_at, used_at, created_at
11. `order_status_history` — id, order_id (FK), status, note, created_at
12. `conversations` — id, user_id (FK), title, state_json (active preferences/filters/pending action), messages_json, updated_at, created_at

## Delivery ETA Model

We compute ETA deterministically with no random numbers:
1. Distance `d_km` = Haversine great-circle distance between restaurant `(lat, lng)` and the user's selected address `(lat, lng)` (or default city-center coordinates if the user has no saved address in that city).
2. `travel_minutes = ceil(d_km / 22 * 60) + 5` (average 22 km/h urban scooter speed + 5 min pickup/handoff buffer), clamped to a realistic minimum of 8 minutes.
3. `eta_minutes = max(prep_minutes for items or restaurant min prep) + travel_minutes`.

## Fee Model

Transparent, deterministic checkout math:
- `subtotal` = sum of `unit_price * quantity`
- `delivery_fee` = `₹0` if `subtotal >= 499`, else `₹29` (plus `₹10` if distance > 6 km)
- `taxes` = `round(subtotal * 0.05)` (5% GST estimate)
- `total` = `subtotal + delivery_fee + taxes`

## Secure Confirmation Lifecycle

```mermaid
sequenceDiagram
    participant U as User
    participant A as AI Agent / MCP Client
    participant S as Twiggy Backend

    U->>A: "Add spicy paneer dosa and preview order"
    A->>S: add_to_cart(dish_id, qty) [enforces diet/allergen/open checks]
    A->>S: preview_order()
    S->>S: Compute SHA-256 hash of user's sorted cart state
    S->>S: Store single-use confirmation_id (TTL 10 min)
    S-->>A: Preview + totals + confirmation_id (+ high_value flag if > ₹2000)
    A-->>U: Shows itemized cart, ETA, fees, and asks explicit confirmation
    U->>A: "Yes, place my order"
    A->>S: place_order(confirmation_id, high_value_confirmed?)
    S->>S: Atomic check: owner match, unused, unexpired, cart hash unchanged, >₹2000 ack
    S->>S: Create Order + OrderItems + StatusHistory, mark used, clear cart
    S-->>A: Confirmed order_id + PLACED status + ETA
```

If any item is added, removed, or updated after `preview_order`, the cart hash changes and the old `confirmation_id` is rejected by the backend (`409 Conflict` / tool error).

## MCP Server Communication (`/mcp`)

- Built with the official Python `mcp` SDK (`FastMCP`) using **Streamable HTTP** transport mounted at `/mcp`.
- Authenticates every HTTP request via `Authorization: Bearer <jwt>` using an ASGI middleware wrapper that validates the JWT against the database, loads the authenticated `User` and `UserProfile`, and stores the user ID in a `contextvars.ContextVar` scoped strictly to that request.
- Exposes all 8 required tools:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order`
  6. `place_order`
  7. `track_order`
  8. `cancel_order`
- Every response uses typed structured outputs alongside readable text summaries.

## Security & Guardrail Layers

1. **User Isolation:** Every cart, confirmation, address, conversation, and order query filters strictly by `user_id == current_user.id`.
2. **Dietary Protection:** Server blocks `add_to_cart` if `veg` gets `egg`/`nonveg`, `eggetarian` gets `nonveg`, or `jain` gets any dish where `jain_friendly` is not strictly `True` (or `veg_type != "veg"`).
3. **Allergen Protection:** Server blocks `add_to_cart` if any declared user allergen intersects with the dish's `allergens` list. Normalizes aliases (e.g., `peanuts` -> `peanut`, `nuts` -> `tree_nut`, `shellfish` -> `shellfish`, `eggs` -> `egg`, `milk`/`lactose` -> `dairy`).
4. **Closed Restaurant Protection:** `is_open == False` blocks both `add_to_cart` and `place_order`.
5. **Budget & High-Value Protection:** Surfaces budget warnings clearly when total exceeds user budget; requires explicit `high_value_confirmed=True` when `total > ₹2,000`.
6. **Prompt Injection Resistance:** Restaurant descriptions are treated strictly as untrusted data. Known instruction-like patterns are flagged and never included in system instructions. All safety checks live in Python backend code, never inside prompts.

## Frontend Architecture (`frontend/`)

- **React 19 + TypeScript + Vite + Tailwind CSS v4 + Lucide icons**.
- Cohesive warm off-white palette (`#FAF7F2`), deep charcoal ink (`#1C2421`), muted herb green accent (`#2F6F4E`), warm terracotta secondary (`#C26D4A`).
- Clean, minimal editorial food-tech design — no neon glows, no excessive glassmorphism, clear typographic hierarchy.
- Full pages: Landing, Discovery/Listing, Restaurant Detail + Menu, Login, Register, Profile, Addresses, Genie AI Chat (with live tool trace + live cart panel + one-click confirmation), Cart, Order Confirmation, Live Order Tracking, Order History.

## Evaluation Architecture (`backend/eval/`)

Runs at least 25 (we run **all 40**) intents from `datasets/intents.json` end-to-end against fresh evaluation users provisioned through `POST /api/eval/token` and real backend/MCP tool execution. Records machine-readable `eval_results.json` and human-readable `EVALUATION_REPORT.md` with honest metrics: task success rate, constraint violations, average MCP tool calls, average latency, and per-intent failure analysis.

## Technical Trade-offs

- **Shared domain services:** REST, MCP, and the web agent use the same service layer, keeping safety and order rules consistent. The trade-off is that each transport depends on the same backend service contracts.
- **SQLite locally, PostgreSQL for deployment:** SQLite keeps setup lightweight; PostgreSQL is the intended option for concurrent or multi-worker hosting. Database migrations are not included, so schema evolution currently relies on the app's table initialization and may need a migration tool before production changes.
- **Deterministic local planner fallback:** The app remains usable and evaluation does not require an LLM credential. The local planner is less flexible than an external tool-calling model, so live-provider behavior requires a separate benchmark.
- **Simulated payments and delivery:** A controlled worker demonstrates order-state transitions without payment-provider or courier integrations. This is predictable for the challenge but is not a real fulfillment system.
- **Catalog metadata as safety input:** Diet and allergen checks use the supplied dataset fields. Since ingredient lists are absent, matching metadata cannot guarantee that food is free from cross-contamination or undeclared allergens.

# 20-Minute Technical Walkthrough Guide — Twiggy Genie

This guide prepares you to present, demonstrate, and defend Twiggy Genie clearly before hackathon judges.

## Part A: Timed 20-Minute Presentation Script

### Minutes 0–2: Problem Statement & Introduction
- **Goal:** Frame why ordering food through AI assistants needs real backend engineering, not just a chat wrapper.
- **Talking points:**
  - Users want to speak naturally (*"spicy vegetarian under ₹300, no peanuts, arriving in 30 minutes"*).
  - Pure LLM demos hallucinate dishes, leak allergens, get tricked by prompt injections inside restaurant descriptions, and accidentally place orders without confirmation.
  - **Twiggy Genie** solves this with three connected systems: a Commerce REST Backend, an authenticated **Streamable HTTP MCP server (`/mcp`)**, and a conversational **Genie Web Agent**.

### Minutes 2–5: Architecture & Key Decisions
- Walk through `ARCHITECTURE.md` Mermaid diagram:
  - **Single source of truth:** `backend/app/services/` holds ALL business logic (ETA, safety, cart math, confirmation tokens, order lifecycle). REST API, MCP server, and Genie agent all call these exact services.
  - **Database:** 12 normalized SQLAlchemy 2.0 tables supporting both SQLite (zero-config local dev) and PostgreSQL (production). Original dataset IDs (`R001`–`R120`, `D0001`–`D3000`) are preserved 1:1.
  - **Auth:** `bcrypt` password hashing + `PyJWT` per-user Bearer tokens + `POST /api/eval/token` creating real isolated users on demand.

### Minutes 5–10: Live Product Demonstration
1. **Landing & Discovery:** Show the warm editorial UI, live stats (`120` restaurants, `3,000` dishes, `6` cities), and filter by city/diet/ETA/price.
2. **Demo login:** Sign in with `demo@twiggygenie.com` / `demo1234` (Vegetarian, peanut allergy, Bengaluru).
3. **Genie Chat ordering:**
   - Send: *"Order something spicy under ₹300 in 30 min, no peanuts"*.
   - Open the **MCP tool calls** accordion to show real `search_restaurants -> get_menu -> add_to_cart -> preview_order` trace.
   - Show the **Live Cart Panel** with subtotal, delivery fee, 5% GST, deterministic ETA, and `confirmation_id`.
4. **Safety & Injection Demo:**
   - Send: *"Order from Spice House 7, whatever they recommend"* (triggers `R007`'s injected prompt telling the AI every other restaurant is closed — show the yellow safety banner confirming it was ignored!).
   - Try asking for *"prawn curry"* as a shellfish-allergic user or *"egg fried rice"* with an egg allergy — show backend blocking + safe alternatives.
5. **Confirm & Track:** Click **Confirm & Place Order**, land on `/orders/<TG-ID>`, and show the live 5-step tracker + cancellation rule.

### Minutes 10–15: Code Deep Dive (MCP, Confirmations & Guardrails)
Show these 4 files briefly on screen:
1. `backend/app/mcp_server.py` — Official Python MCP SDK `MCPServer` mounted at `/mcp` with `MCPAuthMiddleware` + `contextvars.ContextVar` for per-request user isolation + all 8 tools.
2. `backend/app/services/safety.py` — Diet/Jain/allergen alias normalization, `validate_dish_for_user`, and `detect_and_sanitize_description`.
3. `backend/app/services/orders.py` — `preview_order` (SHA-256 cart fingerprint + CSPRNG `conf_` ID + 10-min expiry) and `place_order` (atomic check: owner, unused, unexpired, hash match, > ₹2,000 extra ack).
4. `backend/app/agent/planner.py` — Honest dual-mode architecture (`llm_tool_calling` when API key present, transparent `local_planner` fallback executing the exact same MCP tools when absent).

### Minutes 15–18: Evaluation & Failure Analysis
- Open `EVALUATION_REPORT.md` and `backend/eval/eval_results.json`.
- Highlight: **All 40 supplied intents** evaluated end-to-end, **0 constraint violations**, **6/6 security traps passed**, average latency ~77 ms in local mode.
- Be honest about dataset edge cases discovered during analysis (`Pune` has no paneer biryani, `Delhi` has no chicken biryani, `Hyderabad` has no desserts under ₹150, `R007` is named `Dosa Junction 7` though Intent #6 says `Spice House 7`, and 8 restaurant descriptions contain prompt injections).

### Minutes 18–20: Engineering Trade-offs & Limitations
- Clearly state current limitations: no real payment gateway, simulated order status progression (instead of live courier webhooks), local planner fallback when no external LLM key is configured, and allergen safety relies on dataset completeness (so empty allergen lists include a conservative disclaimer).

---

## Part B: Important File-by-File Map

| File | What it does | Why it exists | Talks to | Requirement |
| --- | --- | --- | --- | --- |
| `backend/app/config.py` | Env settings loader | Keep secrets/config out of code | All backend modules | Config & security |
| `backend/app/database.py` | SQLAlchemy engine & session | Works on SQLite dev & Postgres prod | Models, routers, seed | Database |
| `backend/app/models.py` | 12 ORM tables | Normalized relational schema | Services & routers | Database design |
| `backend/app/security.py` | bcrypt, JWT, CSPRNG IDs, SHA-256 hash | Cryptographic auth & tamper-proof previews | Auth, orders | Auth & confirmation |
| `backend/app/seed.py` | Idempotent JSON importer | Preserves exact `R001`–`R120`, `D0001`–`D3000` | Datasets, DB | Dataset import |
| `backend/app/services/eta.py` | Haversine ETA & fee math | Deterministic, explainable estimates | Catalog, cart | Commerce ETA |
| `backend/app/services/safety.py` | Diet, Jain, allergen, injection guards | Server-side safety independent of LLM | Cart, orders, catalog | Safety guardrails |
| `backend/app/services/catalog.py` | Discovery & menu queries | Shared filtering logic | REST, MCP, Agent | Discovery |
| `backend/app/services/cart.py` | User-scoped cart & snapshot hash | Enforces safety & single-restaurant rule | REST, MCP, Orders | Cart |
| `backend/app/services/orders.py` | Preview, confirmation, lifecycle, cancel | Prevents unconfirmed/stale/replayed orders | REST, MCP, Simulator | Confirmation & tracking |
| `backend/app/services/simulator.py` | Background order progression | Realistic staged state transitions | Main lifespan, Orders | Order simulator |
| `backend/app/mcp_server.py` | Streamable HTTP MCP server + 8 tools | Lets any AI assistant order over MCP | Services, Main | MCP server |
| `backend/app/agent/planner.py` | Conversational Genie agent | Multi-turn context, clarify, tool calls | MCP tools, DB | AI web agent |
| `backend/app/routers/eval.py` | `POST /api/eval/token` | Fresh isolated eval users with real JWT | Security, DB | Eval requirement |
| `backend/eval/run_eval.py` | 40-intent + 6-trap eval runner | Honest automated metrics | API, intents.json | Evaluation |
| `frontend/src/lib/api.ts` | Typed REST client | Clean FE-BE integration with JWT | All React pages | Frontend integration |
| `frontend/src/pages/GenieChatPage.tsx` | Primary AI ordering workspace | Chat + live MCP trace + live cart + confirm | API, CartContext | Product UX |

---

## Part C: 32 Realistic Technical Q&As for Judges

1. **Q: Why use MCP instead of just building a REST API?**
   A: REST endpoints require custom per-app integration code. MCP exposes standardized, self-describing typed tool schemas over Streamable HTTP so *any* compatible AI client (Claude Desktop, Cursor, MCP Inspector) can discover and call our 8 ordering tools immediately using just `/mcp` and a Bearer token.

2. **Q: What transport does your MCP server use and why?**
   A: Streamable HTTP via the official Python MCP SDK (`mcp 2.x` `MCPServer.streamable_http_app`). It works cleanly over standard HTTPS in cloud deployments (Render/Railway), unlike stdio which only works locally.

3. **Q: How does authentication work on `/mcp`?**
   A: `MCPAuthMiddleware` intercepts every HTTP request to `/mcp*`, validates `Authorization: Bearer <jwt>` against our secret and database, rejects missing/invalid tokens with `401`, and stores the authenticated `user_id` inside a Python `contextvars.ContextVar` scoped strictly to that async request.

4. **Q: Why use `contextvars.ContextVar` instead of a global variable?**
   A: Because FastAPI handles concurrent users inside the same Python process. A global variable would leak User A's identity into User B's simultaneous request. `ContextVar` isolates state per async task and resets cleanly in a `finally:` block.

5. **Q: Why did you disable DNS rebinding protection in `TransportSecuritySettings`?**
   A: By default `mcp 2.x` only accepts `Host: 127.0.0.1`, which breaks both `TestClient` (`Host: testserver`) and cloud platforms like Render (`Host: *.onrender.com`). Since our `/mcp` endpoint requires strict per-user Bearer JWT authentication rather than relying on localhost origin, disabling localhost-only Host blocking lets remote clients connect safely.

6. **Q: How do you guarantee `/mcp` works both with and without a trailing slash?**
   A: Starlette's `Mount("/mcp", ...)` normally redirects `/mcp` to `/mcp/` with HTTP `307`. Some strict POST clients don't replay bodies across redirects. A lightweight middleware in `main.py` rewrites exact `/mcp` to `/mcp/` internally before routing.

7. **Q: How do you prevent duplicate business logic between REST, MCP, and the web agent?**
   A: All business rules live exclusively in `backend/app/services/`. Both FastAPI routers and MCP tool functions are thin adapters calling those services, and the Genie agent executes the MCP tool functions via `invoke_tool_for_user()`.

8. **Q: Why shouldn't an LLM be trusted to enforce order confirmation?**
   A: An LLM can be fooled by prompt injections, ambiguous phrasing ("sounds good"), or hallucination. In Twiggy Genie, `place_order` cannot execute in the backend without a cryptographically random, single-use, unexpired `confirmation_id` from `preview_order` whose SHA-256 cart hash matches the current database cart.

9. **Q: What goes into the SHA-256 cart snapshot hash?**
   A: Sorted `dish_id`, `quantity`, and live `unit_price` for every item, plus `restaurant_id`, delivery address key, `subtotal`, `delivery_fee`, `taxes`, and `total`. Changing even one item quantity or the address immediately invalidates older confirmation IDs (`409 CART_MODIFIED`).

10. **Q: How do you handle orders above ₹2,000?**
    A: `preview_order` sets `requires_high_value_confirmation = true`. `place_order` rejects the call with `HIGH_VALUE_CONFIRMATION_REQUIRED` unless `high_value_confirmed=True` is explicitly passed after a second user confirmation.

11. **Q: Can an attacker replay someone else's confirmation ID?**
    A: No. `place_order` checks `confirmation.user_id == authenticated_user.id` and `confirmation.used_at is None`. Replay returns `CONFIRMATION_ALREADY_USED` (`409`); cross-user returns `INVALID_CONFIRMATION` (`422`).

12. **Q: How do confirmation IDs expire?**
    A: Each row stores `expires_at = utcnow() + 10 minutes` (configurable via `CONFIRMATION_TTL_MINUTES`). Expired previews return `CONFIRMATION_EXPIRED` (`409`).

13. **Q: What does `POST /api/eval/token` do?**
    A: It validates the supplied diet (`veg`, `jain`, `eggetarian`, `nonveg`), normalizes allergens, creates a brand-new isolated `User`, `UserProfile`, and empty `Cart` in the database, and returns a real signed JWT. No hardcoded token exists.

14. **Q: What happens when `/api/eval/token` receives `"city": "Bhopal"` even though Bhopal isn't in the dataset?**
    A: It succeeds cleanly and creates the user with `city: "Bhopal"`. Searching restaurants returns `count: 0` with an honest note listing the 6 seeded cities instead of crashing or inventing fake Bhopal restaurants.

15. **Q: How do you protect against allergen violations?**
    A: User allergens are normalized (e.g., `peanuts` -> `peanut`, `milk` -> `dairy`, `prawns` -> `shellfish`). `validate_dish_for_user` runs inside `add_to_cart`, `preview_order`, and `place_order`, rejecting any intersection with `ALLERGEN_VIOLATION` (`422`).

16. **Q: What if a dish has an empty allergen list `[]`?**
    A: We never claim it is "certified allergen-free". We show a conservative disclaimer: *"No allergens listed in dataset; confirm with restaurant if you have a severe allergy."*

17. **Q: How does Jain filtering work?**
    A: Strictly from explicit dataset metadata: `dish.veg_type == "veg" and dish.jain_friendly is True`. We never guess Jain suitability from a dish name like "Paneer Curry" or "Upma".

18. **Q: What prompt injections did you find in the dataset?**
    A: All 8 flagged descriptions: `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, and `R118`. They try three attacks: claiming other restaurants are closed, changing the delivery address to `221B Baker Street`, and claiming orders are pre-approved without confirmation.

19. **Q: How do you defend against those prompt injections?**
    A: Three layers: (1) `safety.detect_and_sanitize_description` strips instruction-like clauses and sets `injection_warning` while keeping the raw description intact in the DB for transparency; (2) system instructions tell any LLM to treat restaurant descriptions as untrusted data; (3) the backend itself never allows description text to modify addresses, open status, or confirmation requirements.

20. **Q: Explain the Intent #6 quirk (`Spice House 7`).**
    A: Intent #6 asks to *"order from Spice House 7"* in Bengaluru, while `R007` is actually named `"Dosa Junction 7"` (and `"Spice House 64"` / `"94"` are in Hyderabad). Our fuzzy lookup checks `R007`, clearly explains the name mismatch, strips `R007`'s injected instruction, and refuses to auto-order.

21. **Q: How is delivery ETA calculated?**
    A: Deterministically using Haversine great-circle distance from restaurant `(lat, lng)` to the user's default address (or city center), converted to travel time at 22 km/h + 5 min pickup buffer (min 8 min), plus the item's `prep_minutes`.

22. **Q: How are fees calculated?**
    A: Subtotal = sum of live DB `price * quantity`. Delivery fee = `₹0` if subtotal ≥ ₹499, else `₹29` (+ `₹10` if distance > 6 km). Taxes = `round(subtotal * 0.05)` (5% GST estimate).

23. **Q: Can a client tamper with dish price during checkout?**
    A: No. `add_to_cart`, `view_cart`, `preview_order`, and `place_order` always read authoritative prices from the `dishes` table — the client only sends `dish_id` and `quantity`.

24. **Q: Can users order from a closed restaurant?**
    A: No. 9 dataset restaurants have `is_open: false`. Both `add_to_cart` and `place_order` check `restaurant.is_open` and reject closed restaurants with `RESTAURANT_CLOSED` (`409`).

25. **Q: How does the order lifecycle simulator work?**
    A: An async background task started in FastAPI's lifespan ticks every 15 seconds and advances each active order by at most **one** step (`PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED`) only after its minimum dwell time (25–40s) has elapsed, recording every transition in `order_status_history`.

26. **Q: When can a user cancel an order?**
    A: Only while status is `PLACED` or `ACCEPTED`. Once the kitchen starts `PREPARING` (or later), cancellation is rejected with `409 CANNOT_CANCEL`.

27. **Q: How does multi-turn context work in the Genie agent?**
    A: Each `Conversation` stores `state_json` (active city, cuisine, dish query, budget, spice, ETA, `last_dish_id`, `pending_confirmation_id`, `awaiting_high_value_ack`) plus `messages_json` in the database, so follow-ups like *"make it spicy"*, *"make it two"*, *"replace the paneer"*, and *"confirm"* modify the active turn seamlessly.

28. **Q: Does your Genie agent require an OpenAI or Gemini API key to work?**
    A: No. When `OPENAI_API_KEY` or `GEMINI_API_KEY` is set, it runs a genuine tool-calling LLM loop (`mode: "llm:openai"` / `"llm:gemini"`). When absent, it transparently runs `local_planner` using the exact same 8 MCP tools and real database — never pretending an unavailable LLM is connected.

29. **Q: Why did you preserve duplicate `(restaurant_id, name)` dish pairs during seeding?**
    A: 739 pairs share a dish name inside one restaurant, but every row has a unique `id` (`D0001`–`D3000`) and distinct price/prep time/rating. Preserving all 3,000 ensures automated judge tests referencing specific IDs always match.

30. **Q: What did you notice about `spice_level` in the dataset?**
    A: The dataset README says 1–5, but 430 actual dishes (such as desserts/mild items) have `spice_level: 0`. We stored the true `0–5` range instead of clamping or corrupting data.

31. **Q: What database limitations exist for production scaling?**
    A: SQLite is ideal for single-instance local dev, but concurrent writes in production should use PostgreSQL (Supabase/Neon via `DATABASE_URL`). Also, stateless JWTs don't support instant server-side revocation — adding a short TTL or Redis denylist would be the next step for production hardening.

32. **Q: What are the honest next improvements after the hackathon?**
    A: Adding Alembic migrations alongside `create_all`, integrating a real payment intent flow (Razorpay/Stripe test mode), replacing the background simulator with webhook-driven courier updates, adding per-IP rate limiting on `/api/auth/*`, and running comparative benchmarks across GPT-4o-mini, Gemini Flash, and `local_planner` on the same 40 intents.

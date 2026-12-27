# Post-Build Engineering Audit — Twiggy Genie

**Audit Role:** Independent senior software engineer & hackathon evaluator  
**Audit Date:** 2026-12-26  
**Approach:** Direct code inspection, live HTTP server probes, official Python MCP SDK `ClientSession` test, pytest execution, 40-intent evaluation, frontend build/static scan, and targeted fixes verified by re-running tests.

---

## 1. Project Inventory

| Layer | Location | Key Files |
| --- | --- | --- |
| Datasets | `datasets/` | `restaurants.json`/`.csv` (120), `dishes.json`/`.csv` (3,000), `intents.json` (40), `README.md` |
| Backend API | `backend/app/` | `main.py`, `config.py`, `database.py`, `models.py` (12 tables), `schemas.py`, `security.py`, `deps.py`, `seed.py` |
| Routers | `backend/app/routers/` | `auth.py`, `profile.py`, `eval.py`, `restaurants.py`, `cart.py`, `orders.py`, `genie.py` |
| Shared Services | `backend/app/services/` | `eta.py`, `safety.py`, `catalog.py`, `cart.py`, `orders.py`, `simulator.py` |
| MCP Server | `backend/app/mcp_server.py` | Official Python MCP SDK (`mcp 2.x` `MCPServer`), Streamable HTTP at `/mcp`, Bearer auth middleware, 8 tools |
| AI Agent | `backend/app/agent/planner.py` | Dual mode: OpenAI-compatible tool-calling LLM + transparent `local_planner` fallback executing the exact same MCP tools |
| Frontend | `frontend/src/` | React 19, TypeScript, Vite 6, Tailwind v4, Lucide icons; 14 routes, contexts (`Auth`, `Cart`, `Toast`), typed API client |
| Automated Tests | `backend/tests/` | `conftest.py`, `test_auth_and_profiles.py`, `test_commerce_and_safety.py`, `test_orders_and_confirmation.py`, `test_mcp_server.py`, `test_genie_agent.py` |
| Evaluation | `backend/eval/` | `run_eval.py`, `eval_results.json`, `EVALUATION_REPORT.md` |
| Docs & Deploy | Root / `backend/` / `frontend/` | `README.md`, `ARCHITECTURE.md`, `API_DOCUMENTATION.md`, `MCP_SETUP.md`, `DATASET_ANALYSIS.md`, `WALKTHROUGH_GUIDE.md`, `.env.example`, `.gitignore`, `render.yaml`, `backend/Dockerfile`, `frontend/vercel.json` |

---

## 2. Requirement Audit (M1–M6)

| Requirement | Implementation Evidence | Test Result | Status | Missing Work |
| --- | --- | --- | :---: | --- |
| **M1** Authentication & profiles | `routers/auth.py`, `routers/profile.py`, `routers/eval.py`, `security.py` (`bcrypt` + `PyJWT`), `models.py` (`users`, `user_profiles`, `addresses`) | `pytest` auth/profile/eval suite passed (all 4 diets, unique tokens, Bhopal edge case, address CRUD, prod JWT guard) | **PASS** | Live external PostgreSQL check not run; JWT revocation list not implemented (stateless logout) |
| **M2** Commerce API | `routers/restaurants.py`, `routers/cart.py`, `routers/orders.py`, `services/{catalog,eta,cart,orders,simulator}.py` | 120 restaurants / 3,000 dishes seeded, `R001`/`D0001` preserved, Haversine ETA deterministic, closed kitchen `R013` returns `409`, full lifecycle + cancellation rules passed | **PASS** | None for local dev; production Postgres migration testing pending |
| **M3** MCP server (8 tools) | `backend/app/mcp_server.py` mounted at `/mcp` (`streamable_http_app`, `MCPAuthMiddleware`, `contextvars.ContextVar`) | Verified via **both** `TestClient` AND a live **official Python MCP SDK `ClientSession`** over HTTP: 401 without token, `initialize()`, `list_tools()` (all 8 tools + schemas), all 8 tools executed end-to-end, closed `R013` & non-veg `D0002` blocked | **PASS** | Interactive check in MCP Inspector UI not run (CLI/SDK client tested instead) |
| **M4** Conversational Genie agent | `backend/app/agent/planner.py`, `routers/genie.py`, `frontend/src/pages/GenieChatPage.tsx` | Multi-turn (`veg under 300` -> `make it spicy` -> `add two` -> `replace paneer`), clarifying questions, ambiguous non-confirm (`"sounds good maybe later"`), tracking, cancellation, and > ₹2,000 double confirm passed | **PARTIAL** | Live external LLM tool-calling path (`OPENAI_API_KEY` / `GEMINI_API_KEY`) is **NOT TESTED** because no API key is configured in this environment (`local_planner` fallback verified) |
| **M5** Backend-enforced safety | `services/safety.py`, `services/orders.py` (atomic `used_at` claim + SHA-256 cart hash + TTL), `services/cart.py` | Allergen, diet, strict Jain, closed kitchen, cross-user, expired, reused, cart-modified, profile-change-after-add, and all 8 prompt-injection descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) passed | **PASS** | Dataset lacks ingredient lists; empty allergen arrays display conservative disclaimer rather than guaranteeing safety |
| **M6** Evaluation (≥ 25 intents) | `backend/eval/run_eval.py`, `backend/eval/eval_results.json`, `EVALUATION_REPORT.md` | **40 / 40 intents** evaluated end-to-end + **6 / 6 security traps**: **100.0% pass (40/40)**, **0 violations**, 2.02 avg tools, 86.3 ms avg latency (`local_planner`) | **PASS** | Live external LLM benchmark (with measured token cost) pending API key |

---

## 3. Issues Found During Audit & Fixes Applied

| Severity | Finding | Root Cause | Fix Applied | Verified |
| :---: | --- | --- | --- | :---: |
| **High** | Security: `ENVIRONMENT=production` could boot with default dev `JWT_SECRET_KEY` | No startup check in `main.py` | Added fail-fast `RuntimeError` in FastAPI lifespan when `ENVIRONMENT=production` and `dev-only` secret is active | **PASS** (`test_prod_guard.py`) |
| **Medium** | Concurrency: non-atomic confirmation replay check (`confirmation.used_at` read then updated) | Missing conditional UPDATE in `place_order` | Replaced with atomic `UPDATE order_confirmations SET used_at = :now WHERE id = :id AND used_at IS NULL` before creating `Order` | **PASS** (`pytest` 20/20) |
| **Medium** | Intent #10 (`Hyderabad`, `soy` allergy, `"chinese food"`) gave misleading message `"No restaurants found in Hyderabad. Available dataset cities: ..., Hyderabad, ..."` and skipped safe alternatives | `catalog.py` emitted missing-city note whenever filtered query returned 0 rows; `planner.py` checked `search_res["note"]` before `active_cuisine and active_allergens` | Updated `catalog.py` to distinguish missing city vs filter mismatch; reordered `planner.py` to explain soy conflict & offer safe alternatives first | **PASS** (eval rose from **39/40 → 40/40**) |
| **Medium** | Turn 1 `"Find vegetarian food under 300"` rendered `"Here are safe options in **None**"` | `is_refinement` triggered on `"under "` when `state["city"]` was empty | Fixed `active_city = parsed.get("city") or state.get("city") or profile.city` | **PASS** (prints `**Bengaluru**`) |
| **Low** | Ambiguous reply `"sounds good maybe later"` with pending preview re-ran search instead of staying paused (did NOT place order) | No defer-phrase guard when `pending_confirmation_id` exists | Added clean defer reply keeping preview paused and explicitly confirming no order was placed | **PASS** (live probe) |

---

## 4. Security Weaknesses & Honest Limitations

1. **No external LLM API key tested:** External tool-calling (`openai` / `gemini`) is wired to the exact same 8 MCP tool schemas, but only `local_planner` was executed end-to-end here.
2. **Stateless JWT logout:** Logging out discards the client token; it does not server-side revoke the JWT until expiry (`JWT_EXPIRE_MINUTES=1440`).
3. **No rate limiting:** `/api/auth/login`, `/api/auth/register`, and `/api/eval/token` do not yet enforce IP/user rate limits.
4. **SQLite concurrency & leftover temp DB files:** SQLite works well for local dev, but Windows occasionally locks temp SQLite files (`backend/eval_temp.db`, `backend/test_twiggy_genie.db`) before `unlink()`; production should run PostgreSQL.
5. **Allergen dataset completeness:** Empty `allergens: []` arrays only reflect dataset metadata; dishes have no ingredient lists, so severe-allergy disclaimers remain necessary.
6. **External food photography:** `frontend/src/lib/cuisineMedia.ts` uses curated Unsplash image URLs with tinted CSS gradient fallbacks when offline.

---

## 5. UI / UX Review

- Static scan of `frontend/src/`: **0** `TODO`, **0** `FIXME`, **0** `console.log`, **0** `dangerouslySetInnerHTML`.
- Production build (`npm --prefix frontend run build`): **passed** (`dist/index.html`, `dist/assets/index-C5WACbSg.css` 36.52 kB, `dist/assets/index-Cuujg0rD.js` 370.49 kB).
- Visual browser inspection in a headless/live browser: **NOT TESTED** in this audit pass (manual walkthrough recommended before demo day to double-check mobile viewport & Unsplash image loads).
- Minor UX note: `DiscoveryPage` shows `Text filtered` badges on flagged restaurants (`R007`, etc.) and `RestaurantDetailPage` displays an honest safety notice banner explaining untrusted text was filtered.

---

## 6. Deployment Readiness

| Item | Status | Notes |
| --- | :---: | --- |
| `backend/Dockerfile` | **READY** | Runs `python -m app.seed && uvicorn ...` |
| `render.yaml` | **READY** | Needs live `DATABASE_URL`, `CORS_ORIGINS`, optional LLM key |
| `frontend/vercel.json` | **READY** | SPA rewrite configured; needs `VITE_API_BASE_URL` |
| Production JWT guard | **PASS** | Blocks startup if default dev secret is used in production |
| Live cloud URLs | **NOT TESTED** | Not yet deployed to Render / Vercel |
| Public GitHub repository | **NOT TESTED** | Not yet pushed |

---

## 7. Verification Summary After Fixes

- **`python -m pytest backend/tests -q`:** **20 passed, 5 warnings** (11.91s) — warnings are upstream Starlette/AnyIO deprecation notices (`HTTP_422_UNPROCESSABLE_ENTITY`, `BlockingPortal`).
- **`python backend/eval/run_eval.py`:** **40 / 40 passed (100.0%)**, **0 constraint violations**, **2.02 avg MCP tool calls**, **86.3 ms avg latency**, **6 / 6 security traps passed**, `$0.00` cost (`local_planner`).
- **Official Python MCP SDK `ClientSession` (`http://127.0.0.1:8021/mcp`):** **PASS** — 401 without token, initialized, listed all 8 tools with exact required params, ran all 8 tools end-to-end, blocked closed `R013` and non-veg `D0002`.
- **Production JWT startup guard:** **PASS** — raised `RuntimeError` when `ENVIRONMENT=production` with default dev secret.
- **Multi-turn & ambiguous confirmation probe:** **PASS** — T1 shows `**Bengaluru**`, T2 stages preview without placing order, `"sounds good maybe later"` keeps preview paused without placing order, profile change from `nonveg` to `veg` after preview blocks `place_order` with `422 DIET_VIOLATION`.

---

## 8. Prioritised Remaining Fixes (Post-Hackathon / Pre-Submission)

1. **P0 (Before submission):** Deploy backend + PostgreSQL on Render (`DATABASE_URL` + `CORS_ORIGINS`), deploy frontend on Vercel (`VITE_API_BASE_URL`), and verify live `/api/health`, `/api/eval/token`, and `/mcp`.
2. **P0 (Before submission):** Run `npx @modelcontextprotocol/inspector` manually against the live `/mcp` URL and visually inspect all routes in a real browser (desktop + mobile).
3. **P1 (Recommended):** Set `OPENAI_API_KEY` or `GEMINI_API_KEY` in `.env` and run `python backend/eval/run_eval.py` to record real LLM metrics & token cost alongside `local_planner`.
4. **P2 (Hardening):** Add IP rate limiting on auth/eval endpoints, Alembic migrations, and server-side JWT revocation (Redis or token version column).

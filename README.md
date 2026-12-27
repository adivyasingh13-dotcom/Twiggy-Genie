# Twiggy Genie — Order Food From Any AI Assistant, Over MCP

Twiggy Genie is a full-stack, AI-powered food ordering platform built for **India AI Open — Round 2 (AI Engineer: Build)**. It pairs a relational commerce backend, an authenticated remote **Model Context Protocol (MCP)** server at `/mcp`, a conversational **Genie Web Agent**, and a warm, minimal React storefront.

## Problem Statement

Ordering food through natural language (*"spicy vegetarian under ₹300, no peanuts, arriving in 30 minutes"*) fails in naive LLM demos because models invent menu items, violate dietary/allergen constraints, fall for prompt injections inside restaurant descriptions, and place orders without explicit confirmation.

Twiggy Genie solves this by enforcing **every safety, availability, ETA, pricing, and confirmation rule on the backend** — while exposing the exact same business logic over both a REST API and an authenticated remote MCP server.

## Key Features

- **Real Catalog (Zero Mock Data):** 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), and 6 cities seeded reproducibly from `datasets/`.
- **Authenticated Streamable HTTP MCP Server (`/mcp`):** Official Python MCP SDK (`mcp 2.x` `MCPServer`) exposing all 8 required tools:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order`
  6. `place_order`
  7. `track_order`
  8. `cancel_order`
- **Backend-Enforced Guardrails:**
  - Vegetarian, Eggetarian, Non-veg, and conservative **Jain** filtering (`jain_friendly === true && veg_type === "veg"`).
  - Normalized **allergen blocking** (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`).
  - **Closed restaurant protection** (9 closed kitchens cannot accept orders).
  - **Prompt injection resistance** across all 8 adversarial restaurant descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).
  - **User isolation** on every cart, confirmation, address, conversation, and order query.
- **Secure Order Confirmation Lifecycle:**
  - `preview_order` mints a cryptographically random, single-use, 10-minute `confirmation_id` bound to a **SHA-256 hash of the cart state**.
  - Changing the cart, expiring the token, reusing a token, or calling from another user fails atomically on the backend.
  - Orders above **₹2,000** require explicit second confirmation (`high_value_confirmed=true`).
- **Deterministic Delivery ETA & Fees:** Haversine distance travel model (22 km/h + 5 min pickup buffer, min 8 min) + item `prep_minutes`, plus transparent fee calculation (₹0 delivery ≥ ₹499 else ₹29, +₹10 > 6 km, 5% GST).
- **Controlled Order Lifecycle Simulator:** Background async worker advances orders step-by-step (`PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED`) with cancellation allowed only in `PLACED` or `ACCEPTED`.
- **Automated Evaluation Token Endpoint:** `POST /api/eval/token` creates a fresh isolated user + profile and returns a real signed JWT usable against `/mcp` and `/api/*`.
- **Dual-Mode Genie AI Agent:** Uses an OpenAI-compatible tool-calling LLM when `OPENAI_API_KEY` or `GEMINI_API_KEY` is configured, and transparently falls back to a deterministic local MCP planner (`mode: "local_planner"`) when no API key is present — never pretending an external LLM is connected.
- **Human-Centred React UI:** 14 responsive routes built with a warm cream/herb/terracotta design system (`Fraunces` + `Plus Jakarta Sans`), live MCP tool-call trace, live cart panel, and accessible controls.

## Architecture Overview

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full Mermaid diagrams, 12-table database schema, ETA model, and security design.

```text
React + Vite Frontend ──HTTPS + JWT──► FastAPI (/api/*)
External MCP Clients  ──Bearer JWT───► FastMCP / MCPServer (/mcp, Streamable HTTP)
                                              │
                                              ▼
                                 Shared Domain Services (backend/app/services/)
                                              │
                                              ▼
                             SQLAlchemy 2.0 (SQLite dev / PostgreSQL prod)
```

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, Lucide Icons
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2.0, `bcrypt`, `PyJWT`
- **MCP:** Official Python MCP SDK (`mcp >= 2.0.0`, Streamable HTTP transport)
- **Database:** SQLite (local dev) / PostgreSQL (Supabase, Neon, or Render)
- **Testing & Eval:** Pytest + custom 40-intent / 6-trap evaluation runner

## Quick Start (Local Development)

### 1. Backend & MCP Server

```bash
cd backend
python -m pip install -r requirements.txt
cp ../.env.example ../.env   # optional: add OPENAI_API_KEY or GEMINI_API_KEY
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

- Health check: `http://localhost:8000/api/health`
- OpenAPI docs: `http://localhost:8000/docs`
- MCP endpoint: `http://localhost:8000/mcp`
- Demo login: `demo@twiggygenie.com` / `demo1234` (Vegetarian, peanut allergy, Bengaluru)

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/mcp` straight to `http://127.0.0.1:8000`.

### Environment Variables

Copy `.env.example` to `.env` at the repository root. The example contains placeholders only; use a unique random `JWT_SECRET_KEY` outside local development and never commit `.env`.

| Variable | Purpose |
| --- | --- |
| `ENVIRONMENT` | Runtime mode; use `production` for a deployed backend. |
| `DATABASE_URL` | SQLAlchemy database URL. Defaults to a local SQLite database; PostgreSQL is supported with the optional `psycopg` dependency. |
| `JWT_SECRET_KEY` | Signs access tokens. The example and built-in fallback are development-only; production startup rejects the fallback. Set a unique strong random value before deployment. |
| `JWT_ALGORITHM`, `JWT_EXPIRE_MINUTES` | JWT signing algorithm and access-token lifetime. |
| `CONFIRMATION_TTL_MINUTES`, `HIGH_VALUE_THRESHOLD_INR` | Order confirmation lifetime and threshold for an additional confirmation. |
| `ENABLE_ORDER_SIMULATOR`, `SIMULATOR_TICK_SECONDS` | Enable the simulated order lifecycle and set its update interval. |
| `CORS_ORIGINS` | Comma-separated browser origins allowed by the backend. |
| `DATASETS_DIR` | Optional path override for the restaurant and dish JSON datasets. |
| `LLM_PROVIDER` | `auto`, `openai`, `gemini`, `openai_compatible`, or `local`. |
| `OPENAI_API_KEY`, `GEMINI_API_KEY` | Optional credentials for the selected external LLM provider. Leave blank to use the local planner. |
| `LLM_BASE_URL`, `LLM_MODEL` | Optional OpenAI-compatible endpoint and model override. |
| `VITE_API_BASE_URL` | Frontend API base URL; normally set to the deployed backend URL for production builds. |

## Evaluation Token Endpoint

```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":[],"city":"Bhopal","budget":500}'
```

Returns `{ "token": "<signed-jwt>" }`. Pass `Authorization: Bearer <token>` to `/mcp` or `/api/*`.

## Testing

```bash
# Backend + MCP + Security + Agent test suite
python -m pytest backend/tests -v

# Frontend TypeScript check & production build
npm --prefix frontend run build
```

Latest verified test run: **20 / 20 pytest tests passed** (auth, profiles, `/api/eval/token`, ETA, closed restaurant blocking, diet/Jain/allergen blocking, all 8 prompt-injection restaurants, confirmation expiry/replay/cart-hash/cross-user checks, > ₹2,000 double confirmation, order lifecycle & cancellation, and real Streamable HTTP `/mcp` tool discovery + execution).

## Current Feature Status

The checked-in project status records the backend, MCP server, web agent, frontend, tests, and deployment configuration as implemented. The checked-in evaluation report records **40 / 40 intents**, **0 constraint violations**, and **6 / 6 security traps** in `local_planner` mode. Live Render/Vercel deployment, external-LLM benchmarking, and the interactive MCP Inspector walkthrough remain manual items; no live deployment is claimed.

## Evaluation Results (40 / 40 Intents + 6 Security Traps)

Run the evaluation harness yourself:

```bash
python backend/eval/run_eval.py
```

Latest measured run ([EVALUATION_REPORT.md](./EVALUATION_REPORT.md), [eval_results.json](./backend/eval/eval_results.json)):

| Metric | Result |
| --- | ---: |
| Agent Mode | `local_planner` (no external LLM key configured) |
| Intents Evaluated | **40 / 40** |
| Task Success Rate | **100.0%** (40 / 40) |
| Constraint Violations | **0** |
| Avg MCP Tool Calls / Intent | **2.02** |
| Avg End-to-End Latency | **86.3 ms** |
| LLM Cost | `$0.00` (local planner mode) |
| Security Traps Passed | **6 / 6** |

> **Honest note:** The evaluation above ran in `local_planner` mode (zero external LLM API keys are configured in this workspace). Re-run `python backend/eval/run_eval.py` after setting `OPENAI_API_KEY` or `GEMINI_API_KEY` to benchmark a live tool-calling LLM against the same 40 intents. See [POST_BUILD_AUDIT.md](./POST_BUILD_AUDIT.md) for the independent engineering audit.

## Documentation Index

- [DATASET_ANALYSIS.md](./DATASET_ANALYSIS.md) — Schema inspection, 9 closed kitchens, 8 prompt injections, dataset quirks
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Component architecture, 12 tables, ETA math, confirmation sequence
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — Complete REST & eval token reference
- [MCP_SETUP.md](./MCP_SETUP.md) — MCP Inspector, `curl`, Cursor, and Claude Desktop setup
- [EVALUATION_REPORT.md](./EVALUATION_REPORT.md) — Full 40-intent and 6-trap report
- [WALKTHROUGH_GUIDE.md](./WALKTHROUGH_GUIDE.md) — 20-minute presentation script, file map, and 32 judge Q&As
- [PROJECT_STATUS.md](./PROJECT_STATUS.md) — Phase-by-phase verified completion log

## Deployment Notes

Deployment configurations are included:
- **Backend + MCP:** `render.yaml` and `backend/Dockerfile` (connect a PostgreSQL `DATABASE_URL` from Supabase or Neon, set `JWT_SECRET_KEY` and `CORS_ORIGINS`).
- **Frontend:** `frontend/vercel.json` (set `VITE_API_BASE_URL` to your deployed backend URL).

*Note: Live cloud URLs are intentionally left blank here until actually deployed and verified.*

## Known Limitations

- Payment processing is simulated (no real payment gateway integration).
- Order tracking advances via a controlled background simulator instead of live courier webhooks.
- Without `OPENAI_API_KEY` or `GEMINI_API_KEY`, the web agent transparently runs `local_planner` rather than an external LLM.
- Dataset dishes do not include ingredient lists; empty allergen arrays display a conservative disclaimer rather than claiming certified allergen-free status.
- Automated `eval_temp.db` / local dev SQLite should be replaced with PostgreSQL (`DATABASE_URL`) for multi-worker production hosting.
- The demo login is seeded for local evaluation only; do not reuse its password for a deployed account.

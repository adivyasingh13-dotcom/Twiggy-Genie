# Project Status — Twiggy Genie

## Phase 1: Dataset Inspection & Requirements — COMPLETED
- Inspected all 6 files in `datasets/`.
- Verified 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), 40 sample intents, 0 CSV/JSON diffs, 0 orphan dishes.
- Found 9 closed restaurants, 8 prompt-injection descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`), `spice_level` 0–5, 739 duplicate `(restaurant_id, name)` pairs, and Intent #6 referencing `Spice House 7` while `R007` is `Dosa Junction 7`.
- Artifact: `DATASET_ANALYSIS.md`.

## Phase 2: Architecture & Planning — COMPLETED
- Artifacts: `ARCHITECTURE.md`, `DEVELOPMENT_PLAN.md`, `.env.example`, `PROJECT_STATUS.md`.

## Phase 3–4: Backend, Database & Auth — COMPLETED
- Created 12-table SQLAlchemy 2.0 schema (`backend/app/models.py`), `bcrypt` + `PyJWT` security helpers (`backend/app/security.py`), idempotent seeder (`backend/app/seed.py`).
- Executed `python -m app.seed` -> `Seeded 120 restaurants and 3000 dishes (plus demo user).`
- Implemented register, login, logout, profile update, address CRUD, and `POST /api/eval/token` (all 4 diets, unique isolated user per token).

## Phase 5–7: Commerce Backend, Order Lifecycle & Safety — COMPLETED
- Shared services under `backend/app/services/`: `eta.py`, `safety.py`, `catalog.py`, `cart.py`, `orders.py`, `simulator.py`.
- Enforced closed-restaurant blocking, vegetarian/eggetarian/Jain metadata filtering, allergen alias normalization & blocking, prompt-injection sanitization & warning, SHA-256 cart snapshot hashing, single-use expiring `confirmation_id`, > ₹2,000 extra confirmation, controlled order progression, and cancellation rules.

## Phase 8: Remote MCP Server (`/mcp`) — COMPLETED
- Built with official Python MCP SDK (`mcp 2.x` `MCPServer`) using Streamable HTTP transport (`stateless_http=True`, `json_response=True`).
- Fixed `Host` header validation (`TransportSecuritySettings(enable_dns_rebinding_protection=False)`) for cloud & test clients, plus path rewrite so both `/mcp` and `/mcp/` return `200 OK` without 307 redirect.
- Live HTTP probe verified: `POST /mcp` returns `200 OK` with all 8 tools; unauthenticated returns `401`.

## Phase 9: Genie AI Web Agent — COMPLETED
- Built `backend/app/agent/planner.py` with dual honest modes: OpenAI/Gemini tool-calling LLM when API keys are set, and transparent `local_planner` fallback executing the exact same 8 MCP tools when no key is configured.
- Supports multi-turn context, clarifying questions, allergen refusal with alternatives, prompt-injection defense, high-value double confirmation, tracking, and cancellation.

## Phase 10–12: React Frontend & Integration — COMPLETED
- Built 14 responsive routes in `frontend/` using React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons.
- Warm off-white / herb green / terracotta design system (`Fraunces` + `Plus Jakarta Sans`).
- Verified `npm --prefix frontend run build` succeeds with 0 TypeScript errors (`dist/assets/index-Cuujg0rD.js 370.49 kB`).

## Phase 13–14: Automated Testing & Evaluation — COMPLETED
- `python -m pytest backend/tests -q`: **20 / 20 passed** (5 deprecation warnings from Starlette/AnyIO).
- `python backend/eval/run_eval.py`: the checked-in latest `EVALUATION_REPORT.md` records **40 / 40 intents passed (100%)**, **0 constraint violations**, **6 / 6 security traps passed**, avg 2.02 MCP tool calls, avg 86.3 ms latency, `$0.00` cost (`local_planner`).
- Artifacts: `backend/eval/eval_results.json`, `EVALUATION_REPORT.md`.

## Phase 15–17: Documentation, Walkthrough & Deployment Prep — COMPLETED
- Completed `README.md`, `API_DOCUMENTATION.md`, `MCP_SETUP.md`, `WALKTHROUGH_GUIDE.md` (20-min script + file map + 32 Q&As), `.gitignore`, `backend/Dockerfile`, `render.yaml`, `frontend/vercel.json`.

## Remaining Manual / External Items (Not Claimed Done)
- Live cloud deployment to Render (backend + PostgreSQL) and Vercel (frontend) — requires user hosting accounts & credentials.
- Public GitHub repository creation & push — requires user authorization/credentials.
- External LLM API benchmark run (`OPENAI_API_KEY` or `GEMINI_API_KEY`) — no API key present in current environment.
- Manual interactive check in MCP Inspector UI (`npx @modelcontextprotocol/inspector`).

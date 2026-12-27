# Frontend Verification Report — Twiggy Genie (Phase 2)

**Date:** 2026-12-26  
**Frontend URL:** `http://127.0.0.1:5173/`  
**Backend & MCP URL:** `http://127.0.0.1:8000` (MCP at `/mcp`)  
**Demo Account:** `demo@twiggygenie.com` / `demo1234`

## 1. Server Startup Status

| Service | Command | Status | Startup Evidence |
| --- | --- | :---: | --- |
| Backend API + MCP | `python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000` | **PASS** | Running cleanly (PID `10696`): `Order simulator started`, `StreamableHTTP session manager started`, `Application startup complete.` |
| Frontend (Vite) | `npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173` | **PASS** | `VITE v6.4.6 ready in 1327 ms` at `http://127.0.0.1:5173/` |

## 2. Login `422` Bug Debug & Fix

### Root Cause (Verified, Not Guessed)
- Clicking **Log in** with the pre-filled demo credentials sent `POST /api/auth/login` with:
  ```json
  { "email": "demo@twiggygenie.local", "password": "demo1234" }
  ```
- Backend log showed `POST /api/auth/login HTTP/1.1 422 Unprocessable Content`.
- The demo user existed in SQLite (`id=1`, `demo@twiggygenie.local`) and `bcrypt` password verification for `demo1234` returned `True`.
- However, `LoginRequest.email` uses Pydantic v2 `EmailStr` (backed by `email-validator`), which **rejects the RFC 6762 reserved `.local` TLD**:
  > `"value is not a valid email address: The part after the @-sign is a special-use or reserved name that cannot be used with email."`
- Secondary UI error-display bug: `frontend/src/lib/api.ts` only unwrapped string or `{ message }` error payloads, not FastAPI's `detail: [{ loc, msg }]` array, causing the UI to display the generic `"Request failed (422)"`.

### Minimal Fix Applied (Validation Kept Strict)
- `backend/app/seed.py`: Changed demo account email to `demo@twiggygenie.com` and safely migrates an existing `demo@twiggygenie.local` row in place.
- `frontend/src/pages/AuthPages.tsx`: Updated displayed demo email and "Fill demo credentials" button to `demo@twiggygenie.com`.
- `frontend/src/lib/api.ts`: Added handling for FastAPI `detail` validation error arrays so real error messages surface clearly in the UI.
- `backend/tests/test_auth_and_profiles.py`: Added regression test `test_seeded_demo_login_succeeds` verifying both valid login (`demo@twiggygenie.com` → `200`) and continued strict rejection of `.local` (`422`).
- Updated demo credential docs in `README.md`, `MCP_SETUP.md`, and `WALKTHROUGH_GUIDE.md`.

### Fix Verification Evidence
- DB migration verified: `DB user: 1 demo@twiggygenie.com pw_ok: True`.
- `python -m pytest backend/tests/test_auth_and_profiles.py -v`: **5 / 5 passed** (including `test_seeded_demo_login_succeeds`).
- Live backend HTTP probe (`POST http://127.0.0.1:8000/api/auth/login` with `demo@twiggygenie.com` / `demo1234`):
  - `DEMO LOGIN STATUS: 200`
  - `ME STATUS: 200 demo@twiggygenie.com`
- `npm --prefix frontend run build`: **passed** (`dist/assets/index-CDqP12kb.js`, 370.63 kB).

## 3. Verification Matrix

| Area | Status | Evidence / Notes |
| --- | :---: | --- |
| Backend server startup & lifespan | **PASS** | Restarted cleanly on `127.0.0.1:8000` after DB migration |
| Frontend dev server startup & build | **PASS** | Vite dev server running on `127.0.0.1:5173/`; production build passed |
| Demo login API & DB (`demo@twiggygenie.com`) | **PASS** | `200 OK` on live `/api/auth/login` and `/api/auth/me`; `5/5` auth tests pass |
| Live browser click-through of demo login | **NOT TESTED** | Automated Chrome DevTools MCP still disconnected (`DevToolsActivePort` missing). Refresh `http://127.0.0.1:5173/login`, click **Fill demo credentials**, and click **Log in** to confirm in your browser. |
| Landing, Discovery, Menu, Cart, Confirm, Tracking, Genie UI | **NOT TESTED** | Waiting for Chrome remote debugging (`chrome://inspect/#remote-debugging`) or manual walkthrough |
| Mobile (`390x844`) responsive visual check & screenshots | **NOT TESTED** | Waiting for Chrome remote debugging |

## 4. Next Steps

1. Refresh **`http://127.0.0.1:5173/login`** in your browser — click **Fill demo credentials** (`demo@twiggygenie.com` / `demo1234`) and **Log in**.
2. To run automated browser QA & screenshots across every page, enable remote debugging at `chrome://inspect/#remote-debugging` in Chrome and reply when ready.

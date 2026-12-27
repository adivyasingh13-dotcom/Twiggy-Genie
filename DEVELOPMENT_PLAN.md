# Development Plan — Twiggy Genie

| Phase | Scope | Acceptance Criteria |
| --- | --- | --- |
| 1 | Dataset inspection & requirements | `DATASET_ANALYSIS.md` documents all 120 restaurants, 3,000 dishes, 8 injections, 9 closed restaurants, 40 intents |
| 2 | Architecture & planning | `ARCHITECTURE.md`, `DEVELOPMENT_PLAN.md`, `.env.example`, `PROJECT_STATUS.md` created |
| 3 | Backend scaffolding & DB seeding | FastAPI app boots, creates all 12 tables, seeds 120 restaurants & 3,000 dishes idempotently |
| 4 | Auth, profiles, addresses, eval token | Register, login, JWT auth, profile/address CRUD, `POST /api/eval/token` tested |
| 5 | Commerce backend & order lifecycle | Filters, menu, deterministic ETA, closed-restaurant blocking, cart math, order transitions + simulator + cancellation |
| 6 | MCP Server (`/mcp`) | Official Python MCP SDK, Streamable HTTP, Bearer auth, all 8 tools reusing shared services |
| 7 | Genie AI agent & safety | Multi-turn context, clarifying questions, LLM tool-calling + transparent local planner fallback, injection defense |
| 8 | React frontend & design system | All 14 pages, warm minimal design system, responsive mobile/desktop, accessibility |
| 9 | Full-stack integration | All UI actions wired to real backend APIs, cart sync, live order polling, Genie chat trace |
| 10 | Automated tests & security suite | Pytest suite covering auth, isolation, diet/allergen/Jain, ETA, confirmation lifecycle, MCP HTTP & tools, prompt injection, frontend build & smoke tests |
| 11 | Evaluation & reporting | Run all 40 intents end-to-end, save `eval_results.json` & `EVALUATION_REPORT.md` |
| 12 | Docs, walkthrough & deploy prep | Complete `README.md`, `API_DOCUMENTATION.md`, `MCP_SETUP.md`, `WALKTHROUGH_GUIDE.md`, deploy configs (`render.yaml`, `vercel.json`, `Dockerfile`) |

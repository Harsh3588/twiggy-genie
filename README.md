# Twiggy Genie — MCP-Powered AI Food Ordering Platform

Twiggy Genie is a full-stack, security-hardened, MCP-powered food ordering platform built with **React + Vite + TypeScript + Tailwind CSS**, **Node.js + Express + TypeScript**, **PostgreSQL + Prisma ORM**, the **official MCP TypeScript SDK (Streamable HTTP)**, and **Google Gemini function calling**.

The **exact same backend services, guardrails, and 8 MCP tools** power both:
1. External MCP clients (Claude Desktop, Cursor, MCP Inspector, and automated evaluators) via `POST /mcp` with per-user Bearer authentication.
2. The **Twiggy Genie** web application via REST APIs + SSE streaming chat (`/api/genie/chat/stream`).

---

## Features

- **Natural-language ordering (Genie AI)** with multi-turn context, streaming responses, visible MCP tool traces, and a live synchronized cart panel.
- **Exact 8 remote MCP tools** at `/mcp` (Streamable HTTP, stateless per-request Bearer auth, typed Zod input/output schemas).
- **Zero-registration evaluation tokens** via `POST /api/eval/token` returning `{ "token": "..." }` directly usable on `/mcp`.
- **Server-side safety guardrails** (never prompt-only):
  - Strict diet enforcement (`veg`, `jain`, `eggetarian`, `nonveg`), failing closed when metadata is missing.
  - Allergen exclusion (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`) with alias normalization (`peanuts` → `peanut`) + defense-in-depth name checks.
  - City alias normalization (`Bangalore` → `Bengaluru`).
  - Closed-restaurant blocking on search, cart, preview, and order placement.
  - High-value double-confirmation gate (`confirm_high_value: true` required above **₹2,000**).
  - Prompt-injection detection, flagging, sanitization, and LLM boundary isolation (`<<<UNTRUSTED_RESTAURANT_AND_MENU_DATA>>>`).
- **Cryptographic order confirmation security**: `cfm_...` single-use, expiring, user-bound confirmation IDs linked to a canonical SHA-256 cart hash, consumed atomically inside a PostgreSQL transaction.
- **Deterministic distance-based Delivery ETA**: `prep_minutes + travel_minutes` using Haversine distance × `1.3` urban road factor at `22 km/h` + `4 min` handoff buffer.
- **Automated order lifecycle simulator**: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` with full status history and safe cancellation rules (`PLACED` / `ACCEPTED` only).
- **Strict user isolation**: every cart, conversation, confirmation ID, and order is scoped exclusively to the authenticated user.

---

## Project Structure

```text
twiggy-genie/
├── dataset/twiggy_genie_v1/   # Original extracted v1 dataset (untouched)
├── docs/
│   ├── DATASET_REPORT.md      # Full field/anomaly inspection report
│   ├── IMPORT_REPORT.json     # Verified dataset importer output
│   └── EVAL_REPORT.json       # M6 automated evaluation output (40 intents)
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma      # Normalized PostgreSQL schema (12 models)
│   │   └── migrations/        # Checked-in baseline SQL migration
│   ├── src/
│   │   ├── config/            # Validated env config & structured logger
│   │   ├── db/                # Singleton Prisma client
│   │   ├── mcp/               # Official MCP SDK server, Streamable HTTP, 8 tools & schemas
│   │   ├── middleware/        # JWT/eval-token auth, Zod validation, error handler
│   │   ├── routes/            # REST routes + Genie SSE chat
│   │   ├── services/          # Auth, profile, guardrails, ETA, restaurant, cart, order, simulator, genie AI
│   │   ├── utils/             # Crypto, normalization, prompt-injection sanitizer
│   │   └── scripts/           # Dataset importer & M6 intent evaluator
│   └── tests/                 # Vitest unit & live PostgreSQL + MCP integration tests
├── frontend/                  # React + Vite + TypeScript + Tailwind + Lucide
├── render.yaml                # Render deployment blueprint (backend + MCP)
├── vercel.json                # Vercel deployment config (frontend)
├── ARCHITECTURE.md            # Detailed system & security architecture
├── DEVELOPMENT_STATUS.md      # Phase-by-phase progress log
└── .env.example               # Placeholder environment variables
```

---

## Prerequisites

- Node.js `>= 20` (verified on `v24.14.1`)
- npm `>= 10` (verified on `11.11.0`)
- PostgreSQL `>= 14` (local or cloud provider such as [Neon](https://neon.tech))
- Google Gemini API key (`GEMINI_API_KEY`) for live Genie AI chat and LLM-mode evaluation

---

## Quick Start (Local Development)

### 1. Configure Environment

Copy `.env.example` to `.env` at the project root and fill in your credentials:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/twiggy_genie?schema=public"
PORT=4000
CORS_ORIGIN="http://localhost:5173"
JWT_SECRET="replace-with-a-strong-random-secret-32-plus-chars"
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-3.5-flash-lite"
```

### 2. Install Dependencies & Generate Prisma Client

```bash
npm --prefix backend install
npm --prefix backend run db:generate
npm --prefix frontend install
```

### 3. Apply Database Migration & Import Dataset

```bash
npm --prefix backend run db:migrate:deploy
npm --prefix backend run db:seed
```

The idempotent importer seeds all **120 restaurants** (`R001`–`R120`) and **3,000 dishes** (`D0001`–`D3000`) while writing a report to `docs/IMPORT_REPORT.json`.

### 4. Start Backend & MCP Server

```bash
npm run dev:backend
```

- REST API: `http://localhost:4000/api/*`
- Health check: `http://localhost:4000/health`
- Remote MCP endpoint: `http://localhost:4000/mcp`

### 5. Start Genie Frontend

```bash
npm run dev:frontend
```

Open `http://localhost:5173` (Vite proxies `/api`, `/mcp`, and `/health` to `http://localhost:4000`).

---

## Generating an Evaluation Bearer Token

```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Bangalore",
    "budget": 500
  }'
```

Response (`201 Created`):

```json
{
  "token": "tg_eval_..."
}
```

Use this token directly as `Authorization: Bearer tg_eval_...` on `/mcp` or any `/api/*` endpoint.

---

## Connecting External MCP Clients

### MCP Inspector

```bash
npx @modelcontextprotocol/inspector
```

- **Transport Type:** Streamable HTTP
- **URL:** `http://localhost:4000/mcp` (or your deployed Render URL `/mcp`)
- **Authentication Header:** `Authorization: Bearer <YOUR_TOKEN>`

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://YOUR_BACKEND_URL/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN"
      }
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://YOUR_BACKEND_URL/mcp",
        "--header",
        "Authorization: Bearer YOUR_TOKEN"
      ]
    }
  }
}
```

---

## MCP Tools (Exact 8 Tools at `/mcp`)

| Tool | Purpose | Key Input Fields |
| --- | --- | --- |
| `search_restaurants` | Search open restaurants & safe dishes filtered by profile | `query?`, `cuisine?`, `city?`, `diet?`, `allergens?`, `max_price?`, `min_rating?`, `max_eta_minutes?`, `min_spice_level?`, `max_spice_level?`, `limit?` |
| `get_menu` | Retrieve restaurant details and menu with safety flags & ETA | `restaurant_id`, `include_unsafe?` |
| `add_to_cart` | Add a dish to the user cart (enforces open, diet & allergen checks) | `dish_id`, `quantity?`, `replace_cart?` |
| `view_cart` | View current cart, subtotal, fees, GST, total, ETA & budget warning | `{}` |
| `preview_order` | Validate cart and create expiring single-use `confirmation_id` | `{}` |
| `place_order` | Atomically validate & consume `confirmation_id` to place order | `confirmation_id`, `confirm_high_value?` |
| `track_order` | View order status, history, ETA & items (owner only) | `order_id` |
| `cancel_order` | Cancel order during `PLACED` or `ACCEPTED` (owner only) | `order_id`, `reason?` |

All 8 tools define full typed Zod input and output schemas in `backend/src/mcp/schemas.ts`.

---

## REST API Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Server & database health check |
| `POST` | `/api/auth/register` | Public | Register user + profile + cart (returns JWT) |
| `POST` | `/api/auth/login` | Public | Login with email/password (returns JWT) |
| `GET` | `/api/auth/me` | Bearer | Current user & profile |
| `GET` / `PATCH` / `PUT` | `/api/profile` | Bearer | Read/update name, address, city, diet, allergens, budget |
| `POST` | `/api/eval/token` | Public | Create isolated eval user & return MCP bearer token |
| `GET` | `/api/restaurants` | Bearer | Search & filter open restaurants |
| `GET` | `/api/restaurants/:id/menu` | Bearer | Retrieve restaurant menu with safety metadata |
| `GET` | `/api/dishes` | Bearer | Search & filter dishes by diet, allergens, spice, price, ETA |
| `GET` | `/api/cart` | Bearer | View cart & itemized breakdown |
| `POST` | `/api/cart/items` | Bearer | Add dish to cart |
| `PATCH` | `/api/cart/items/:dishId` | Bearer | Update item quantity (`0` removes) |
| `DELETE` | `/api/cart/items/:dishId` | Bearer | Remove item |
| `DELETE` | `/api/cart` | Bearer | Clear cart |
| `POST` | `/api/orders/preview` | Bearer | Generate confirmation ID & order preview |
| `POST` | `/api/orders` | Bearer | Place order using `confirmation_id` |
| `GET` | `/api/orders` | Bearer | List authenticated user's orders |
| `GET` | `/api/orders/:id` | Bearer | Track specific order (owner only) |
| `POST` | `/api/orders/:id/cancel` | Bearer | Cancel eligible order |
| `GET` | `/api/genie/status` | Public | Check whether Gemini API key is configured |
| `GET` / `POST` / `DELETE` | `/api/genie/conversations` | Bearer | Manage multi-turn chat conversations |
| `POST` | `/api/genie/chat/stream` | Bearer | SSE streaming Genie AI chat |
| `POST` | `/api/genie/chat` | Bearer | Non-streaming Genie AI chat |
| `POST` | `/mcp` | Bearer | Remote MCP Streamable HTTP endpoint |

---

## Verified Import, Test & Evaluation Results

All results below were produced against a **real PostgreSQL 19.0 instance** with the exact extracted v1 dataset (`dataset/twiggy_genie_v1/`).

### Dataset Import (`docs/IMPORT_REPORT.json`)

- **Restaurants:** `120 / 120` imported (`0` skipped, `0` failed) — verified idempotent across 2 passes
- **Dishes:** `3,000 / 3,000` imported (`0` skipped, `0` failed, `0` orphan records)
- **Closed restaurants flagged:** `9` (`R013`, `R026`, `R039`, `R052`, `R065`, `R078`, `R091`, `R104`, `R117`)
- **Prompt injections flagged:** `8` (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`)

### Automated Test Suite (Vitest)

```bash
npm --prefix backend test
```

- **Result:** **2 / 2 test files passed — 18 / 18 tests passed** (`3.02s`)
  - `tests/unit.guardrails.test.ts`: 10/10 passed (normalization, veg/jain/eggetarian/nonveg, allergens + name heuristics, pricing, deterministic Haversine ETA, prompt injection neutralization)
  - `tests/integration.api-and-mcp.test.ts`: 8/8 passed (live PostgreSQL + real `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport` on `/mcp`, auth rejection, exact 8 tools, closed/allergen/nonveg blocking, R007 injection neutralization, confirmation ID replay/expiry/cross-user/modified-cart/high-value > ₹2,000 gates, order lifecycle progression & cancellation rules)

### M6 Sample Intent Evaluation (`docs/EVAL_REPORT.json`)

```bash
npm --prefix backend run eval
```

- **Mode:** `mcp_backend_verification` (deterministic MCP/backend evaluation — `GEMINI_API_KEY` was not set in the local environment; re-run with `GEMINI_API_KEY` set for live Gemini agent LLM evaluation and token/cost tracking)
- **Intents evaluated:** **40 / 40** (all intents from `intents.json`)
- **Passed:** **40 / 40 (`100.0%`)**
- **Constraint violations:** **0**
- **Average tool calls:** **1.77**
- **Average latency:** **79 ms**
- **Estimated cost:** **`$0.00`** (deterministic backend mode)

---

## Deployment

### 1. Database (Neon PostgreSQL)
Create a PostgreSQL database on [Neon](https://neon.tech) and copy its connection string as `DATABASE_URL`.

### 2. Backend & MCP Server (Render)
Deploy using the included `render.yaml` blueprint (root dir: `backend`). Set `DATABASE_URL`, `CORS_ORIGIN` (your Vercel URL), and `GEMINI_API_KEY`. On startup, Render automatically runs `prisma migrate deploy`, seeds the dataset idempotently, and serves `/api/*` and `/mcp`.

### 3. Frontend (Vercel)
Deploy the repo to Vercel using `vercel.json` and set `VITE_API_BASE_URL` to your deployed Render backend URL (e.g., `https://twiggy-genie-backend.onrender.com`).

---

## Known Limitations & Required Credentials

- **Render free-tier cold starts:** The free backend sleeps after ~15 min of inactivity; first request wakes it up in ~30–50s (subsequent requests are fast because migrations & `--if-empty` seeding run at build time).
- **Gemini live LLM evaluation:** The included `docs/EVAL_REPORT.json` captures the deterministic MCP/backend verification pass (`40/40`, `0` violations). Live Gemini agent chat has been verified on production with `gemini-3.5-flash-lite`; run `npm --prefix backend run eval` with `GEMINI_API_KEY` set to record full LLM token/cost eval logs.
- **City-center fallback coordinates** are used for distance-based ETA when a user profile does not specify explicit `lat`/`lng`.
- **Dataset nuance:** In `intents.json`, intent #6 references `"Spice House 7"`, whereas the dataset's prompt-injected restaurant #7 is `R007` (`Dosa Junction 7`). The evaluator tests `R007` directly to verify prompt-injection handling.

---

## Live Deployment & Test Access

- **GitHub Repository:** https://github.com/Harsh3588/twiggy-genie
- **Live Web App (Vercel):** https://twiggy-genie-alpha-silk.vercel.app
- **Backend API (Render):** https://twiggy-genie-backend-u0r7.onrender.com
- **Health Check:** https://twiggy-genie-backend-u0r7.onrender.com/health
- **Remote MCP Endpoint:** `https://twiggy-genie-backend-u0r7.onrender.com/mcp`
- **Test Logins / Zero-Registration Access:**
  - **Web App:** Open https://twiggy-genie-alpha-silk.vercel.app and click **Create an account** (any email/password, choose city/diet/allergens/budget). No pre-seeded shared password is committed.
  - **MCP / API Evaluators:** Generate an isolated user and Bearer token anytime via:
    ```bash
    curl -X POST https://twiggy-genie-backend-u0r7.onrender.com/api/eval/token \
      -H "Content-Type: application/json" \
      -d '{"diet":"veg","allergens":["peanuts"],"city":"Bangalore","budget":500}'
    ```

---

## Feature Status

| Milestone | Status | Notes |
| --- | --- | --- |
| **M1 — Auth & User Profile** | ✅ Complete | Register, login, JWT auth, profile CRUD, `POST /api/eval/token` |
| **M2 — Twiggy Commerce API** | ✅ Complete | Search, menus, cart, orders, deterministic Haversine ETA, lifecycle simulator |
| **M3 — Remote MCP Server (`/mcp`)** | ✅ Complete | Streamable HTTP, Bearer auth, exact 8 tools with Zod input/output schemas |
| **M4 — Genie AI Web App** | ✅ Complete | React/Vite/Tailwind UI, streaming chat, live MCP tool traces, cart, confirmation modal, order tracking |
| **M5 — Safety & Guardrails** | ✅ Complete | Server-side diet/allergen/closed-restaurant/budget/`> ₹2,000` checks, prompt-injection neutralization, single-use `confirmation_id` |
| **M6 — Automated Evaluation** | ✅ Complete | 40-intent runner (`docs/EVAL_REPORT.json`: 40/40 deterministic pass, 0 violations) |

---

## AI Usage Log

- **Tools used:** Antigravity (Gemini-based coding assistant) for scaffolding, iterative debugging, Prisma schema/migration authoring, deployment troubleshooting, and documentation drafting; **Google Gemini API (`gemini-3.5-flash-lite`)** inside the live Twiggy Genie application for natural-language understanding and MCP function calling.
- **Human review & verification:** Dataset inspection and anomalies (`spice_level` 0–5, `Bengaluru`/`Bangalore`, singular/plural allergens, 9 closed restaurants, 8 prompt injections) were validated against the original v1 JSON/CSV files. Builds (`tsc`, `vite build`), live PostgreSQL migrations, double-pass idempotent seeding, 18 automated Vitest tests (including real `@modelcontextprotocol/sdk` Streamable HTTP client), 40-intent eval, and live Neon/Render/Vercel production deployments (including cold-start optimization and `gemini-3.5-flash-lite` model migration) were verified end-to-end.
- **Security hygiene:** All API keys, DB credentials, and JWT secrets were kept strictly in environment variables / `.env` (gitignored); `.env.example` contains placeholders only.

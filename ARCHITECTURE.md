# Twiggy Genie — Architecture

## 1. System Architecture

Twiggy Genie uses a **single-core, dual-interface** architecture: the same Express/TypeScript backend services, PostgreSQL database, safety guardrails, and exact 8 MCP tool handlers power both:

1. **External MCP Clients** (Claude Desktop, Cursor, MCP Inspector, hidden evaluators) via Streamable HTTP at `POST /mcp` with per-user Bearer authentication.
2. **Genie AI Web Application** (React + Vite + Tailwind + Lucide) via REST APIs + SSE streaming chat (`/api/genie/chat/stream`), backed by Gemini function calling.

```mermaid
flowchart TB
  subgraph Clients
    Web["Genie Web App (React + Vite)"]
    Ext["External MCP Clients (Claude, Cursor, Inspector)"]
  end

  subgraph Backend["Twiggy Genie Backend (Express + TypeScript)"]
    REST["REST Commerce & Auth API (/api/*)"]
    SSE["Genie SSE Agent (/api/genie/chat/stream)"]
    MCP["Remote MCP Server (/mcp Streamable HTTP)"]
    Auth["Auth Middleware (JWT + Hashed Eval Tokens)"]
    Tools["Canonical 8 MCP Tool Handlers"]
    Guard["Safety Guardrails (Diet, Allergen, Budget, Injection)"]
    ETA["Deterministic Haversine ETA Engine"]
    Sim["Order Lifecycle Simulator"]
  end

  subgraph Data
    PG[("PostgreSQL (Prisma ORM)")]
    Gemini["Google Gemini API"]
  end

  Web -->|JWT Bearer| REST
  Web -->|JWT Bearer + SSE| SSE
  Ext -->|Eval/API Bearer| MCP
  REST --> Auth
  SSE --> Auth
  MCP --> Auth
  SSE <--> Gemini
  SSE --> Tools
  MCP --> Tools
  REST --> Guard
  Tools --> Guard
  Guard --> ETA
  Tools --> PG
  REST --> PG
  Sim --> PG
```

## 2. Database Design (PostgreSQL + Prisma)

Normalized relational schema with strict foreign keys, composite unique constraints, search indexes, and transactional mutations:

| Model | Purpose | Key Constraints / Indexes |
| --- | --- | --- |
| `User` | App & evaluation accounts | `email` unique, `isEvalUser` flag |
| `UserProfile` | Diet, allergens, city, coords, budget | `userId` unique FK, `city` index |
| `AuthToken` | Opaque eval/API bearer tokens | `tokenHash` (SHA-256) unique, expiry & revoke |
| `Restaurant` | 120 dataset restaurants (`R001`–`R120`) | Preserved ID, `hasPromptInjection`, `(city, isOpen)` index |
| `Dish` | 3,000 dataset dishes (`D0001`–`D3000`) | Preserved ID, `restaurantId` FK, `vegType`, `jainFriendly`, `spiceLevel` (0–5), `allergens[]`, `price`, `prepMinutes` |
| `Cart` | One active cart per user | `userId` unique FK, optimistic `version` |
| `CartItem` | Dish line items | Unique `(cartId, dishId)` |
| `OrderConfirmation` | Cryptographic preview tokens | `id` (`cfm_...`), `userId`, `cartHash`, `expiresAt`, `usedAt`, `requiresHighValueConfirm` |
| `Order` | Finalized orders | `id` (`ORD-...`), `userId`, `status`, immutable totals & ETA breakdown |
| `OrderItem` | Immutable price/allergen snapshots | `orderId` FK |
| `OrderStatusHistory` | Full audit trail of lifecycle changes | `(orderId, createdAt)` index |
| `Conversation` / `ConversationMessage` | Multi-turn Genie chat + tool traces | `userId` FK isolation |

## 3. Authentication Flow

1. **Application Users:**
   - `POST /api/auth/register` hashes password with bcrypt (`10` rounds), normalizes city (`Bangalore` → `Bengaluru`) and allergens (`peanuts` → `peanut`), creates `User`, `UserProfile`, `Cart`, and returns a signed JWT.
   - `POST /api/auth/login` validates credentials and returns JWT.
2. **Evaluation Users (`POST /api/eval/token`):**
   - Validates `{ diet, allergens, city, budget }`.
   - Creates a fresh isolated evaluation `User` + `UserProfile` + `Cart`.
   - Generates a cryptographically random opaque bearer token (`tg_eval_<base64url>`).
   - Stores only its SHA-256 hash in `auth_tokens` with TTL (`EVAL_TOKEN_TTL_HOURS`).
   - Returns `{ "token": "..." }` directly usable as `Authorization: Bearer <token>` on `/mcp` and `/api/*`.

## 4. MCP Request Lifecycle (`/mcp`)

The server uses the official `@modelcontextprotocol/sdk` `McpServer` with `StreamableHTTPServerTransport` in **stateless mode** (`sessionIdGenerator: undefined`, `enableJsonResponse: true`):

1. Client sends `POST /mcp` with `Authorization: Bearer <token>`.
2. `handleMcpHttpRequest` verifies the token against `auth_tokens` (or JWT) and resolves the full `AuthenticatedUser` + `UserProfile`. Missing/invalid tokens return HTTP `401` JSON-RPC error `-32001`.
3. A fresh user-scoped `McpServer` registers **exactly 8 tools** with typed Zod input/output schemas:
   - `search_restaurants`
   - `get_menu`
   - `add_to_cart`
   - `view_cart`
   - `preview_order`
   - `place_order`
   - `track_order`
   - `cancel_order`
4. Every tool executes against the authenticated user's ID and profile — no tool accepts a `user_id` parameter, making cross-user access impossible by design.
5. Transport and server close cleanly on HTTP response completion.

## 5. Confirmation ID Security Lifecycle

All confirmation logic is enforced in backend PostgreSQL transactions — never delegated to prompts.

```mermaid
stateDiagram-v2
  [*] --> CartValidated: preview_order()
  CartValidated --> ConfirmationIssued: Generate cfm_ token, SHA-256 cartHash, TTL=10m
  ConfirmationIssued --> Rejected: Expired / Wrong user / Cart modified / Missing high-value flag
  ConfirmationIssued --> Consumed: place_order() atomic updateMany (usedAt IS NULL)
  Consumed --> OrderPlaced: Create Order + OrderItems + History, clear Cart
  Consumed --> Rejected: Reuse attempt blocked
```

Checks performed inside `prisma.$transaction`:
- Exists & belongs to authenticated user (`403 CONFIRMATION_FORBIDDEN`).
- Not already consumed (`409 CONFIRMATION_ALREADY_USED`).
- Not expired (`409 CONFIRMATION_EXPIRED`).
- If `total_amount > ₹2,000`, requires `confirm_high_value: true` (`422 HIGH_VALUE_CONFIRMATION_REQUIRED`).
- Restaurant is still `is_open = true`.
- Every cart item still passes diet & allergen checks.
- Recomputed canonical `cart_hash` (sorted `dishId:qty:unitPrice` + restaurant + total + diet + allergens) matches the preview snapshot (`409 CART_MODIFIED`).
- Atomic compare-and-swap claim (`updateMany` where `id`, `userId`, `usedAt: null`, `expiresAt > now`) prevents concurrent double-placement.

## 6. Deterministic Delivery ETA & Pricing

- **Distance:** Haversine great-circle distance × `1.3` urban road factor.
- **Travel time:** `max(5, round(road_km * (60 / 22) + 4))` (22 km/h average rider speed + 4-minute pickup/handoff buffer).
- **Preparation time:** `dish.prep_minutes` (or `max` across cart items).
- **Total ETA:** `prep_minutes + travel_minutes`.
- **Fallback coords:** City centroids derived directly from the dataset (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Pune`, `Chennai`).
- **Pricing:** `delivery_fee = subtotal >= ₹499 ? 0 : ₹35`, `platform_fee = ₹5`, `tax_amount = round(subtotal * 0.05)`.

## 7. Order Lifecycle & Simulator

Valid linear progression:

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`

- Cancellation is permitted **only** while `PLACED` or `ACCEPTED`.
- Every transition appends a timestamped `OrderStatusHistory` record.
- `simulator.service.ts` periodically advances active orders using compare-and-swap updates when `ORDER_SIMULATOR_ENABLED=true`.

## 8. Guardrail Enforcement Points

| Guardrail | Dataset / Query Layer | Cart / Preview / Order Layer | AI Agent Prompt Layer |
| --- | --- | --- | --- |
| Dietary rules (`veg`, `jain`, `eggetarian`, `nonveg`) | Filtered in SQL & JS; fails closed on missing type | Re-verified in `add_to_cart`, `preview_order`, `place_order` | Profile injected in system prompt |
| Allergens (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`) | Excluded from results; alias-normalized | Checked on declared `allergens[]` + dish name heuristics | Explicit refusal instructions |
| Closed restaurants | Excluded from orderable searches | Blocked in `add_to_cart`, `preview_order`, `place_order` | Never recommends closed |
| Budget & > ₹2,000 gate | `max_price` filter + budget warning | Backend requires `confirm_high_value: true` above ₹2,000 | Explains full fees/GST |
| Prompt injection (8 flagged restaurants) | Flagged in DB & sanitized on output | Address/confirmation never changeable by restaurant text | Outputs wrapped in `<<<UNTRUSTED_RESTAURANT_AND_MENU_DATA>>>` |
| User isolation | All queries scoped by `req.user.id` | Confirmation ID & order ownership checked | Never exposes tokens/keys |

## 9. Key Architectural Trade-offs

| Decision | Chosen Approach | Alternative Considered | Rationale / Trade-off |
| --- | --- | --- | --- |
| **MCP transport mode** | Stateless Streamable HTTP (`sessionIdGenerator: undefined`) | Stateful in-memory sessions | Eliminates session stickiness and stale session errors across Render restarts/load balancers; slightly higher per-request server instantiation overhead, negligible for commerce workloads. |
| **Safety enforcement location** | Authoritative backend services + MCP tool handlers (fail-closed) | Prompt-only instructions | Guarantees diet, allergen, closed-restaurant, confirmation ID, and user-isolation invariants even if an LLM hallucinates or is prompt-injected. Slightly more defensive DB queries on every mutation. |
| **Confirmation ID storage** | PostgreSQL `order_confirmations` with SHA-256 `cart_hash` + atomic `updateMany` | Signed stateless JWT confirmation | Server-side storage prevents replay attacks, supports immediate single-use revocation, and guards against concurrent double-submission via DB compare-and-swap. |
| **Eval token storage** | Opaque random token, SHA-256 hash stored in `auth_tokens` | Self-contained JWT only | Keeps bearer tokens short, revocable, auditable (`lastUsedAt`), and prevents leaking profile fields inside token payloads. |
| **Distance-based ETA** | Deterministic Haversine × `1.3` road factor + city centroid fallback | External Maps API | Zero external latency/API cost, 100% reproducible for automated grading; less precise than live traffic routing when exact `lat`/`lng` are absent. |
| **Build-time seeding (`--if-empty`)** | Run `prisma migrate deploy && node dist/scripts/import-dataset.js --if-empty` in Render `buildCommand` | Seed on every container startup | Keeps Render free-tier cold starts fast (`node dist/index.js`) instead of re-running 3,120 upserts on every wake-up; requires re-running seed manually if dataset files change. |
| **Order status updates** | Polling every 6s + server-side interval simulator | WebSockets | Simpler deployment through serverless/free proxies with no sticky connection issues; small delay (up to 6s) compared to push sockets. |


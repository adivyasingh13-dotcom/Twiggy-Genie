# API Documentation — Twiggy Genie

Base URL (local dev): `http://localhost:8000`
Interactive OpenAPI Docs: `http://localhost:8000/docs`

All authenticated routes require:
```http
Authorization: Bearer <jwt_token>
```

## Health & Metadata

| Method | Path | Auth | Description |
| --- | --- | :---: | --- |
| `GET` | `/api/health` | No | Service health, seeded counts (120 / 3,000), MCP endpoint, active agent mode |
| `GET` | `/api/meta` | No | Cities, cuisines, supported diets, allergens, and total counts |

## Evaluation Token Provisioning

### `POST /api/eval/token`

Creates a fresh isolated user with the requested profile and returns a real signed JWT valid for both `/api/*` and `/mcp`.

Request:
```json
{
  "diet": "veg",
  "allergens": ["peanut"],
  "city": "Bhopal",
  "budget": 500
}
```
Supported `diet` values: `veg`, `jain`, `eggetarian`, `nonveg`.

Response (`200 OK`):
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs..."
}
```

## Authentication

| Method | Path | Auth | Description |
| --- | --- | :---: | --- |
| `POST` | `/api/auth/register` | No | Register a new user + profile (`201 Created`) |
| `POST` | `/api/auth/login` | No | Authenticate email/password and return JWT |
| `POST` | `/api/auth/logout` | Yes | Sign-out acknowledgement |
| `GET` | `/api/auth/me` | Yes | Return current user + profile |

## Profile & Addresses

| Method | Path | Auth | Description |
| --- | --- | :---: | --- |
| `GET` | `/api/profile` | Yes | Fetch user profile |
| `PUT` | `/api/profile` | Yes | Update `name`, `city`, `diet`, `allergens`, `default_budget` |
| `GET` | `/api/addresses` | Yes | List user's delivery addresses |
| `POST` | `/api/addresses` | Yes | Create delivery address (`lat`/`lng` optional; city center default used) |
| `PUT` | `/api/addresses/{id}` | Yes | Update address or mark default |
| `DELETE` | `/api/addresses/{id}` | Yes | Delete address |

## Restaurants & Menus

| Method | Path | Auth | Description |
| --- | --- | :---: | --- |
| `GET` | `/api/restaurants` | Optional | Search & filter by `city`, `cuisine`, `query`, `diet`, `allergens`, `max_price`, `min_rating`, `min_spice`, `max_spice`, `max_eta`, `open_only`, `sort_by`, `limit` |
| `GET` | `/api/restaurants/{id}` | Optional | Restaurant detail + full menu (e.g., `R001`) |
| `GET` | `/api/restaurants/{id}/menu` | Optional | Menu with optional `only_safe`, `diet`, `max_price`, `min_spice`, `max_spice`, `query` |

## Shopping Cart

| Method | Path | Auth | Description |
| --- | --- | :---: | --- |
| `GET` | `/api/cart` | Yes | View cart, fee math, ETA, warnings, and snapshot hash |
| `POST` | `/api/cart/items` | Yes | Add `{ "dish_id": "D0001", "quantity": 1 }`. Optional `?replace_restaurant=true`. Enforces open status, diet, Jain flag, and allergens (`409` closed/multiple restaurants, `422` diet/allergen violation) |
| `PUT` | `/api/cart/items/{dish_id}` | Yes | Update quantity (`0` removes item) |
| `DELETE` | `/api/cart/items/{dish_id}` | Yes | Remove one item |
| `DELETE` | `/api/cart` | Yes | Clear cart |

## Orders & Secure Confirmation

| Method | Path | Auth | Description |
| --- | --- | :---: | --- |
| `POST` | `/api/orders/preview` | Yes | Validates cart and mints a single-use, 10-minute `confirmation_id` |
| `POST` | `/api/orders` | Yes | Places order with `{ "confirmation_id": "...", "high_value_confirmed": false }`. Rejects missing, invalid, expired, reused, cross-user, cart-modified, or unacknowledged > ₹2,000 orders |
| `GET` | `/api/orders` | Yes | List authenticated user's orders |
| `GET` | `/api/orders/{order_id}` | Yes | Track one order with full `status_history` (`404` for other users) |
| `POST` | `/api/orders/{order_id}/cancel` | Yes | Cancel order while `PLACED` or `ACCEPTED` (`409` once `PREPARING` or later) |

## Genie AI Agent

| Method | Path | Auth | Description |
| --- | --- | :---: | --- |
| `POST` | `/api/genie/chat` | Yes | Send `{ "message": "...", "conversation_id": null }` and receive reply, readable `tool_calls` trace, live `cart`, optional `preview`, `active_order`, `warnings`, `suggestions`, and transparent `mode` |
| `GET` | `/api/genie/conversations` | Yes | List saved conversations |
| `GET` | `/api/genie/conversations/{id}` | Yes | Retrieve full history for one conversation |

## Remote MCP Endpoint

- Endpoint: `POST /mcp` (and `/mcp/`)
- Transport: **Streamable HTTP** (`Accept: application/json, text/event-stream`)
- Authentication: `Authorization: Bearer <token>` on every request
- See [MCP_SETUP.md](./MCP_SETUP.md) for full tool schemas and client setup.

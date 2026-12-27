# MCP Server Setup — Twiggy Genie

Twiggy Genie exposes a real remote **Model Context Protocol (MCP)** server built with the official Python MCP SDK (`mcp.server.mcpserver.MCPServer`) using **Streamable HTTP** transport at `/mcp`.

## 1. Get a Per-User Bearer Token

Option A — automated evaluation endpoint:
```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Option B — log in with the local demo account (`demo@twiggygenie.com` / `demo1234`):
```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@twiggygenie.com","password":"demo1234"}'
```

## 2. Endpoint & Authentication

- **Local URL:** `http://localhost:8000/mcp` (both `/mcp` and `/mcp/` work without redirects)
- **Transport:** Streamable HTTP (`stateless_http=True`, `json_response=True`)
- **Required Header:** `Authorization: Bearer <YOUR_JWT_TOKEN>`
- Missing or invalid tokens immediately return `401 Unauthorized`.

## 3. Exposed Tools (8 Total)

| Tool | Purpose | Safety / State Notes |
| --- | --- | --- |
| `search_restaurants` | Filter kitchens by city, cuisine, diet, allergens, price, spice, ETA, rating, open status | Sanitizes & flags prompt-injection text in descriptions |
| `get_menu` | Fetch dishes with price, spice (0–5), allergens, prep time, and ETA | Defaults to `only_safe=True` matching user profile |
| `add_to_cart` | Add a dish ID (e.g., `D0001`) and quantity to the user's cart | Backend blocks closed kitchens, diet/Jain violations, and declared allergens |
| `view_cart` | Read current cart items, fees, ETA, budget warnings, and snapshot hash | Strictly scoped to authenticated user |
| `preview_order` | Validate cart and create a single-use, expiring `confirmation_id` | Flags orders above ₹2,000 for extra confirmation |
| `place_order` | Commit order **only** with valid `confirmation_id` | Rejects missing, invalid, expired, reused, cross-user, or cart-modified IDs |
| `track_order` | Read live order status, ETA, and history timeline | Strictly scoped to owning user |
| `cancel_order` | Cancel order with optional reason | Allowed only in `PLACED` or `ACCEPTED` |

## 4. Test With MCP Inspector

```bash
npx @modelcontextprotocol/inspector
```
In the Inspector UI:
1. Select **Transport Type:** `Streamable HTTP`.
2. Enter **URL:** `http://localhost:8000/mcp`.
3. Add **Header:** `Authorization: Bearer <YOUR_JWT_TOKEN>`.
4. Click **Connect**, then **List Tools** to verify all 8 tools appear.
5. Call `search_restaurants`, `get_menu` (`R001`), `add_to_cart` (`D0001` for a compatible profile), `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`.

## 5. Test Directly With `curl`

```bash
curl -X POST http://localhost:8000/mcp \
  -H "Authorization: Bearer <YOUR_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## 6. Connect Claude Desktop or Cursor

For **Cursor** (`~/.cursor/mcp.json` or `.cursor/mcp.json`):
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:8000/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_JWT_TOKEN>"
      }
    }
  }
}
```

For **Claude Desktop** (via `mcp-remote` bridge when using a remote Streamable HTTP server with Bearer auth):
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://localhost:8000/mcp",
        "--header",
        "Authorization: Bearer <YOUR_JWT_TOKEN>"
      ]
    }
  }
}
```

Replace `http://localhost:8000/mcp` with your deployed HTTPS backend URL (for example `https://twiggy-genie-api.onrender.com/mcp`) for remote clients.

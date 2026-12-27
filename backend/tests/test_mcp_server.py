"""MCP Streamable HTTP integration tests for authentication and all 8 required tools."""

from __future__ import annotations

import json

from fastapi.testclient import TestClient

from tests.conftest import make_eval_headers


def _mcp_rpc(client: TestClient, headers: dict[str, str], method: str, params: dict | None = None, req_id: int = 1):
    payload = {"jsonrpc": "2.0", "id": req_id, "method": method}
    if params is not None:
        payload["params"] = params
    req_headers = {
        **headers,
        "Accept": "application/json, text/event-stream",
        "Content-Type": "application/json",
    }
    resp = client.post("/mcp/", headers=req_headers, json=payload)
    return resp


def _extract_tool_json(resp) -> dict:
    assert resp.status_code == 200, f"HTTP {resp.status_code}: {resp.text}"
    ct = resp.headers.get("content-type", "")
    if "application/json" in ct:
        body = resp.json()
    else:
        # Handle SSE response format if returned
        lines = [ln[5:].strip() for ln in resp.text.splitlines() if ln.startswith("data:")]
        body = json.loads(lines[-1])
    assert "result" in body, body
    res = body["result"]
    if res.get("structuredContent"):
        return res["structuredContent"]
    text = res["content"][0]["text"]
    return json.loads(text)


def test_mcp_requires_valid_bearer_token(client: TestClient):
    no_auth = client.post(
        "/mcp/",
        headers={"Accept": "application/json, text/event-stream"},
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
    )
    assert no_auth.status_code == 401

    bad_auth = client.post(
        "/mcp/",
        headers={
            "Authorization": "Bearer totally-invalid-token",
            "Accept": "application/json, text/event-stream",
        },
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
    )
    assert bad_auth.status_code == 401


def test_mcp_exposes_all_eight_tools_and_executes_full_flow(client: TestClient):
    headers_a = make_eval_headers(client, diet="veg", allergens=["peanut"], city="Bengaluru", budget=800)
    headers_b = make_eval_headers(client, diet="veg", allergens=[], city="Bengaluru", budget=800)

    # 1. Tool discovery
    list_resp = _mcp_rpc(client, headers_a, "tools/list", req_id=1)
    assert list_resp.status_code == 200, list_resp.text
    tool_names = {t["name"] for t in list_resp.json()["result"]["tools"]}
    expected = {
        "search_restaurants",
        "get_menu",
        "add_to_cart",
        "view_cart",
        "preview_order",
        "place_order",
        "track_order",
        "cancel_order",
    }
    assert expected.issubset(tool_names), f"Missing MCP tools: {expected - tool_names}"

    # 2. search_restaurants
    sr = _extract_tool_json(
        _mcp_rpc(client, headers_a, "tools/call", {"name": "search_restaurants", "arguments": {"city": "Bengaluru", "max_price": 350}}, 2)
    )
    assert sr["ok"] is True
    assert sr["count"] > 0

    # 3. get_menu on R001
    gm = _extract_tool_json(
        _mcp_rpc(client, headers_a, "tools/call", {"name": "get_menu", "arguments": {"restaurant_id": "R001", "only_safe": True}}, 3)
    )
    assert gm["ok"] is True
    assert gm["restaurant"]["id"] == "R001"
    safe_dish = gm["dishes"][0]

    # 4. add_to_cart
    ac = _extract_tool_json(
        _mcp_rpc(client, headers_a, "tools/call", {"name": "add_to_cart", "arguments": {"dish_id": safe_dish["id"], "quantity": 1}}, 4)
    )
    assert ac["ok"] is True
    assert ac["cart"]["item_count"] == 1

    # 5. User isolation: User B's cart must be empty
    vb = _extract_tool_json(
        _mcp_rpc(client, headers_b, "tools/call", {"name": "view_cart", "arguments": {}}, 5)
    )
    assert vb["ok"] is True
    assert vb["cart"]["item_count"] == 0

    # 6. preview_order
    pv = _extract_tool_json(
        _mcp_rpc(client, headers_a, "tools/call", {"name": "preview_order", "arguments": {}}, 6)
    )
    assert pv["ok"] is True
    conf_id = pv["confirmation_id"]

    # 7. place_order
    po = _extract_tool_json(
        _mcp_rpc(client, headers_a, "tools/call", {"name": "place_order", "arguments": {"confirmation_id": conf_id}}, 7)
    )
    assert po["ok"] is True
    order_id = po["order"]["order_id"]
    assert po["order"]["status"] == "PLACED"

    # 8. track_order (owner ok, other user denied)
    tr_ok = _extract_tool_json(
        _mcp_rpc(client, headers_a, "tools/call", {"name": "track_order", "arguments": {"order_id": order_id}}, 8)
    )
    assert tr_ok["ok"] is True
    assert tr_ok["order"]["order_id"] == order_id

    tr_b = _extract_tool_json(
        _mcp_rpc(client, headers_b, "tools/call", {"name": "track_order", "arguments": {"order_id": order_id}}, 9)
    )
    assert tr_b["ok"] is False

    # 9. cancel_order
    co = _extract_tool_json(
        _mcp_rpc(client, headers_a, "tools/call", {"name": "cancel_order", "arguments": {"order_id": order_id, "reason": "MCP test"}}, 10)
    )
    assert co["ok"] is True
    assert co["order"]["status"] == "CANCELLED"

# Managed/External Backend & MCP Provider Reference

ThunderWorkbench supports custom plugin backends in any language (Python, Node.js, Go, C++, Rust) as long as the server listens on the assigned loopback port and responds to `health_path`.

For Python 3 plugins, use the zero-dependency single-file SDK `thunder_plugin.py` (standard library only, Python 3.8+).

## Host-Injected Environment Variables

When launching a `managed` backend process, ThunderWorkbench injects:

| Variable | Purpose |
| --- | --- |
| `TW_PLUGIN_PORT` (and `PORT`) | Free loopback TCP port allocated for this plugin instance. Bind `127.0.0.1:$TW_PLUGIN_PORT`. |
| `TW_PLUGIN_ID` | Plugin ID declared in `manifest.json`. |
| `TW_PLUGIN_KEY` | Random per-launch shared secret used for `/mcp` verification and Actuator callbacks. |
| `TW_API_URL` | Host API origin (e.g. `http://127.0.0.1:1270`). |
| `TW_PLUGIN_DATA_DIR` | Plugin-scoped persistent directory (`<data-dir>/plugin-data/<plugin-id>/`). |

## Minimal `thunder_plugin.py` Server

```python
#!/usr/bin/env python3
from thunder_plugin import PluginHttpError, PluginResponse, PluginServer

app = PluginServer(name="my-plugin", version="1.0.0")

# Built-in GET /health -> {"status": "ok", "name": "...", "version": "..."}

@app.get("/api/ping")
def ping(query):
    return {"ok": True, "echo": query.get("msg", "")}

@app.post("/api/compute")
def compute(body):
    if not isinstance(body, dict) or "value" not in body:
        raise PluginHttpError(400, "Missing required field 'value'")
    return {"doubled": body["value"] * 2}

@app.post_raw("/api/upload")
def upload(raw_bytes: bytes, query: dict, headers):
    return PluginResponse(
        body=raw_bytes,
        content_type="application/octet-stream",
        headers={"Content-Disposition": 'attachment; filename="echo.bin"'},
    )

@app.mcp_tool(
    "double_value",
    "Double a numeric value.",
    input_schema={
        "type": "object",
        "properties": {"value": {"type": "number"}},
        "required": ["value"],
    },
)
def mcp_double(args):
    return {"doubled": args["value"] * 2}

if __name__ == "__main__":
    app.run(default_port=48100)
```

## Reverse Proxy URL Mapping

| Frontend SDK Call | Host Route | Forwarded Backend Target |
| --- | --- | --- |
| `tw.backend.getJson("/api/ping")` | `GET /api/plugins/<id>/backend/api/ping` | `GET http://127.0.0.1:<port>/api/ping` |
| `tw.backend.postJson("/api/compute", body)` | `POST /api/plugins/<id>/backend/api/compute` | `POST http://127.0.0.1:<port>/api/compute` |
| `tw.backend.connectWs("/stream")` | `WS /api/plugins/<id>/ws/stream` | `WS ws://127.0.0.1:<port>/stream` |

## Calling Host Actuator API from the Backend

Use `app.invoke_workbench(method, params)` to invoke any ThunderWorkbench Actuator operation permitted by `manifest.json` `permissions`:

- Endpoint: `POST <TW_API_URL>/api/plugins/<id>/request`
- Required headers (sent automatically by `thunder_plugin.py`):
  - `X-Thunder-Workbench-Plugin-Id: <TW_PLUGIN_ID>`
  - `X-Thunder-Workbench-Plugin-Key: <TW_PLUGIN_KEY>`
- Restricted to loopback peers (`127.0.0.1` / `::1`) and authorized against `manifest.json` `permissions`.
- Always check `if not app.plugin_key:` when writing debug endpoints so standalone `python3 server.py` runs remain testable.

## Streamable HTTP MCP Aggregation (`/mcp`)

When `manifest.json` sets `"backend": { "mcp_endpoint": "/mcp", ... }`:

1. After `health_path` succeeds, ThunderWorkbench connects as a Streamable HTTP MCP client (`protocolVersion: "2025-11-25"`).
2. Host sends headers:
   - `Authorization: Bearer <TW_PLUGIN_KEY>`
   - `X-Thunder-Workbench-Plugin-Id: <TW_PLUGIN_ID>`
3. ThunderWorkbench calls `initialize` and `tools/list`, then publishes every tool on the global `/mcp` endpoint under:
   ```text
   plugin__<plugin-id>__<tool-name>
   ```
4. Validation constraints:
   - `inputSchema.type` must be `"object"`.
   - Tool names may contain only ASCII letters, digits, `_`, `-`, and `.`.
   - Full prefixed tool name must be `<= 128` characters (max 256 tools per plugin).
5. Returning a `dict` from `@app.mcp_tool` sets both `content: [{ type: "text", text: "<json>" }]` and `structuredContent: <dict>`.

## Local Verification Commands

```bash
# Start with simulated host env vars
TW_PLUGIN_PORT=48199 TW_PLUGIN_ID=my-plugin TW_PLUGIN_KEY=dev-secret python3 server.py

# Health & HTTP check
curl -s http://127.0.0.1:48199/health

# MCP auth check (expect 401 without Authorization header)
curl -i -s -X POST http://127.0.0.1:48199/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'

# MCP authorized tools/list
curl -s -X POST http://127.0.0.1:48199/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer dev-secret" \
  -H "X-Thunder-Workbench-Plugin-Id: my-plugin" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## IDE Breakpoint Debugging (`External` Override)

Run `python3 server.py --port 48105` inside VS Code / PyCharm, then set **Backend URL** to `http://127.0.0.1:48105` in ThunderWorkbench **Plugin Center** (or set `"backend": { "mode": "external", "url": "http://127.0.0.1:48105", "health_path": "/health" }` in `manifest.json`).

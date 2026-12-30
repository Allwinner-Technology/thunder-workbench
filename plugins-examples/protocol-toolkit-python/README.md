# Protocol Checksum & Log Analyzer (`protocol-toolkit-python`)

Official **Managed Python Backend + MCP** plugin development demo for **ThunderWorkbench Plugin System v2**.

Use this repository/directory as a clean starting point when your plugin needs custom server-side logic (protocol codecs, binary/log parsing, native CLI orchestration, or persistent state) and/or wants to expose custom **MCP tools** to AI assistants via ThunderWorkbench's global `/mcp` endpoint—using **Python 3 standard library only** (`zero pip dependencies`).

---

## Highlights

- **Managed process lifecycle**: ThunderWorkbench allocates a free loopback port, launches `server.py`, waits for `GET /health` to return `2xx`, captures stdout/stderr logs, and automatically restarts on failure (`restart_policy: "on_failure"`).
- **Same-origin reverse proxy**: Frontend UI calls `tw.backend.getJson("/api/info")` and `tw.backend.postJson("/api/checksum", ...)` with relative paths. ThunderWorkbench transparently proxies `/api/plugins/protocol-toolkit-python/backend/*` (and WebSockets under `/ws/*`) so the plugin works identically on localhost, LAN deployments, and Vite HMR setups.
- **Multi-tool MCP aggregation**: Registers two `@app.mcp_tool` handlers (`calc_frame_checksum` and `analyze_serial_log`) over Streamable HTTP JSON-RPC 2.0 (`2025-11-25`), automatically aggregated into ThunderWorkbench's `/mcp` server as:
  - `plugin__protocol-toolkit-python__calc_frame_checksum`
  - `plugin__protocol-toolkit-python__analyze_serial_log`
- **Backend-to-host Actuator callbacks**: Demonstrates calling back into ThunderWorkbench's control plane from Python (`app.invoke_workbench("get_devices")`) authenticated via `TW_PLUGIN_KEY` and enforced against `manifest.json` `permissions`.
- **Smart serial context routing**: Highlight text in a serial terminal and choose **Right-click -> Verify Hex Frame / Analyze Selected Log**—pure hex byte sequences jump to the **Hex Frame & CRC** tab, while log snippets jump to **Crash / Log Scanner**.

---

## Architecture & Data Flow

```mermaid
flowchart LR
    UI["Plugin UI (web/index.html)<br/>window.tw SDK"] -->|"tw.backend.getJson / postJson()"| Proxy["ThunderWorkbench Reverse Proxy<br/>/api/plugins/protocol-toolkit-python/backend/*"]
    Proxy -->|"http://127.0.0.1:$TW_PLUGIN_PORT"| Py["Managed Python Server<br/>server.py + thunder_plugin.py"]
    Py -->|"app.invoke_workbench()<br/>Header: X-Thunder-Workbench-Plugin-Key"| Actuator["Host Actuator API<br/>POST /api/plugins/{id}/request"]
    MCP["Host Global MCP Aggregator<br/>(/mcp)"] -->|"Streamable HTTP JSON-RPC 2.0<br/>Authorization: Bearer $TW_PLUGIN_KEY"| Py
```

---

## Project Structure

```text
protocol-toolkit-python/
├── manifest.json       # Plugin v2 manifest: managed backend, /health, /mcp, permissions & UI contributions
├── server.py           # Zero-dependency Python 3 server: GET/POST APIs, Actuator callback & 2 MCP tools
├── thunder_plugin.py   # Self-contained single-file Python Plugin SDK (bundled for portable .zip installs)
├── web/
│   └── index.html      # Panel & Full-Page frontend communicating via window.tw + tw.backend.*
└── README.md           # Developer guide (this file)
```

> **Important for packaging**: Keep `thunder_plugin.py` inside the plugin directory when creating a `.zip` package so standalone installations in `<data-dir>/plugins/protocol-toolkit-python/` run with zero external dependencies.

---

## Prerequisites

- **Python 3.8+** available on `PATH` as `python3` or `python` (no third-party packages required).
- **ThunderWorkbench** with Plugin System v2.

---

## Quick Start

### 1. Mount for Managed Development in ThunderWorkbench

1. Open **ThunderWorkbench** and open the **Plugins** drawer (bottom of the left sidebar).
2. Click **Mount Dev Plugin** and enter the absolute path to this `protocol-toolkit-python/` directory.
3. Enable the plugin and wait for its status badge to become **running** (you can expand runtime logs directly on the plugin card; log files live at `<data-dir>/logs/plugins/protocol-toolkit-python.log`).
4. Open the plugin via **`Alt+Shift+P`**, the Command Palette (**`Ctrl+Shift+P`** / **`Cmd+Shift+P`**), toolbar buttons, or **Right-click -> Verify Hex Frame / Analyze Selected Log** in a serial terminal.
5. Switch to the **Backend & MCP** tab to verify the live Python PID, aggregated MCP tool names, and the Python-to-host Actuator callback (`Query Devices via Python`).

### 2. Run Standalone & Test Locally with `curl`

You can run `server.py` directly outside ThunderWorkbench to test HTTP endpoints and MCP JSON-RPC calls:

```bash
cd protocol-toolkit-python
python3 server.py --port 48105
```

In another terminal:

```bash
# 1. Health probe & runtime metadata
curl -s http://127.0.0.1:48105/health
curl -s http://127.0.0.1:48105/api/info

# 2. Hex protocol frame checksum calculation
curl -s -X POST http://127.0.0.1:48105/api/checksum \
  -H "Content-Type: application/json" \
  -d '{"hex":"AA 55 01 03 00 00 00 0A"}'

# 3. Kernel panic / error log scan
curl -s -X POST http://127.0.0.1:48105/api/analyze-log \
  -H "Content-Type: application/json" \
  -d '{"text":"[14.88] Unable to handle kernel NULL pointer dereference\n[14.89] PC is at sunxi_uart_irq+0x4c/0x120"}'

# 4. MCP initialize & tools/list (Streamable HTTP JSON-RPC 2.0)
curl -s -X POST http://127.0.0.1:48105/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'

curl -s -X POST http://127.0.0.1:48105/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

# 5. MCP tools/call
curl -s -X POST http://127.0.0.1:48105/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"calc_frame_checksum","arguments":{"hex":"AA 55 01 02"}}}'
```

To test `/mcp` authentication enforcement locally, export `TW_PLUGIN_KEY` before starting `server.py`:

```bash
TW_PLUGIN_ID=protocol-toolkit-python TW_PLUGIN_KEY=dev-secret python3 server.py --port 48105

curl -s -X POST http://127.0.0.1:48105/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer dev-secret" \
  -H "X-Thunder-Workbench-Plugin-Id: protocol-toolkit-python" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

### 3. IDE Breakpoint Debugging (`External Backend` Override)

If you want to attach VS Code / PyCharm breakpoints to `server.py`:

1. Start `python3 server.py --port 48105` inside your IDE debugger.
2. In ThunderWorkbench **Plugin Center**, open this plugin's card settings and set **Backend URL** to `http://127.0.0.1:48105` (or switch `manifest.json` to `"backend": { "mode": "external", "url": "http://127.0.0.1:48105", "health_path": "/health" }`).
3. All frontend `tw.backend.*` requests immediately route to your debugged process.

### 4. Package as a `.zip` for Distribution

ThunderWorkbench accepts `.zip` archives with `manifest.json` at root or inside a **single top-level folder**, without symbolic links or `__pycache__` artifacts.

**Linux / macOS:**

```bash
# Run from the parent directory containing protocol-toolkit-python/
zip -r protocol-toolkit-python-v1.1.0.zip protocol-toolkit-python \
  -x "*/__pycache__/*" "*.pyc" "*.pyo" "*/.venv/*" "*/.git/*" "*/.DS_Store" "*.log" "*.zip"
```

**Windows (PowerShell):**

```powershell
# Remove __pycache__ first if present, then compress from the parent directory
Compress-Archive -Path protocol-toolkit-python -DestinationPath protocol-toolkit-python-v1.1.0.zip -Force
```

**Using the bundled validator & packager script (from repository root):**

```bash
python3 skills/thunder-workbench-plugin-dev/scripts/pack_plugin.py protocol-toolkit-python --out dist/protocol-toolkit-python-v1.1.0.zip
```

Upload the resulting `.zip` in **Plugin Center -> Install ZIP**.

---

## `manifest.json` Backend Configuration Reference

```json
"backend": {
  "mode": "managed",
  "command": "python3 || python",
  "args": ["server.py"],
  "cwd": ".",
  "health_path": "/health",
  "mcp_endpoint": "/mcp",
  "startup_timeout_ms": 15000,
  "restart_policy": "on_failure"
}
```

| Field | Values / Format | Description |
| --- | --- | --- |
| `mode` | `"none"` \| `"managed"` \| `"external"` | `"managed"` spawns a local child process; `"external"` connects to an already-running `url`. |
| `command` | String (`||` fallback supported) | Executable to spawn. `"python3 \|\| python"` tries `python3` first and falls back to `python` (handy across Linux/macOS/Windows). |
| `args` | String array | CLI arguments passed to `command`. Supports `${PORT}` substitution if your binary prefers a flag (e.g. `["--port", "${PORT}"]`). |
| `cwd` | Relative path (default `"."`) | Working directory resolved relative to the plugin folder. |
| `env` | `{ "KEY": "VAL" }` (optional) | Extra static environment variables merged before host-injected `TW_*` variables. |
| `url` | `http://...` or `https://...` | Required for `"external"` mode unless overridden in Plugin Center. |
| `health_path` | Origin-relative path (default `"/health"`) | Must return HTTP `2xx` within `startup_timeout_ms` for the plugin to transition from `starting` to `running`. |
| `mcp_endpoint` | Origin-relative path (e.g. `"/mcp"`) | Optional Streamable HTTP MCP endpoint discovered and aggregated by ThunderWorkbench. |
| `startup_timeout_ms` | Milliseconds (default `15000`) | Maximum wait time for initial health check before marking startup failed. |
| `restart_policy` | `"never"` \| `"on_failure"` \| `"always"` | Automatic restart behavior if the managed child exits unexpectedly (capped at 3 automatic attempts). |

---

## Runtime Environment Variables & Security Model

When ThunderWorkbench launches a `managed` backend, it injects:

| Variable | Description |
| --- | --- |
| `TW_PLUGIN_PORT` / `PORT` | Loopback TCP port assigned by ThunderWorkbench (`PluginServer.run()` binds `127.0.0.1:$TW_PLUGIN_PORT`). |
| `TW_PLUGIN_ID` | Plugin ID from `manifest.json` (`protocol-toolkit-python`). |
| `TW_PLUGIN_KEY` | Random per-launch shared secret for bidirectional authentication. |
| `TW_API_URL` | Base URL of the host ThunderWorkbench HTTP server (e.g. `http://127.0.0.1:1270`). |
| `TW_PLUGIN_DATA_DIR` | Plugin-specific persistent data directory (`<data-dir>/plugin-data/protocol-toolkit-python/`). |

**How authentication & permissions work:**

1. **Host -> Plugin `/mcp`**: ThunderWorkbench sends `Authorization: Bearer <TW_PLUGIN_KEY>` and `X-Thunder-Workbench-Plugin-Id: <TW_PLUGIN_ID>`. `thunder_plugin.py` verifies both in constant time (`hmac.compare_digest`) whenever `TW_PLUGIN_KEY` is present.
2. **Plugin -> Host Actuator (`app.invoke_workbench`)**: `thunder_plugin.py` sends `POST <TW_API_URL>/api/plugins/<id>/request` with `X-Thunder-Workbench-Plugin-Id` and `X-Thunder-Workbench-Plugin-Key`. ThunderWorkbench only accepts callbacks from loopback (`127.0.0.1` / `::1`) and enforces `manifest.json` `permissions` (e.g., `device.read` is required for `get_devices`).
3. **Process privilege notice**: Managed plugin processes run under the same OS user account as ThunderWorkbench (not an isolated sandbox). Only install plugins from trusted sources.

---

## HTTP API & MCP Tool Reference

### HTTP Endpoints

| Method & Path | Request Body | Response Highlights |
| --- | --- | --- |
| `GET /health` | — | `{ "status": "ok", "name": "protocol-toolkit-python", "version": "1.1.0" }` |
| `GET /api/info` | — | Runtime metadata (`pid`, `python_version`, `data_dir`, `workbench_auth_ready`, `mcp_tools`) |
| `GET /api/workbench-devices` | — | Queries host `get_devices` via `app.invoke_workbench()` (returns `connected: false` in standalone mode) |
| `POST /api/checksum` | `{ "hex": "AA 55 01 03" }` | `checksums` (`crc16_modbus`, `crc16_ccitt`, `crc32`, `sum8`, `xor8`) and `framed` (`modbus_rtu_hex`, `ccitt_be_hex`, `sum8_hex`) |
| `POST /api/analyze-log` | `{ "text": "...", "limit": 50 }` | `{ "total_lines": N, "finding_count": M, "findings": [{ "line", "category", "content" }] }` |

### Aggregated MCP Tools

ThunderWorkbench prefixes every plugin MCP tool as `plugin__<plugin-id>__<tool-name>` (up to 128 characters; `inputSchema.type` must be `"object"`):

| Aggregated MCP Name | Parameters | Description |
| --- | --- | --- |
| `plugin__protocol-toolkit-python__calc_frame_checksum` | `{ "hex": string }` (required) | Computes CRC-16/MODBUS, CRC-16/CCITT, CRC-32, SUM8, XOR8, and framed hex payloads. |
| `plugin__protocol-toolkit-python__analyze_serial_log` | `{ "text": string, "limit"?: integer }` | Scans raw serial/kernel logs for Kernel Panic, Oops, Segfault, Watchdog, Call Trace, and I/O errors. |

---

## Extending `thunder_plugin.py`

Beyond `@app.get`, `@app.post`, and `@app.mcp_tool`, the bundled `thunder_plugin.py` SDK also supports binary uploads/downloads and host callbacks:

```python
from thunder_plugin import PluginHttpError, PluginResponse, PluginServer

app = PluginServer(name="my-plugin", version="1.0.0")

# Raw binary upload (e.g. firmware or media file) + binary download response
@app.post_raw("/api/transform")
def handle_upload(raw_bytes: bytes, query: dict, headers):
    if not raw_bytes:
        raise PluginHttpError(400, "Empty upload payload")
    return PluginResponse(
        body=raw_bytes,
        content_type="application/octet-stream",
        headers={"Content-Disposition": 'attachment; filename="output.bin"'},
    )

# Invoke any permitted ThunderWorkbench Actuator operation from Python
devices = app.invoke_workbench("get_devices", {})
```

---

## Troubleshooting

| Symptom | Likely Cause & Fix |
| --- | --- |
| Backend stays `starting` or becomes `failed` | Open plugin logs in Plugin Center (or `<data-dir>/logs/plugins/protocol-toolkit-python.log`). Verify Python 3 is on `PATH`, the server binds `TW_PLUGIN_PORT`, and `GET /health` returns HTTP `200`. |
| `ModuleNotFoundError: No module named 'thunder_plugin'` | Ensure `thunder_plugin.py` is bundled in the same folder as `server.py` inside your `.zip` archive. |
| `401 Unauthorized` when calling `/mcp` | When `TW_PLUGIN_KEY` is set, include both `Authorization: Bearer <TW_PLUGIN_KEY>` and `X-Thunder-Workbench-Plugin-Id: <TW_PLUGIN_ID>`. |
| `403 Forbidden` from `app.invoke_workbench(...)` | Add the required permission (e.g. `device.read`, `serial.read`, `actuator.read`) to `permissions` in `manifest.json` and restart the plugin. |
| MCP tools not visible on host `/mcp` | Check that `backend.mcp_endpoint` is set to `"/mcp"`, the backend status is `running`, and every `@app.mcp_tool` `input_schema` has `"type": "object"`. |

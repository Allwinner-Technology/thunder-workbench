---
name: thunder-workbench-plugin-dev
description: Guide AI agents to design, build, debug, verify, and package ThunderWorkbench v2 plugins (pure-frontend zero-backend panels/pages or managed/external Python/Node/C++ backends with Streamable HTTP MCP tools). Use whenever the user asks to create, modify, debug, or package a ThunderWorkbench plugin.
---

# ThunderWorkbench v2 Plugin Development

Use this skill when creating, modifying, debugging, or packaging plugins for **ThunderWorkbench Plugin System v2**.

## Step 1: Choose the Right Plugin Architecture

Pick the simplest mode that satisfies the user's requirements:

| Mode | When to Use | Required Files | Reference Demo |
| --- | --- | --- | --- |
| **Pure Frontend (`backend` omitted / `mode: "none"`)** | Dashboards, register decoders, live serial plotters, command pads, ADB/power helpers using `window.tw` only. No background process or port needed. | `manifest.json`, `web/index.html` (or built `dist/index.html`) | `serial-quick-tools` |
| **Managed Backend (`backend.mode: "managed"`)** | Custom protocol codecs, heavy parsing, local CLI/FFmpeg/SSH orchestration, binary I/O, or exposing custom **MCP tools** on `/mcp`. | `manifest.json`, `web/index.html`, backend script/binary (for Python: `server.py` + bundled `thunder_plugin.py`) | `protocol-toolkit-python` |
| **External Backend (`backend.mode: "external"`)** | Connecting to an already-running local/LAN service or attaching an IDE debugger to a manually started process. | `manifest.json` (with `backend.url`), `web/index.html` | See [Python Backend & MCP Reference](./references/python-backend-mcp.md) |

## Step 2: Author `manifest.json` (`schema_version: 2`)

Read [Manifest v2 Reference](./references/manifest-v2.md) before writing `manifest.json` to verify all schema rules, valid icons, permissions, and contribution points.

Critical constraints enforced by ThunderWorkbench's validator:
- `schema_version` **must** be `2`.
- `id` may contain only ASCII letters, digits, `_`, `-`, and `.`, and **must not** start with `_`.
- Every `ui.entry`, `panels[].entry`, and `pages[].entry` must be a relative path inside the plugin folder (no leading `/`, no `..`).
- Every `commands[].panel_id` / `page_id` and `menus.*` reference must match an existing declared ID.
- Declare **least-privilege `permissions`** (`device.read`, `serial.read`, `serial.write`, `power.control`, `adb.read`, `adb.control`, `storage`, `terminal`, `actuator.read/write/dangerous`); undeclared capabilities are rejected at runtime.
- Set `"ui": { "entry": "web/index.html", "inject_sdk": true }` so ThunderWorkbench auto-injects `/api/plugins/_runtime/theme.css` and `/api/plugins/_runtime/sdk.js`.

## Step 3: Build the Frontend UI (`window.tw`)

Read [Frontend SDK & Theming Reference](./references/frontend-sdk.md) for the full `window.tw` API, event payloads, CSS theme tokens, and `.tw-*` native utility classes.

Follow these rules in frontend code:
1. Wait for `const ctx = await window.tw.ready();` before relying on host context (`ctx.device`, `ctx.portPath`, `ctx.theme`, `window.tw.meta.surface`).
2. Subscribe to `window.tw.onContextChange(...)` so device switches, port changes, and light/dark theme updates reflect live.
3. Guard standalone browser preview (`if (typeof window.tw === "undefined")`) so opening the HTML directly does not crash.
4. Escape all dynamic strings before interpolating into `innerHTML`.
5. Clean up `tw.serial.subscribe(...)` handles and timers on `beforeunload`.
6. Remember `tw.panel.*` is a no-op when `window.tw.meta.surface === "page"`; hide panel-only chrome (e.g. dock/float toggles) in full-page mode.
7. Always call your custom backend through `window.tw.backend.getJson/postJson/fetch/connectWs("/api/...")`—never hardcode `http://127.0.0.1:<port>`.

## Step 4: Build the Backend & MCP Tools (If Needed)

Read [Python Backend & MCP Reference](./references/python-backend-mcp.md) for `thunder_plugin.py`, environment variables, reverse proxy routing, host Actuator callbacks, and Streamable HTTP MCP details.

Checklist for managed Python backends:
1. Bundle a copy of `thunder_plugin.py` inside the plugin directory next to `server.py` so standalone `.zip` installations work with zero `pip` dependencies.
2. Bind loopback using `TW_PLUGIN_PORT` (handled automatically by `app.run()`).
3. Expose `GET /health` returning HTTP `200` (built into `PluginServer`).
4. For custom MCP tools (`backend.mcp_endpoint: "/mcp"`):
   - Every tool's `input_schema` **must** have `"type": "object"`.
   - Keep `len(f"plugin__{plugin_id}__{tool_name}") <= 128`.
   - Verify `Authorization: Bearer <TW_PLUGIN_KEY>` and `X-Thunder-Workbench-Plugin-Id` (handled automatically by `thunder_plugin.py`).
5. When calling back into ThunderWorkbench via `app.invoke_workbench(method, params)`, ensure the matching permission is declared in `manifest.json` and degrade gracefully if `TW_PLUGIN_KEY` is unset (standalone debugging).

## Step 5: Test & Verify Before Delivery

Run all applicable checks before telling the user the plugin is ready:

1. **Validate syntax**:
   - Parse `manifest.json` as valid JSON.
   - Syntax-check frontend JS and backend Python (`python3 -m py_compile server.py`).
2. **Test managed backend + MCP locally** (when `backend.mode == "managed"`):
   - Start with `TW_PLUGIN_PORT=48199 TW_PLUGIN_ID=<id> TW_PLUGIN_KEY=test-key python3 server.py`.
   - Verify `GET /health` returns `200`.
   - Verify custom HTTP routes (both happy path and `400` invalid-input handling).
   - Verify `POST /mcp` rejects missing auth with `401`, and with valid headers responds cleanly to `initialize`, `tools/list`, and `tools/call`.
3. **Mount in ThunderWorkbench**:
   - Open **Plugin Center -> Mount Dev Plugin**, enter the plugin directory path (plus Vite Dev Server URL if using Vite HMR), enable it, and check logs under `<data-dir>/logs/plugins/<id>.log`.

## Step 6: Package as `.zip` for Distribution

Run the bundled zero-dependency packager script to validate `manifest.json` and build a compliant archive (single top-level `<id>/` folder, no symlinks, no `__pycache__` or `.pyc` files):

```bash
python3 scripts/pack_plugin.py <path-to-plugin-dir> [--out <output.zip>]
```

Install the output `.zip` via **Plugin Center -> Install ZIP** in ThunderWorkbench.

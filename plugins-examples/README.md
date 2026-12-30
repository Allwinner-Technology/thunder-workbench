# ThunderWorkbench Plugin Examples (v2)

Official open-source developer demos, SDKs, and AI coding skill for **ThunderWorkbench Plugin System v2**.

ThunderWorkbench v2 uses a **Frontend-First + Optional Custom Backend + Dockable/Floating Panel & Full-Page** plugin architecture:

- **Zero-Backend Pure-Frontend Plugins**: Ship just `manifest.json` + `web/index.html` (or any React/Vue build output). ThunderWorkbench serves static files from the same origin and automatically injects `window.tw` and live dark/light theme CSS variables—no background process or port needed.
- **Managed / External Custom Backends**: Run a Python, Node.js, Go, or C++ service on an auto-allocated loopback port (or attach an external URL for IDE debugging) with same-origin HTTP/WebSocket reverse proxying, backend-to-host Actuator callbacks, and **Streamable HTTP MCP tool aggregation**.

---

## Included Examples

| Example | Directory | Architecture | What It Demonstrates | Documentation |
| --- | --- | --- | --- | --- |
| **Register Inspector & Serial Plotter** | [`serial-quick-tools/`](./serial-quick-tools) | Pure Frontend (Zero Backend, Vanilla HTML + `window.tw`) | Static hosting, auto-synced theme CSS tokens, Panel + Full-Page dual surface, Command Palette shortcut (`Alt+Shift+R`), toolbars & serial right-click selection forwarding, live `tw.serial.subscribe` waveform plotter, `tw.devices.list`, `tw.power.*`, `tw.storage`, `tw.panel.setBadge/setMode`, `tw.ui.toast/copyText/confirm` | [serial-quick-tools/README.md](./serial-quick-tools/README.md) |
| **Protocol Checksum & Log Analyzer** | [`protocol-toolkit-python/`](./protocol-toolkit-python) | Managed Python 3 Backend + MCP (`thunder_plugin.py`) | Managed child process lifecycle, `GET /health` probe, host-injected `TW_*` env vars, `@app.get` / `@app.post` / `PluginHttpError`, `tw.backend.getJson/postJson` same-origin proxy, `app.invoke_workbench()` host Actuator callback, multi-tool `@app.mcp_tool` aggregation on `/mcp`, smart serial selection routing | [protocol-toolkit-python/README.md](./protocol-toolkit-python/README.md) |

---

## Repository Structure

```text
thunder-workbench-plugins-examples/
├── README.md                                  # This overview guide
├── serial-quick-tools/                        # Demo 1: Zero-backend pure-frontend plugin
├── protocol-toolkit-python/                   # Demo 2: Managed Python 3 backend + MCP plugin
├── skills/
│   └── thunder-workbench-plugin-dev/          # Agent Skill (SKILL.md + references + pack_plugin.py)
├── sdk/
│   ├── js/                                    # @thunder-workbench/plugin-sdk (TS types + ESM + React hooks)
│   └── python/thunder_plugin.py               # Zero-dependency single-file Python 3 backend & MCP SDK
```

---

## Quick Start

### 1. Mount an Example for Live Development

1. Open **ThunderWorkbench** and click **Plugins** (Plugin Center drawer at the bottom of the left sidebar).
2. Click **Mount Dev Plugin** and enter the absolute path to either `serial-quick-tools/` or `protocol-toolkit-python/`.
3. Enable the plugin and launch it from the sidebar, Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`), toolbar button, or serial terminal right-click menu.

### 2. Package & Install as `.zip`

Use the bundled zero-dependency Python 3 packager (validates `manifest.json`, checks entry files, skips symlinks and Python caches, and builds a compliant single-root `.zip` under `dist/`):

```bash
python3 skills/thunder-workbench-plugin-dev/scripts/pack_plugin.py serial-quick-tools --out dist/serial-quick-tools-v1.2.0.zip
python3 skills/thunder-workbench-plugin-dev/scripts/pack_plugin.py protocol-toolkit-python --out dist/protocol-toolkit-python-v1.1.0.zip
```

Upload the generated `.zip` via **Plugin Center -> Install ZIP** in ThunderWorkbench.

---

## AI Coding Agent Skill (`thunder-workbench-plugin-dev`)

Copy [`skills/thunder-workbench-plugin-dev/`](./skills/thunder-workbench-plugin-dev/SKILL.md) into `.agents/skills/` or `.claude/skills/` (compatible with Antigravity, Claude Code, Codex, OpenCode, Cursor, and ThunderWorkbench Nexus) to teach your AI coding assistant how to design, build, test, and package ThunderWorkbench v2 plugins:

- `SKILL.md` — 6-step end-to-end plugin development & verification workflow.
- `references/manifest-v2.md` — Complete `manifest.json` v2 schema, permissions, icons, and ZIP rules.
- `references/frontend-sdk.md` — Full `window.tw` API, event payloads, CSS theme tokens, and `.tw-*` classes.
- `references/python-backend-mcp.md` — `thunder_plugin.py`, `TW_*` environment variables, reverse proxy, Actuator callbacks, and Streamable HTTP MCP details.
- `scripts/pack_plugin.py` — Zero-dependency validator & ZIP packager.

---

## SDKs Included

- **JavaScript / TypeScript SDK** (`sdk/js/`): Type definitions (`index.d.ts`, `react.d.ts`), ESM wrapper (`index.js`), and React hooks (`useThunderContext`, `usePluginEvent`) for Vite/React/Vue plugin projects.
- **Python 3 SDK** (`sdk/python/thunder_plugin.py`): Single-file zero-dependency HTTP + Streamable HTTP MCP (`2025-11-25`) server framework supporting `@app.get`, `@app.post`, `@app.post_raw`, `PluginResponse`, `PluginHttpError`, `@app.mcp_tool`, and `app.invoke_workbench()`.

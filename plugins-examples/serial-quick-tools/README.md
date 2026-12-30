# Register Inspector & Serial Plotter (`serial-quick-tools`)

Official **zero-backend (pure-frontend)** plugin development demo for **ThunderWorkbench Plugin System v2**.

Use this repository/directory as a clean starting point when your plugin only needs HTML/CSS/JavaScript and host hardware capabilities (serial streams, device metadata, power control, persistent KV storage) without running any background server process.

---

## Highlights

- **Zero build, zero backend**: No bundler, no background child process, and no TCP port allocation. ThunderWorkbench serves `web/index.html` directly from the same origin and automatically injects the host SDK (`window.tw`) and live theme tokens (`theme.css`).
- **Dual surface (Panel + Full Page)**: The same HTML entry works both as a docked/floating workspace panel (`contributes.panels`) and as a full-screen page (`contributes.pages` at `/plugins/serial-quick-tools`).
- **All four frontend extension points**:
  - Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) with keyboard shortcut `Alt+Shift+R`
  - Device Task Toolbar (`device_toolbar`)
  - Serial Terminal Toolbar (`serial_toolbar`)
  - Serial Terminal Right-Click Context Menu (`serial_context` -> forwards selected text into the panel)
- **Complete `window.tw` SDK walkthrough**:
  - 32-bit interactive register decoder with bit toggles, bit shifts, bitfield slicing, and serial selection forwarding
  - Real-time serial stream subscription (`tw.serial.subscribe`) with theme-aware Canvas waveform plotting and panel badge updates (`tw.panel.setBadge`), plus an offline **Demo Wave** mode for testing without hardware
  - Host device/port inspection (`tw.devices.list`, `tw.serial.listPorts`), power relay control (`tw.power.status/on/off` + `tw.ui.confirm`), and persistent serial quick-command macros (`tw.serial.write` + `tw.storage.get/set`)

---

## Project Structure

```text
serial-quick-tools/
├── manifest.json       # Plugin v2 manifest: permissions, panels, pages, commands, menus (no backend)
├── web/
│   └── index.html      # Self-contained UI & fully commented window.tw SDK usage
└── README.md           # Developer guide (this file)
```

---

## Architecture

```mermaid
flowchart LR
    Host["ThunderWorkbench Host UI"] -->|"Serves static HTML + injects<br/>theme.css & sdk.js"| Frame["Plugin iframe<br/>(web/index.html)"]
    Frame <-->|"window.tw postMessage RPC<br/>(permission-checked)"| Bridge["Host PluginBridge"]
    Bridge --> Serial["Serial WS Store<br/>(subscribe / write / history)"]
    Bridge --> Actuator["Host Actuator API<br/>(devices / power)"]
    Bridge --> Storage["Plugin KV Storage<br/>(&lt;data-dir&gt;/plugin-data/serial-quick-tools/)"]
```

---

## Quick Start

### 1. Mount for Live Local Development

1. Open **ThunderWorkbench** and click **Plugins** (Plugin Center drawer) at the bottom of the left sidebar.
2. Click **Mount Dev Plugin** and enter the absolute path to this `serial-quick-tools/` directory.
3. Enable the plugin. You can open it through any of the registered entry points:
   - Press **`Alt+Shift+R`** or open the Command Palette (**`Ctrl+Shift+P`** / **`Cmd+Shift+P`**)
   - Click the **Register / Plotter** button in the device or serial toolbar
   - Highlight a hex value (e.g. `0x1A2B3C4D`) inside a serial terminal and choose **Right-click -> Decode Selected Register / Hex Value**
   - Click the plugin in the sidebar **Plugins** section to open either the panel or the full-screen page
4. Edit `web/index.html`, then right-click inside the plugin panel and choose **Reload** to see changes immediately.

> **Offline preview**: You can also open `web/index.html` directly in any browser to inspect the layout, test the 32-bit register decoder, and preview the simulated waveform. Host hardware APIs (`tw.serial.*`, `tw.devices.*`, `tw.power.*`, `tw.storage.*`) become active once mounted in ThunderWorkbench.

### 2. Package as a `.zip` for Distribution

ThunderWorkbench installs `.zip` archives where `manifest.json` is either at the archive root or inside a **single top-level folder**, with **no symbolic links**.

**Linux / macOS:**

```bash
# Run from the parent directory containing serial-quick-tools/
zip -r serial-quick-tools-v1.2.0.zip serial-quick-tools \
  -x "*/.git/*" "*/.DS_Store" "*.log" "*.zip"
```

**Windows (PowerShell):**

```powershell
# Run from the parent directory containing serial-quick-tools\
Compress-Archive -Path serial-quick-tools -DestinationPath serial-quick-tools-v1.2.0.zip -Force
```

**Using the bundled validator & packager script (from repository root):**

```bash
python3 skills/thunder-workbench-plugin-dev/scripts/pack_plugin.py serial-quick-tools --out dist/serial-quick-tools-v1.2.0.zip
```

Upload the resulting `.zip` in **Plugin Center -> Install ZIP**.

---

## `manifest.json` Reference

Every ThunderWorkbench v2 plugin is described by a `manifest.json` file at its root:

| Field | Value in This Demo | Description |
| --- | --- | --- |
| `schema_version` | `2` | Required. Must be `2` for Plugin System v2. |
| `id` | `"serial-quick-tools"` | Unique plugin ID. Allowed characters: ASCII letters, digits, `_`, `-`, `.` (cannot start with `_`). |
| `name` / `version` / `description` | Display metadata | Shown in Plugin Center, Sidebar, and Command Palette. |
| `icon` | `"cpu"` | Built-in icon name (`cpu`, `terminal`, `activity`, `wrench`, `zap`, `bug`, `code`, `gauge`, `layers`, `file`, `server`, `puzzle`). |
| `ui.entry` | `"web/index.html"` | Relative path to the HTML entry file (must stay inside the plugin directory). |
| `ui.inject_sdk` | `true` | Automatically injects `/api/plugins/_runtime/theme.css` and `/api/plugins/_runtime/sdk.js` into `<head>`. |
| `backend` | *(omitted)* | Omitting `backend` (or setting `mode: "none"`) declares a zero-backend pure-frontend plugin. |
| `permissions` | `["device.read", ...]` | Fine-grained capability allowlist enforced by both the host bridge and backend API. |
| `contributes.panels` | `[{ id: "main", ... }]` | Declares dockable/floating panels (`default_mode`: `"dock-right"`, `"dock-bottom"`, or `"floating"`). |
| `contributes.pages` | `[{ id: "workspace", ... }]` | Declares full-screen routes mounted at `/plugins/<plugin-id>`. |
| `contributes.commands` | `open-inspector`, `open-inspector-page` | Registers Command Palette actions and optional keyboard shortcuts. |
| `contributes.menus` | `device_toolbar`, `serial_toolbar`, `serial_context` | Hooks commands or selection events into Workbench toolbars and serial terminal context menus. |

### Permissions Used by This Demo

Any host call not backed by a declared permission is rejected with a permission error:

| Permission | Host APIs Unlocked |
| --- | --- |
| `device.read` | `tw.devices.list()`, `tw.devices.getStatus()`, `tw.devices.getConfig()` |
| `serial.read` | `tw.serial.listPorts()`, `tw.serial.getHistory()`, `tw.serial.subscribe()` |
| `serial.write` | `tw.serial.write()` |
| `power.control` | `tw.power.status()`, `tw.power.on()`, `tw.power.off()`, `tw.power.cycle()` |
| `storage` | `tw.storage.getAll()`, `get()`, `set()`, `delete()`, `clear()` |

Other permissions available in ThunderWorkbench v2 (not required by this demo): `adb.read`, `adb.control`, `terminal`, `actuator.read`, `actuator.write`, `actuator.dangerous`.

---

## `window.tw` SDK & Theming Guide

### 1. Handshake & Reactive Context

```js
// Wait for the host bridge handshake and receive initial context
const ctx = await window.tw.ready();
console.log(ctx.device?.name, ctx.portPath, ctx.theme, window.tw.meta.surface);

// React to device switches, serial port changes, and light/dark theme switches
const unsubscribeCtx = window.tw.onContextChange((nextCtx) => {
  console.log("Updated context:", nextCtx);
});
```

`window.tw.meta.surface` is `"panel"` inside a dockable/floating window and `"page"` inside a full-screen route. Note that `tw.panel.*` methods (such as `setBadge` and `setMode`) return `{ status: "noop" }` when running in `"page"` mode.

### 2. Receiving Serial Terminal Right-Click Selections

Declare an item under `contributes.menus.serial_context` with `"event": "serial.selection"`, then listen for it:

```js
window.tw.onEvent("serial.selection", ({ selection, portPath, deviceId }) => {
  console.log("User selected:", selection, "from", portPath, deviceId);
});
```

### 3. Live Serial Streaming & Sending Commands

```js
// Subscribe to the currently active serial port (pass portPath as first arg to target a specific port)
const unsubscribe = await window.tw.serial.subscribe(({ text, bytes, portPath }) => {
  console.log(`[${portPath}]`, text);
});

// Send data to the active serial port
await window.tw.serial.write("uname -a\n");

// Always unsubscribe on cleanup / beforeunload
unsubscribe();
```

### 4. Plugin-Scoped Persistent KV Storage

```js
await window.tw.storage.set("quickCommands", [{ label: "Kernel", cmd: "uname -a" }]);
const saved = await window.tw.storage.get("quickCommands", []);
```

Values are stored as JSON on the host under `<data-dir>/plugin-data/serial-quick-tools/storage.json`.

### 5. Host Theme CSS Tokens & Native Utility Classes

When `ui.inject_sdk` is `true`, `/api/plugins/_runtime/theme.css` automatically syncs the host's dark/light theme and accent color via CSS variables:

- **Surfaces & Borders**: `--base`, `--surface`, `--surface-hover`, `--border`, `--border-subtle`
- **Typography**: `--text-primary`, `--text-secondary`, `--text-muted`
- **Accent & Status**: `--accent`, `--accent-hover`, `--accent-muted`, `--accent-text`, `--status-success`, `--status-warning`, `--status-danger`
- **Ready-to-use UI Classes**: `.tw-subnav`, `.tw-subnav-tabs`, `.tw-subnav-tab`, `.tw-container`, `.tw-card`, `.tw-row`, `.tw-btn`, `.tw-btn-primary`, `.tw-btn-danger`, `.tw-input`, `.tw-select`, `.tw-textarea`, `.tw-mono`, `.tw-badge`, `.tw-muted`, `.tw-secondary`, `.tw-table`

---

## Adapting This Demo for Your Own Plugin

1. Copy this directory and change `id`, `name`, `description`, and `contributes.*.id` in `manifest.json`.
2. Trim `permissions` down to only the capabilities your plugin actually calls.
3. Keep `web/index.html` zero-build for lightweight tools, or switch to a Vite/React/Vue build (`ui.entry: "dist/index.html"`) and enter your Vite Dev Server URL (e.g. `http://localhost:5174`) in **Mount Dev Plugin** for instant HMR.
4. Need custom server-side processing, native CLI invocation, or AI **MCP tools**? See the companion Python backend demo (`protocol-toolkit-python`).

---

## Troubleshooting

| Symptom | Likely Cause & Fix |
| --- | --- |
| Blank panel or `window.tw is undefined` | Verify `ui.entry` exists relative to `manifest.json` and `ui.inject_sdk` is `true`. |
| `Plugin permission required` error | Add the missing capability to `permissions` in `manifest.json`, then click **Scan** or toggle the plugin off/on in Plugin Center. |
| `No serial port specified or active` | Open a serial terminal tab in ThunderWorkbench first, or query `tw.serial.listPorts()` and pass an explicit `portPath`. |
| `Invalid plugin zip archive` on install | Ensure `manifest.json` is at the ZIP root or inside a single top-level folder, and remove any symlinks before zipping. |

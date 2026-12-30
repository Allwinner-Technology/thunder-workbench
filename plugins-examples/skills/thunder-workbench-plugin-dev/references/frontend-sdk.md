# Frontend SDK (`window.tw`) & Theme Reference

When `ui.inject_sdk` is `true` in `manifest.json`, ThunderWorkbench automatically inserts these tags at the top of `<head>`:

```html
<link rel="stylesheet" href="/api/plugins/_runtime/theme.css">
<script src="/api/plugins/_runtime/sdk.js"></script>
```

For Vite/React/TypeScript plugins (especially during HMR on `http://localhost:5174`), install `@thunder-workbench/plugin-sdk` (`sdk/js`), which exports `tw` and React hooks (`useThunderContext`, `usePluginEvent`).

## Runtime Metadata & Context

```js
const ctx = await window.tw.ready();
// ctx: {
//   theme: "dark" | "light",
//   accent: string,
//   language: string,
//   cssVariables: Record<string, string>,
//   deviceId: string | null,
//   device: { id, name, ports: [{ port_path, baud_rate, label }], adb?, power_channel? } | null,
//   portPath: string | null,
//   routePath: string
// }

const meta = window.tw.meta;
// meta: {
//   pluginId: string,
//   instanceId: string,
//   surface: "panel" | "page",
//   panelId: string | null,
//   panelMode: "floating" | "dock-right" | "dock-bottom",
//   capabilities: string[],
//   apiBasePath: string,
//   backendProxyBaseUrl: string,
//   wsProxyBaseUrl: string
// }
```

## Subscriptions & Events

```js
// Triggered when user switches device, active serial port, theme, or accent color
const unsubCtx = window.tw.onContextChange((nextCtx) => { /* ... */ });

// Triggered by serial_context right-click menus or custom host events
const unsubSel = window.tw.onEvent("serial.selection", ({ deviceId, portPath, selection, menuId, timestamp }) => {
  /* ... */
});
```

## Host Hardware, Storage & UI APIs

### Devices (`device.read`)
```js
const devices = await window.tw.devices.list();       // Array<Device>
const status  = await window.tw.devices.getStatus();  // defaults to active deviceId
const config  = await window.tw.devices.getConfig();
```

### Serial Ports (`serial.read` / `serial.write`)
```js
const ports = await window.tw.serial.listPorts();
// -> { activePortPath, openPorts, devicePorts: [{ deviceId, deviceName, portPath, label, baudRate, isConnected }] }

const hist = await window.tw.serial.getHistory();     // { portPath, text, dataBase64 }
await window.tw.serial.write("uname -a\n");           // writes to active port
await window.tw.serial.write("/dev/ttyUSB0", "ls\n"); // writes to explicit port

const unsub = await window.tw.serial.subscribe(({ portPath, text, bytes, dataBase64, timestamp, isSent }) => {
  console.log(text);
});
// Always call unsub() on cleanup / beforeunload
```

### Power Control (`power.control`)
```js
await window.tw.power.status();                       // default relay: "power_relay"
await window.tw.power.on();
await window.tw.power.off();
await window.tw.power.cycle(undefined, 1000);         // optional deviceId, delayMs
```

### ADB (`adb.control`) & Host Terminal (`terminal`)
```js
await window.tw.adb.shell("getprop ro.build.version.release");

const { sessionId } = await window.tw.terminal.create();
await window.tw.terminal.write(sessionId, "ls -la\n");
await window.tw.terminal.resize(sessionId, 100, 30);
await window.tw.terminal.close(sessionId);
// Listen via tw.onEvent("terminal.data" | "terminal.error" | "terminal.close", ...)
```

### Persistent KV Storage (`storage`)
Stored at `<data-dir>/plugin-data/<plugin-id>/storage.json`:
```js
await window.tw.storage.set("myKey", { foo: "bar" });
const val = await window.tw.storage.get("myKey", null);
const all = await window.tw.storage.getAll();
await window.tw.storage.delete("myKey");
await window.tw.storage.clear();
```

### Panel Window Controls & Host UI
```js
// Panel methods return { status: "noop" } when meta.surface === "page"
await window.tw.panel.setTitle("Custom Title");
await window.tw.panel.setBadge("LIVE");               // pass null to clear
await window.tw.panel.setMode("floating");            // "floating" | "dock-right" | "dock-bottom"
await window.tw.panel.resize(520, 640);
await window.tw.panel.minimize();
await window.tw.panel.restore();
await window.tw.panel.close();
await window.tw.panel.open("secondary-panel", { foo: 1 });

await window.tw.ui.toast("Saved", { variant: "success" }); // "info" | "success" | "warning" | "error"
const confirmed = await window.tw.ui.confirm({ title: "Confirm", message: "Proceed?" });
await window.tw.ui.copyText("0x1A2B3C4D");
await window.tw.ui.navigate("/plugins/my-plugin");
```

### Custom Backend Proxy (`tw.backend.*`)
```js
const info = await window.tw.backend.getJson("/api/info");
const res  = await window.tw.backend.postJson("/api/checksum", { hex: "AA 55" });
const raw  = await window.tw.backend.fetch("/api/download");
const ws   = window.tw.backend.connectWs("/events");
```

### Direct Actuator Escape Hatch (`actuator.read` / `write` / `dangerous`)
```js
const methods = await window.tw.listMethods();
const output  = await window.tw.invoke("get_backend", {});
```

## Auto-Synced Theme Variables & Native CSS Classes

`theme.css` syncs these CSS variables automatically on `<html data-theme="dark|light">`:
- Surfaces: `--base`, `--surface`, `--surface-hover`, `--overlay`, `--border`, `--border-subtle`
- Text: `--text-primary`, `--text-secondary`, `--text-muted`
- Accent & Status: `--accent`, `--accent-hover`, `--accent-muted`, `--accent-text`, `--status-success`, `--status-warning`, `--status-danger`
- Chart Palette: `--data-orange`, `--data-blue`, `--data-purple`, `--data-cyan`, `--data-green`, `--data-rose`

Built-in zero-build classes:
- Layout: `.tw-subnav`, `.tw-subnav-tabs`, `.tw-subnav-tab`, `.tw-subnav-tab.active`, `.tw-container`, `.tw-card`, `.tw-row`
- Controls: `.tw-btn`, `.tw-btn-primary`, `.tw-btn-danger`, `.tw-input`, `.tw-select`, `.tw-textarea`
- Typography & Data: `.tw-mono`, `.tw-badge`, `.tw-muted`, `.tw-secondary`, `.tw-table-wrap`, `.tw-table`

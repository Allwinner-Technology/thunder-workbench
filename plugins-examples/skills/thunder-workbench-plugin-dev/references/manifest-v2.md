# `manifest.json` v2 Schema Reference

Every ThunderWorkbench v2 plugin must contain a `manifest.json` file at its root directory (or inside a single top-level directory when distributed as a `.zip`).

## Complete Example

```json
{
  "schema_version": 2,
  "id": "my-debug-plugin",
  "name": "My Debug Plugin",
  "description": "Concise summary shown in Plugin Center and Command Palette.",
  "version": "1.0.0",
  "icon": "cpu",
  "ui": {
    "entry": "web/index.html",
    "inject_sdk": true
  },
  "backend": {
    "mode": "managed",
    "command": "python3 || python",
    "args": ["server.py"],
    "cwd": ".",
    "env": {},
    "health_path": "/health",
    "mcp_endpoint": "/mcp",
    "startup_timeout_ms": 15000,
    "restart_policy": "on_failure"
  },
  "permissions": [
    "device.read",
    "serial.read",
    "serial.write",
    "storage"
  ],
  "contributes": {
    "panels": [
      {
        "id": "main",
        "title": "My Panel",
        "entry": "web/index.html",
        "icon": "cpu",
        "default_mode": "dock-right",
        "default_size": { "width": 480, "height": 580 },
        "min_size": { "width": 320, "height": 240 },
        "singleton": true
      }
    ],
    "pages": [
      {
        "id": "workspace",
        "title": "My Full Page",
        "entry": "web/index.html",
        "icon": "cpu"
      }
    ],
    "commands": [
      {
        "id": "open-main",
        "title": "Open My Panel",
        "description": "Launch the dockable panel",
        "shortcut": "Alt+Shift+M",
        "panel_id": "main"
      },
      {
        "id": "open-page",
        "title": "Open My Full Page",
        "page_id": "workspace"
      }
    ],
    "menus": {
      "device_toolbar": [
        {
          "command": "open-main",
          "title": "My Tool",
          "icon": "cpu",
          "tasks": ["shell", "debug", "firmware", "monitor", "logs"]
        }
      ],
      "serial_toolbar": [
        {
          "command": "open-main",
          "title": "Open My Panel",
          "icon": "cpu"
        }
      ],
      "serial_context": [
        {
          "id": "inspect-selection",
          "title": "Send Selection to My Panel",
          "panel_id": "main",
          "event": "serial.selection",
          "require_selection": true
        }
      ]
    }
  }
}
```

## Top-Level Fields & Validation Rules

| Field | Required | Rules & Defaults |
| --- | --- | --- |
| `schema_version` | Yes | Must be `2`. |
| `id` | Yes | ASCII letters, digits, `_`, `-`, `.` only; must not start with `_`. |
| `name` | Yes | Non-empty display name. |
| `version` | Yes | Non-empty semver string (e.g. `"1.0.0"`). |
| `description` | No | Defaults to `""`. |
| `icon` | No | Built-in icons: `cpu`, `terminal`, `activity`, `wrench`, `zap`, `bug`, `code`, `gauge`, `layers`, `file`, `server`, `puzzle` (default fallback). |
| `ui` | No | `{ entry: "web/index.html", inject_sdk: true }` by default. `entry` must be a safe relative path (no leading `/`, no `..`, no backslashes). |
| `backend` | No | Omit (or `mode: "none"`) for pure-frontend plugins. See below. |
| `permissions` | No | String array of granted capabilities. Defaults to `[]`. |
| `contributes` | No | If both `panels` and `pages` are omitted, ThunderWorkbench synthesizes a default `main` `dock-right` panel and an `open-main` command automatically. |

## `backend` Configuration

| Field | Mode | Rules & Defaults |
| --- | --- | --- |
| `mode` | All | `"none"` (default), `"managed"`, or `"external"`. |
| `command` | `managed` | Required. Supports `\|\|` fallback chains, e.g. `"python3 \|\| python"` or `"./bin/server \|\| bin/server.exe"`. |
| `args` | `managed` | String array. `${PORT}` is substituted with the allocated loopback port. |
| `cwd` | `managed` | Relative to plugin root (default `"."`). Must exist on disk. |
| `env` | `managed` | Static key/value map merged before host `TW_*` env vars. |
| `url` | `external` | `http://` or `https://` URL (can also be overridden in Plugin Center). |
| `health_path` | `managed`/`external` | Must start with `/` without query/fragment. Defaults to `"/health"` for `managed`. Must return HTTP `2xx`. |
| `mcp_endpoint` | `managed`/`external` | Optional origin-relative path (e.g. `"/mcp"`). Disallowed when `mode == "none"`. |
| `startup_timeout_ms` | `managed` | Defaults to `15000` ms. |
| `restart_policy` | `managed` | `"never"`, `"on_failure"` (default), or `"always"` (capped at 3 automatic retries). |

## `permissions` Allowlist

| Permission | What It Unlocks |
| --- | --- |
| `device.read` | `tw.devices.list/getStatus/getConfig`, backend `invoke_workbench` for `get_devices`, `get_device_status`, `get_device_config`, `get_history_summary`, `get_backend`. |
| `serial.read` | `tw.serial.listPorts/getHistory/subscribe`, read-only serial Actuator ops (`get_serial_ports`, `get_serial_buffer`, `get_serial_log`, `search_serial_log`). |
| `serial.write` | `tw.serial.write`, mutating serial Actuator ops (`write_serial`, `execute_serial_command`, `serial_*`, etc.). |
| `power.control` | `tw.power.status/on/off/cycle` (`power_status`, `power_control`). |
| `adb.read` | `adb_list_files`, `adb_screenshot`. |
| `adb.control` | `tw.adb.shell` and all `adb_*` operations. |
| `storage` | `tw.storage.*` persistent KV store (`<data-dir>/plugin-data/<id>/storage.json`). |
| `terminal` | `tw.terminal.create/write/resize/close` host PTY sessions. |
| `actuator.read` | All `ReadOnly` Actuator operations via `tw.invoke()` / `invoke_workbench()`. |
| `actuator.write` | All `ReadOnly` + `Mutating` Actuator operations. |
| `actuator.dangerous` | All Actuator operations including `Dangerous` ones (subject to global host settings). |

## `contributes` Cross-Reference Rules

- `panels[].id` must be unique; `default_mode` is `"dock-right"` (default), `"dock-bottom"`, or `"floating"`.
- `pages[].id` must be unique; rendered at `/plugins/<plugin-id>` (or `/plugins/<plugin-id>/<page-id>`).
- `commands[].id` must be unique; `panel_id` must exist in `panels` and `page_id` must exist in `pages`.
- `menus.device_toolbar[]` and `menus.serial_toolbar[]` must specify either a valid `command` or a valid `panel_id`.
- `menus.serial_context[]` must specify `id`, `title`, and a valid `panel_id`; `event` defaults to `"serial.selection"`, `require_selection` defaults to `true`.

## ZIP Archive Rules (`extract_plugin_zip`)

1. `manifest.json` must be either at the archive root (`manifest.json`) or inside a **single** top-level folder (`<plugin-id>/manifest.json`).
2. **No symbolic links** are allowed anywhere inside the `.zip`.
3. No path traversal (`..`) entries.
4. Unix executable mode bits are preserved on extraction.

#!/usr/bin/env python3
"""
ThunderWorkbench v2 Managed Python Backend + MCP Plugin Demo (`protocol-toolkit-python`)
========================================================================================
Built with the zero-dependency single-file SDK `thunder_plugin.py` (Python 3 stdlib only).

This reference server demonstrates all core custom-backend capabilities in Plugin System v2:
  1. Automatic host environment integration:
     - TW_PLUGIN_PORT      Loopback port allocated by ThunderWorkbench (`app.run()` reads it)
     - TW_PLUGIN_ID        Plugin identifier
     - TW_PLUGIN_KEY       Per-instance secret used for `/mcp` auth and Actuator callbacks
     - TW_API_URL          Host API origin (default: http://127.0.0.1:1270)
     - TW_PLUGIN_DATA_DIR  Plugin-scoped persistent data directory
  2. Health probe:
     - `PluginServer` exposes `GET /health` automatically (`backend.health_path`).
  3. Custom HTTP routes:
     - `@app.get`, `@app.post`, and `PluginHttpError` for structured JSON error responses.
  4. Backend-to-host Actuator callback:
     - `app.invoke_workbench("get_devices")` authenticated with `TW_PLUGIN_KEY` and gated by `permissions`.
  5. Streamable HTTP MCP tool aggregation:
     - Multiple `@app.mcp_tool` handlers exposed at `POST /mcp` and automatically aggregated
       by ThunderWorkbench under `plugin__protocol-toolkit-python__<tool_name>`.
"""
import binascii
import os
import platform
import re
import sys
from pathlib import Path

# Prefer the local bundled `thunder_plugin.py` so standalone `.zip` installations work
# without external dependencies; fall back to `../sdk/python` inside the monorepo.
_HERE = Path(__file__).resolve().parent
_SDK_DIR = _HERE.parent / "sdk" / "python"
for candidate in (_HERE, _SDK_DIR):
    if (candidate / "thunder_plugin.py").is_file() and str(candidate) not in sys.path:
        sys.path.insert(0, str(candidate))

from thunder_plugin import PluginHttpError, PluginServer  # noqa: E402

app = PluginServer(name="protocol-toolkit-python", version="1.1.0")


# =============================================================================
# 1. Domain Logic: Hex Frame Parsing & Multi-Algorithm Checksums
# =============================================================================
def parse_hex_bytes(raw: str) -> bytes:
    cleaned = re.sub(r"0x", "", raw or "", flags=re.IGNORECASE)
    tokens = re.findall(r"[0-9a-fA-F]{2}", cleaned)
    if not tokens:
        # Raising PluginHttpError returns a JSON error response with the given HTTP status code
        raise PluginHttpError(400, "Provide at least one hex byte (e.g. 'AA 55 01 02').")
    return bytes(int(t, 16) for t in tokens)


def crc16_modbus(data: bytes) -> int:
    crc = 0xFFFF
    for b in data:
        crc ^= b
        for _ in range(8):
            if crc & 1:
                crc = (crc >> 1) ^ 0xA001
            else:
                crc >>= 1
    return crc & 0xFFFF


def crc16_ccitt(data: bytes) -> int:
    crc = 0xFFFF
    for b in data:
        crc ^= b << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return crc


def compute_all_checksums(raw_hex: str):
    payload = parse_hex_bytes(raw_hex)
    modbus = crc16_modbus(payload)
    ccitt = crc16_ccitt(payload)
    crc32_val = binascii.crc32(payload) & 0xFFFFFFFF
    xor_val = 0
    for b in payload:
        xor_val ^= b
    sum8_val = sum(payload) & 0xFF

    # Standard Modbus RTU appends CRC-16 little-endian; CCITT frames typically use big-endian
    modbus_le = payload + bytes([modbus & 0xFF, (modbus >> 8) & 0xFF])
    ccitt_be = payload + bytes([(ccitt >> 8) & 0xFF, ccitt & 0xFF])

    return {
        "byte_length": len(payload),
        "normalized_hex": " ".join(f"{b:02X}" for b in payload),
        "ascii_preview": "".join(chr(b) if 32 <= b <= 126 else "." for b in payload),
        "checksums": {
            "crc16_modbus": f"0x{modbus:04X}",
            "crc16_ccitt": f"0x{ccitt:04X}",
            "crc32": f"0x{crc32_val:08X}",
            "sum8": f"0x{sum8_val:02X}",
            "xor8": f"0x{xor_val:02X}",
        },
        "framed": {
            "modbus_rtu_hex": " ".join(f"{b:02X}" for b in modbus_le),
            "ccitt_be_hex": " ".join(f"{b:02X}" for b in ccitt_be),
            "sum8_hex": " ".join(f"{b:02X}" for b in (payload + bytes([sum8_val]))),
        },
        "backend_pid": os.getpid(),
    }


# =============================================================================
# 2. Domain Logic: Serial & Kernel Crash-Log Pattern Scanner
# =============================================================================
ERROR_PATTERNS = [
    ("Kernel Panic / Oops", re.compile(r"(Kernel panic|Unable to handle kernel|Internal error: Oops).*", re.I)),
    ("Segmentation Fault", re.compile(r"(segfault at|Segmentation fault|SIGSEGV).*", re.I)),
    ("Watchdog / Lockup", re.compile(r"(watchdog:|soft lockup|hard LOCKUP|rcu_sched self-detected stall).*", re.I)),
    ("Call Trace / PC", re.compile(r"(\bPC is at\b|\bLR is at\b|Call trace:|Backtrace:|\[\<[0-9a-f]+\>\]).*", re.I)),
    ("Storage / I/O Error", re.compile(r"(I/O error|EXT4-fs error|mmc\d+: error|nand: error).*", re.I)),
    ("Error / Fail Line", re.compile(r".*\b(ERROR|FATAL|FAILED|ERR)\b.*", re.I)),
]


def scan_log_text(text: str, max_findings: int = 50):
    lines = (text or "").splitlines()
    findings = []
    for idx, raw_line in enumerate(lines, start=1):
        clean = re.sub(r"\x1b\[[0-9;]*m", "", raw_line).strip()
        if not clean:
            continue
        for category, pattern in ERROR_PATTERNS:
            if pattern.search(clean):
                findings.append({"line": idx, "category": category, "content": clean[:240]})
                break
    return {
        "total_lines": len(lines),
        "finding_count": len(findings),
        "findings": findings[:max_findings],
    }


# =============================================================================
# 3. HTTP Endpoints (Proxied via `/api/plugins/protocol-toolkit-python/backend/*`)
# =============================================================================
@app.get("/api/info")
def api_info(_query):
    """Demonstrates a GET route returning backend runtime info and registered MCP tools."""
    mcp_tools = [
        {
            "name": name,
            "aggregated_name": f"plugin__{app.plugin_id}__{name}",
            "description": entry["descriptor"]["description"],
        }
        for name, entry in app._mcp_tools.items()
    ]
    return {
        "plugin_id": app.plugin_id,
        "version": app.version,
        "pid": os.getpid(),
        "python_version": platform.python_version(),
        "data_dir": app.data_dir,
        "api_url": app.api_url,
        "workbench_auth_ready": bool(app.plugin_key),
        "mcp_tools": mcp_tools,
    }


@app.get("/api/workbench-devices")
def api_workbench_devices(_query):
    """
    Demonstrates calling the host Actuator API from Python (`app.invoke_workbench`).
    Requires `device.read` in manifest.json `permissions`.
    When running standalone (`python3 server.py`) without TW_PLUGIN_KEY, returns a
    graceful response so local curl testing works without ThunderWorkbench running.
    """
    if not app.plugin_key:
        return {
            "connected": False,
            "note": (
                "TW_PLUGIN_KEY is not set (standalone mode). Start this plugin via "
                "ThunderWorkbench to authenticate app.invoke_workbench() calls."
            ),
            "devices": [],
        }
    try:
        result = app.invoke_workbench("get_devices", {})
        devices = result if isinstance(result, list) else (result or {}).get("devices", [])
        return {
            "connected": True,
            "device_count": len(devices),
            "devices": [
                {
                    "id": d.get("id"),
                    "name": d.get("name"),
                    "ports": [p.get("port_path") for p in d.get("ports", []) if isinstance(p, dict)],
                }
                for d in devices
                if isinstance(d, dict)
            ],
        }
    except Exception as err:  # noqa: BLE001
        raise PluginHttpError(502, f"Host Actuator call 'get_devices' failed: {err}") from err


@app.post("/api/checksum")
def api_checksum(body):
    """Demonstrates a POST JSON route computing CRC/checksum values and complete frames."""
    raw_hex = body.get("hex", "") if isinstance(body, dict) else ""
    return compute_all_checksums(str(raw_hex))


@app.post("/api/analyze-log")
def api_analyze_log(body):
    """Demonstrates a POST JSON route scanning raw logs for crashes and error patterns."""
    text = body.get("text", "") if isinstance(body, dict) else ""
    limit = body.get("limit", 50) if isinstance(body, dict) else 50
    try:
        max_findings = max(1, min(int(limit), 200))
    except (TypeError, ValueError) as err:
        raise PluginHttpError(400, "'limit' must be an integer") from err
    return scan_log_text(str(text), max_findings=max_findings)


# =============================================================================
# 4. MCP Tools (Discovered & Aggregated by ThunderWorkbench via `POST /mcp`)
# =============================================================================
@app.mcp_tool(
    "calc_frame_checksum",
    "Compute CRC-16/MODBUS, CRC-16/CCITT, CRC-32, SUM8, and XOR8 for a hex byte frame.",
    input_schema={
        "type": "object",
        "properties": {
            "hex": {
                "type": "string",
                "description": "Hex bytes string such as 'AA 55 01 03 00 00'",
            }
        },
        "required": ["hex"],
    },
)
def mcp_calc_checksum(args):
    return compute_all_checksums(str(args.get("hex", "")))


@app.mcp_tool(
    "analyze_serial_log",
    "Scan serial or kernel log text for Kernel Panic, Oops, Segfault, Watchdog, Call Trace, and I/O errors.",
    input_schema={
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "Raw serial or kernel log text to inspect",
            },
            "limit": {
                "type": "integer",
                "description": "Maximum number of findings to return (1-200, default 50)",
            },
        },
        "required": ["text"],
    },
)
def mcp_analyze_log(args):
    raw_limit = args.get("limit", 50)
    limit = max(1, min(int(raw_limit), 200)) if isinstance(raw_limit, int) else 50
    return scan_log_text(str(args.get("text", "")), max_findings=limit)


if __name__ == "__main__":
    # Uses TW_PLUGIN_PORT (or PORT) when managed by ThunderWorkbench; defaults to 48105 for standalone debugging.
    app.run(default_port=48105)

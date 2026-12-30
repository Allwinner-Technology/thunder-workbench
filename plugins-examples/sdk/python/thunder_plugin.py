#!/usr/bin/env python3
"""
ThunderWorkbench Python Custom Backend SDK v2 (`thunder_plugin.py`)
Zero-dependency standard-library framework for custom plugin backends & MCP providers.
"""
from __future__ import annotations

import argparse
import hmac
import json
import os
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Callable, Dict, Optional
from urllib.parse import parse_qs, quote, urlparse

MCP_PROTOCOL_VERSION = "2025-11-25"
_NO_PROXY_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


class PluginHttpError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class PluginResponse:
    """Return raw/binary HTTP responses (e.g. file downloads, images, zip bundles)."""

    def __init__(
        self,
        body: bytes,
        content_type: str = "application/octet-stream",
        status: int = 200,
        headers: Optional[Dict[str, str]] = None,
    ):
        self.body = body
        self.content_type = content_type
        self.status = status
        self.headers = headers or {}


class PluginServer:
    """Lightweight HTTP + MCP Server automatically wired to ThunderWorkbench v2 env vars."""

    def __init__(self, name: str, version: str = "1.0.0", max_body_bytes: int = 64 * 1024 * 1024):
        self.name = name
        self.version = version
        self.max_body_bytes = max_body_bytes
        self.plugin_id = os.environ.get("TW_PLUGIN_ID", name)
        self.plugin_key = os.environ.get("TW_PLUGIN_KEY", "")
        self.api_url = os.environ.get("TW_API_URL", "http://127.0.0.1:1270")
        self.data_dir = os.environ.get("TW_PLUGIN_DATA_DIR", ".")

        self._get_routes: Dict[str, Callable[[Dict[str, str]], Any]] = {}
        self._post_routes: Dict[str, Callable[[Any], Any]] = {}
        self._post_raw_routes: Dict[str, Callable[[bytes, Dict[str, str], Any], Any]] = {}
        self._mcp_tools: Dict[str, Dict[str, Any]] = {}

    def get(self, path: str):
        def decorator(fn: Callable[[Dict[str, str]], Any]):
            self._get_routes[path] = fn
            return fn

        return decorator

    def post(self, path: str):
        def decorator(fn: Callable[[Any], Any]):
            self._post_routes[path] = fn
            return fn

        return decorator

    def post_raw(self, path: str):
        def decorator(fn: Callable[[bytes, Dict[str, str], Any], Any]):
            self._post_raw_routes[path] = fn
            return fn

        return decorator

    def mcp_tool(
        self,
        name: str,
        description: str,
        input_schema: Optional[Dict[str, Any]] = None,
    ):
        schema = input_schema or {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        }

        def decorator(fn: Callable[[Dict[str, Any]], Any]):
            self._mcp_tools[name] = {
                "descriptor": {
                    "name": name,
                    "description": description,
                    "inputSchema": schema,
                },
                "handler": fn,
            }
            return fn

        return decorator

    def invoke_workbench(self, method: str, params: Optional[Dict[str, Any]] = None) -> Any:
        """Invoke a ThunderWorkbench Actuator operation directly from Python."""
        if not self.plugin_id or not self.plugin_key:
            raise RuntimeError("TW_PLUGIN_ID / TW_PLUGIN_KEY not set in environment")
        url = f"{self.api_url.rstrip('/')}/api/plugins/{quote(self.plugin_id, safe='')}/request"
        payload = json.dumps({"method": method, "params": params or {}}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            method="POST",
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
                "X-Thunder-Workbench-Plugin-Id": self.plugin_id,
                "X-Thunder-Workbench-Plugin-Key": self.plugin_key,
            },
        )
        with _NO_PROXY_OPENER.open(req, timeout=15) as resp:
            envelope = json.loads(resp.read().decode("utf-8", errors="replace"))
        if envelope.get("is_error"):
            err = envelope.get("error") or {}
            msg = err.get("message") if isinstance(err, dict) else str(err)
            raise RuntimeError(msg or f"Workbench operation {method} failed")
        return envelope.get("result")

    def run(self, default_port: int = 48100, host: str = "127.0.0.1"):
        parser = argparse.ArgumentParser(description=f"{self.name} plugin backend")
        env_port = int(os.environ.get("TW_PLUGIN_PORT") or os.environ.get("PORT") or default_port)
        parser.add_argument("--port", type=int, default=env_port)
        parser.add_argument("--host", type=str, default=host)
        args, _ = parser.parse_known_args()

        app = self

        class _Handler(BaseHTTPRequestHandler):
            def log_message(self, fmt: str, *log_args: Any):
                # Keep logs concise
                pass

            def do_GET(self):
                parsed = urlparse(self.path)
                if parsed.path == "/health":
                    self._send_json({"status": "ok", "name": app.name, "version": app.version})
                    return
                handler = app._get_routes.get(parsed.path)
                if not handler:
                    self._send_json({"error": f"Not found: {parsed.path}"}, status=404)
                    return
                flat_query = {k: v[0] for k, v in parse_qs(parsed.query).items() if v}
                self._execute(lambda: handler(flat_query))

            def do_POST(self):
                parsed = urlparse(self.path)
                if parsed.path == "/mcp":
                    self._handle_mcp()
                    return
                raw_handler = app._post_raw_routes.get(parsed.path)
                if raw_handler:
                    try:
                        raw_body = self._read_raw()
                    except ValueError as err:
                        self._send_json({"error": str(err)}, status=400)
                        return
                    flat_query = {k: v[0] for k, v in parse_qs(parsed.query).items() if v}
                    self._execute(lambda: raw_handler(raw_body, flat_query, self.headers))
                    return
                handler = app._post_routes.get(parsed.path)
                if not handler:
                    self._send_json({"error": f"Not found: {parsed.path}"}, status=404)
                    return
                try:
                    body = self._read_json()
                except ValueError as err:
                    self._send_json({"error": str(err)}, status=400)
                    return
                self._execute(lambda: handler(body))

            def _execute(self, fn: Callable[[], Any]):
                try:
                    result = fn()
                    if isinstance(result, PluginResponse):
                        self._send_raw(result)
                    else:
                        self._send_json(result, status=200)
                except PluginHttpError as err:
                    self._send_json({"error": err.message}, status=err.status)
                except Exception as err:  # noqa: BLE001
                    self._send_json({"error": str(err)}, status=500)

            def _read_raw(self) -> bytes:
                length = int(self.headers.get("Content-Length", "0"))
                if length == 0:
                    return b""
                if length < 0 or length > app.max_body_bytes:
                    raise ValueError(f"Request body exceeds limit ({app.max_body_bytes} bytes)")
                return self.rfile.read(length)

            def _read_json(self) -> Any:
                raw = self._read_raw()
                if not raw:
                    return {}
                return json.loads(raw.decode("utf-8"))

            def _send_raw(self, resp: PluginResponse):
                self.send_response(resp.status)
                self.send_header("Content-Type", resp.content_type)
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(resp.body)))
                for hk, hv in resp.headers.items():
                    self.send_header(hk, hv)
                self.end_headers()
                self.wfile.write(resp.body)

            def _handle_mcp(self):
                if app.plugin_key:
                    expected_auth = f"Bearer {app.plugin_key}"
                    if not (
                        hmac.compare_digest(self.headers.get("Authorization", ""), expected_auth)
                        and hmac.compare_digest(
                            self.headers.get("X-Thunder-Workbench-Plugin-Id", ""),
                            app.plugin_id,
                        )
                    ):
                        self._send_json({"error": "Unauthorized MCP caller"}, status=401)
                        return

                try:
                    req = self._read_json()
                    if not isinstance(req, dict):
                        raise ValueError("MCP payload must be a JSON object")
                except (ValueError, json.JSONDecodeError) as err:
                    self._send_json(
                        {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(err)}}
                    )
                    return

                has_id = "id" in req
                req_id = req.get("id")
                method = req.get("method")
                if req.get("jsonrpc") != "2.0" or not isinstance(method, str):
                    if has_id:
                        self._send_mcp_error(req_id, -32600, "Invalid JSON-RPC request")
                    else:
                        self._send_empty(202)
                    return

                if not has_id:
                    self._send_empty(202)
                    return

                if method == "initialize":
                    self._send_mcp_result(
                        req_id,
                        {
                            "protocolVersion": MCP_PROTOCOL_VERSION,
                            "capabilities": {"tools": {}},
                            "serverInfo": {"name": app.name, "version": app.version},
                        },
                    )
                    return
                if method == "ping":
                    self._send_mcp_result(req_id, {})
                    return
                if method == "tools/list":
                    tools = [entry["descriptor"] for entry in app._mcp_tools.values()]
                    self._send_mcp_result(req_id, {"tools": tools})
                    return
                if method == "tools/call":
                    params = req.get("params") if isinstance(req.get("params"), dict) else {}
                    tool_name = params.get("name")
                    arguments = params.get("arguments")
                    if arguments is None:
                        arguments = {}
                    entry = app._mcp_tools.get(tool_name)
                    if not entry or not isinstance(arguments, dict):
                        self._send_mcp_error(req_id, -32602, f"Unknown tool or invalid arguments: {tool_name}")
                        return
                    try:
                        output = entry["handler"](arguments)
                        text = (
                            output
                            if isinstance(output, str)
                            else json.dumps(output, ensure_ascii=False, separators=(",", ":"))
                        )
                        result_obj: Dict[str, Any] = {
                            "content": [{"type": "text", "text": text}],
                            "isError": False,
                        }
                        if isinstance(output, dict):
                            result_obj["structuredContent"] = output
                        self._send_mcp_result(req_id, result_obj)
                    except Exception as err:  # noqa: BLE001
                        self._send_mcp_result(
                            req_id,
                            {
                                "content": [{"type": "text", "text": str(err)}],
                                "isError": True,
                            },
                        )
                    return

                self._send_mcp_error(req_id, -32601, f"Method not found: {method}")

            def _send_mcp_result(self, req_id: Any, result: Any):
                self._send_json({"jsonrpc": "2.0", "id": req_id, "result": result})

            def _send_mcp_error(self, req_id: Any, code: int, message: str):
                self._send_json(
                    {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}
                )

            def _send_empty(self, status: int = 202):
                self.send_response(status)
                self.send_header("Content-Length", "0")
                self.end_headers()

            def _send_json(self, value: Any, status: int = 200):
                body = json.dumps(value, ensure_ascii=False).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        server = ThreadingHTTPServer((args.host, args.port), _Handler)
        print(f"[{self.name}] v{self.version} listening on http://{args.host}:{args.port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()

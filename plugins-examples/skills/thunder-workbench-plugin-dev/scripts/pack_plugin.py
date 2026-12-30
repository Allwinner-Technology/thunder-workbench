#!/usr/bin/env python3
"""
Zero-dependency ThunderWorkbench v2 Plugin Validator & ZIP Packager.
Validates manifest.json against Plugin System v2 rules and creates a portable .zip
with a single top-level `<plugin-id>/` folder (no symlinks, no Python cache files).

Usage:
    python3 pack_plugin.py <plugin-dir> [--out <output.zip>]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import stat
import sys
import zipfile
from pathlib import Path

IGNORED_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "env"}
IGNORED_EXTS = {".pyc", ".pyo", ".log", ".zip"}
IGNORED_FILES = {".DS_Store", "Thumbs.db"}
VALID_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]*$")


def validate_relative_entry(plugin_dir: Path, rel: str, label: str) -> None:
    cleaned = rel.strip().lstrip("./")
    path_only = re.split(r"[?#]", cleaned, maxsplit=1)[0]
    if not path_only or path_only.startswith("/") or "\\" in path_only or ".." in Path(path_only).parts:
        raise ValueError(f"{label} must be a safe relative path inside the plugin directory: {rel!r}")
    target = (plugin_dir / path_only).resolve()
    root = plugin_dir.resolve()
    if root not in target.parents and target != root:
        raise ValueError(f"{label} escapes plugin directory: {rel!r}")
    if not target.is_file():
        raise ValueError(f"{label} file not found: {rel!r}")


def validate_manifest(plugin_dir: Path) -> dict:
    manifest_path = plugin_dir / "manifest.json"
    if not manifest_path.is_file():
        raise ValueError(f"manifest.json not found in {plugin_dir}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("schema_version") != 2:
        raise ValueError(f"schema_version must be 2 (got {manifest.get('schema_version')!r})")

    plugin_id = manifest.get("id", "")
    if not isinstance(plugin_id, str) or not VALID_ID_RE.match(plugin_id):
        raise ValueError(
            f"Invalid plugin id {plugin_id!r}: use ASCII letters, digits, '_', '-', '.', not starting with '_'"
        )
    if not manifest.get("name") or not manifest.get("version"):
        raise ValueError("manifest.json requires non-empty 'name' and 'version'")

    ui = manifest.get("ui") or {}
    validate_relative_entry(plugin_dir, ui.get("entry", "web/index.html"), "ui.entry")

    contributes = manifest.get("contributes") or {}
    panel_ids = set()
    for panel in contributes.get("panels") or []:
        pid = panel.get("id", "")
        if not pid or not panel.get("title"):
            raise ValueError("Each panel contribution requires 'id' and 'title'")
        if pid in panel_ids:
            raise ValueError(f"Duplicate panel id: {pid}")
        panel_ids.add(pid)
        if panel.get("entry"):
            validate_relative_entry(plugin_dir, panel["entry"], f"panels[{pid}].entry")

    page_ids = set()
    for page in contributes.get("pages") or []:
        pid = page.get("id", "")
        if not pid or not page.get("title"):
            raise ValueError("Each page contribution requires 'id' and 'title'")
        if pid in page_ids:
            raise ValueError(f"Duplicate page id: {pid}")
        page_ids.add(pid)
        if page.get("entry"):
            validate_relative_entry(plugin_dir, page["entry"], f"pages[{pid}].entry")

    cmd_ids = set()
    for cmd in contributes.get("commands") or []:
        cid = cmd.get("id", "")
        if not cid or not cmd.get("title"):
            raise ValueError("Each command contribution requires 'id' and 'title'")
        if cid in cmd_ids:
            raise ValueError(f"Duplicate command id: {cid}")
        cmd_ids.add(cid)
        if cmd.get("panel_id") and cmd["panel_id"] not in panel_ids:
            raise ValueError(f"Command {cid!r} references unknown panel_id {cmd['panel_id']!r}")
        if cmd.get("page_id") and cmd["page_id"] not in page_ids:
            raise ValueError(f"Command {cid!r} references unknown page_id {cmd['page_id']!r}")

    menus = contributes.get("menus") or {}
    for bucket in ("device_toolbar", "serial_toolbar"):
        for item in menus.get(bucket) or []:
            if item.get("command"):
                if item["command"] not in cmd_ids:
                    raise ValueError(f"{bucket} references unknown command {item['command']!r}")
            elif item.get("panel_id"):
                if item["panel_id"] not in panel_ids:
                    raise ValueError(f"{bucket} references unknown panel_id {item['panel_id']!r}")
            else:
                raise ValueError(f"{bucket} entry must specify 'command' or 'panel_id'")

    for item in menus.get("serial_context") or []:
        if not item.get("id") or not item.get("title"):
            raise ValueError("serial_context entry requires 'id' and 'title'")
        if item.get("panel_id") not in panel_ids:
            raise ValueError(f"serial_context {item['id']!r} references unknown panel_id {item.get('panel_id')!r}")

    backend = manifest.get("backend")
    if isinstance(backend, dict):
        mode = backend.get("mode", "none")
        if mode == "managed":
            if not str(backend.get("command") or "").strip():
                raise ValueError("managed backend requires non-empty backend.command")
            server_py = plugin_dir / "server.py"
            if server_py.is_file() and "thunder_plugin" in server_py.read_text(encoding="utf-8", errors="replace"):
                if not (plugin_dir / "thunder_plugin.py").is_file():
                    print(
                        "[warn] server.py imports thunder_plugin, but thunder_plugin.py is missing from this folder.",
                        file=sys.stderr,
                    )
        if backend.get("mcp_endpoint") and mode == "none":
            raise ValueError("backend.mcp_endpoint requires backend.mode to be 'managed' or 'external'")

    return manifest


def pack_plugin(plugin_dir: Path, out_path: Path) -> tuple[dict, int]:
    manifest = validate_manifest(plugin_dir)
    plugin_id = manifest["id"]
    out_path.parent.mkdir(parents=True, exist_ok=True)

    count = 0
    skipped_symlinks: list[str] = []
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for root, dirs, files in os.walk(plugin_dir, followlinks=False):
            dirs[:] = sorted(d for d in dirs if d not in IGNORED_DIRS)
            for name in sorted(files):
                full_path = Path(root) / name
                rel_path = full_path.relative_to(plugin_dir)
                if full_path.is_symlink():
                    skipped_symlinks.append(rel_path.as_posix())
                    continue
                if name in IGNORED_FILES or full_path.suffix.lower() in IGNORED_EXTS:
                    continue
                info = zipfile.ZipInfo(f"{plugin_id}/{rel_path.as_posix()}")
                st = full_path.stat()
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = (stat.S_IFREG | stat.S_IMODE(st.st_mode)) << 16
                zf.writestr(info, full_path.read_bytes())
                count += 1

    if skipped_symlinks:
        print(f"[warn] Skipped symlinks (disallowed by installer): {', '.join(skipped_symlinks)}", file=sys.stderr)
    return manifest, count


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate and package a ThunderWorkbench v2 plugin as a .zip archive.")
    parser.add_argument("plugin_dir", help="Path to the plugin directory containing manifest.json")
    parser.add_argument("-o", "--out", dest="out_path", help="Output .zip path (defaults to ./<id>-v<version>.zip)")
    args = parser.parse_args()

    plugin_dir = Path(args.plugin_dir).resolve()
    if not plugin_dir.is_dir():
        print(f"Error: plugin directory does not exist: {plugin_dir}", file=sys.stderr)
        return 1

    try:
        manifest = validate_manifest(plugin_dir)
        out_path = (
            Path(args.out_path).resolve()
            if args.out_path
            else Path.cwd() / f"{manifest['id']}-v{manifest['version']}.zip"
        )
        manifest, file_count = pack_plugin(plugin_dir, out_path)
    except Exception as err:  # noqa: BLE001
        print(f"Error: {err}", file=sys.stderr)
        return 1

    size = out_path.stat().st_size
    print(f"Packed '{manifest['id']}' v{manifest['version']} ({file_count} files, {size} bytes):")
    print(f"  {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

<div align="center">

<img src="assets/logo.png" alt="ThunderWorkbench" width="128" />

# ThunderWorkbench

**An all-in-one workbench for embedded device debugging.** Multi-port serial, ADB, firmware flashing, power control, GDB debugging, unattended monitoring, and an MCP tool bridge for AI agents — in one desktop application.

![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)
![Linux](https://img.shields.io/badge/Linux-Ubuntu%20%7C%20Debian-FCC624?logo=linux&logoColor=black)
![MCP](https://img.shields.io/badge/MCP-ready-6A5ACD)
[![Release](https://img.shields.io/github/v/release/Allwinner-Technology/thunder-workbench?label=release&color=2ea043)](https://github.com/Allwinner-Technology/thunder-workbench/releases)
[![Downloads](https://img.shields.io/github/downloads/Allwinner-Technology/thunder-workbench/total?label=downloads&color=orange)](https://github.com/Allwinner-Technology/thunder-workbench/releases)

Live Demo: <https://Allwinner-Technology.github.io/thunder-workbench/en/>

English | [简体中文](README_CN.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/thunder-workbench-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="assets/thunder-workbench-light.png">
  <img alt="ThunderWorkbench main window: multi-port serial panes, device list, and the Nexus assistant" src="assets/thunder-workbench-light.png">
</picture>

## What it is

Debugging an embedded board usually means juggling a serial terminal, an ADB command line, a flashing tool, a relay switch, GDB, and a stack of windows. ThunderWorkbench brings all of it into one workspace, then exposes the same hardware operations to AI agents over MCP.

- **One workspace for the whole loop**: watch serial logs, transfer files over ADB, flash firmware, power-cycle the board, and analyze a crash without switching tools.
- **Humans and agents share the same hardware**: the built-in Nexus assistant works out of the box; external agents such as Claude Code, Codex, and OpenCode connect over MCP and drive the same board.
- **Cross-platform**: Windows desktop, Linux desktop, and a headless Linux service.
- **Built for long unattended runs**: serial-triggered actions, remote power cycling, and overnight regression testing.

## Download

Get the latest build from **[Releases](https://github.com/Allwinner-Technology/thunder-workbench/releases)**. Each release contains the following files (`<version>` is the release version):

| Platform | Use case | Installer |
|---|---|---|
| Windows 10 / 11 x64 | Desktop app (recommended) | `ThunderDesktop-<version>-x64.exe` |
| Ubuntu / Debian x86_64 | Desktop app, deb (recommended) | `thunder-workbench_<version>_amd64.deb` |
| Linux x86_64 | Desktop app, AppImage | `ThunderWorkbench-<version>-linux-x86_64.AppImage` |
| Linux x86_64 | Desktop app, portable (no FUSE) | `ThunderWorkbench-<version>-linux-x86_64.tar.gz` |
| Ubuntu / Debian server | Headless background service | `thunder-workbench-server_<version>_amd64.deb` |
| All | Single-file bundle | `ThunderWorkbench-<version>-release.zip` |

Every package is self-contained: serial, ADB, and the firmware flashing runtime (openixcli) are bundled, so no extra Python or command-line tooling is required.

## Highlights

- **Multi-port serial and logs**: single, dual, pyramid, and 2×2 layouts show a board's Linux and RTOS consoles side by side. Errors, warnings, and normal output are color-coded; keyword highlighting, search across archived logs, timestamped exports, and multi-file download are built in.
- **Firmware flashing and power control**: parse the image partition table, flash the whole image or a single partition, and reboot automatically. With a ThunderLinker relay you can cut and restore power remotely, with no walk over to unplug a dead board. Bus voltage, current, and instantaneous power are sampled continuously and can be reviewed over time.
- **ADB and visual verification**: file transfer, directory management, and persistent shells. Capture the board's screen or a host camera frame so an agent can "see" whether the UI came up. Connections recover automatically after a reboot or USB re-plug.
- **GDB crash analysis**: after an abnormal exit, the core dump is pulled automatically and the call stack, registers, and source lines are resolved. Live breakpoints, stepping, variable evaluation, and memory read/write are supported.
- **Nexus assistant and MCP tool bridge**: the built-in Nexus reads serial output, drives flashing, and power-cycles the board, and can push results to WeChat / DingTalk groups. External agents use the same tool set over MCP. Sensitive host-level operations are disabled by default, and every tool call is audited.
- **Unattended monitoring and automation**: rules on error keywords, output timeouts, consecutive events, or event frequency can archive logs, send serial commands, power-cycle the board, re-flash firmware, or start a Nexus investigation, and notify a group chat. Teams can plug in custom extension tools.

## Quick start

### Windows desktop

1. Download and run `ThunderDesktop-<version>-x64.exe` and follow the installer.
2. The app stays in the system tray and serves the UI at `http://127.0.0.1:1270`.
3. Add a board under **Devices**, pick its serial port or ADB device, and start debugging.

Only one instance can run at a time — the backend owns exclusive hardware resources. Launching again brings the existing window forward.

### Linux desktop

```bash
# Debian / Ubuntu (recommended; installs udev rules automatically)
sudo apt install ./thunder-workbench_<version>_amd64.deb

# AppImage
chmod +x ThunderWorkbench-<version>-linux-x86_64.AppImage
./ThunderWorkbench-<version>-linux-x86_64.AppImage
```

Ubuntu 24.04 and later ship without FUSE 2, so a plain AppImage launch may fail; use `--appimage-extract-and-run` or switch to the deb / `tar.gz` package.

The desktop app listens on `127.0.0.1` only. To reach it from another machine on the LAN, enable LAN access in settings.

### Linux server (headless)

```bash
sudo apt install ./thunder-workbench-server_<version>_amd64.deb
```

The package creates a `thunder` system user and enables the `thunder-workbench` service. Open `http://<server-ip>:1270` in a browser.

```bash
sudo systemctl status thunder-workbench
sudo systemctl restart thunder-workbench
```

> The headless service listens on `0.0.0.0` (HTTP 1270, HTTPS 6270) by default. Use it only on trusted networks, or restrict access with a firewall or gateway token.

### Connect an AI agent (MCP)

1. Start ThunderWorkbench (desktop or server).
2. Open **Settings → MCP** and click **Get install command** at the bottom of the page.
3. Choose the agent (Claude / Codex / OpenCode), the connection target (local / LAN / SSH tunnel), and what to install, then copy the generated command into the agent's workspace.

The agent can now call serial, ADB, flashing, power, and GDB tools. Risky host-level operations (such as arbitrary shell commands) stay off until enabled in settings, and every call is recorded in the audit log.

## Supported platforms

| Component | Requirement |
|---|---|
| Windows desktop | Windows 10 / 11, x64 |
| Linux desktop | Ubuntu 22.04–26.04, Debian 12 / 13, x86_64 |
| Linux server | Same as above; no GUI required |
| Browser access | Any current Chrome / Edge / Firefox |

## Companion open-source hardware: ThunderLinker

ThunderLinker is an open-hardware hub for embedded debugging. A single USB-C cable connects it to the host and carries three independent UARTs, a controlled 12 V output with dual relays, INA226 power monitoring, USB expansion, and switched downstream USB. ThunderWorkbench and AI agents schedule all of it. The hardware design is released under CERN-OHL-P:

- Repository: <https://github.com/Allwinner-Technology/thunder-linker>

## Data directory and ports

| Distribution | Data directory | UI address |
|---|---|---|
| Windows desktop | `%APPDATA%\thunder-desktop\data` | `http://127.0.0.1:1270` |
| Linux desktop | `~/.config/thunder-desktop/data` | `http://127.0.0.1:1270` |
| Linux server | `/var/lib/thunder-workbench` | `http://<server-ip>:1270` |

The data directory holds device configuration, serial logs, event rules, firmware images, debug configurations, and session history. Uninstalling does not remove it; delete the directory manually if you want a clean slate.

## FAQ

**Port 1270 is already in use.**
The desktop app opens a recovery dialog that names the occupied port and suggests a free one; enter it and the backend restarts with the new port, which is remembered for next time. On the server, change `--listen` in the systemd unit.

**Desktop vs. server?**
The desktop app has a GUI and suits an individual workstation. The server package runs headless for server rooms and lab IPCs, accessed from a browser on the LAN.

**Can I debug several boards at once?**
Yes. Each device has its own serial sessions, power channel, and workspace, and they do not interfere.

**Which chips can be flashed?**
The bundled openixcli flashing tool covers its supported Allwinner images and partition formats. Other targets can be wired in through firmware scripts in settings.

## Feedback

- Bug reports and feature requests: [Issues](https://github.com/Allwinner-Technology/thunder-workbench/issues) in this repository
- Developer platform: <https://developers.allwinnertech.com>

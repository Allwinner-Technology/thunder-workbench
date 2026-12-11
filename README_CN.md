<div align="center">

<img src="assets/logo.png" alt="ThunderWorkbench" width="128" />

# ThunderWorkbench

**面向嵌入式设备调试的一体化工作台**：多路串口、ADB、固件烧录、电源控制、GDB 调试、异常值守与 AI Agent（MCP 工具桥）协同，全部放进同一个工具里。

![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)
![Linux](https://img.shields.io/badge/Linux-Ubuntu%20%7C%20Debian-FCC624?logo=linux&logoColor=black)
![MCP](https://img.shields.io/badge/MCP-ready-6A5ACD)
[![Release](https://img.shields.io/github/v/release/Allwinner-Technology/thunder-workbench?label=release&color=2ea043)](https://github.com/Allwinner-Technology/thunder-workbench/releases)
[![Downloads](https://img.shields.io/github/downloads/Allwinner-Technology/thunder-workbench/total?label=downloads&color=orange)](https://github.com/Allwinner-Technology/thunder-workbench/releases)

在线演示：<https://Allwinner-Technology.github.io/thunder-workbench/>

[English](README.md) | 简体中文

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/thunder-workbench-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="assets/thunder-workbench-light.png">
  <img alt="ThunderWorkbench 主界面：多路串口分屏、设备列表与 Nexus 助手" src="assets/thunder-workbench-light.png">
</picture>

## 项目简介

开发一块嵌入式板子，调试往往要在串口工具、ADB 命令行、烧录工具、电源开关、GDB 和一堆窗口之间来回切换。ThunderWorkbench 把这些环节收进一个工作台，并提供一层 MCP 工具接口，让 AI Agent 也能直接操作物理开发板。

- **一个工作台覆盖全流程**：从串口看日志、ADB 传文件、烧录固件、断电复位，到崩溃现场分析，不必切换工具。
- **人和 Agent 共用同一套硬件**：内置 Nexus 助手开箱即用；Claude Code、Codex、OpenCode 等外部 Agent 通过 MCP 接入后，调用的是同一块开发板。
- **跨平台**：Windows 桌面版、Linux 桌面版与无界面后台服务。
- **专为长期值守设计**：串口异常自动触发动作、远程上下电、无人值守夜间测试。

## 下载

前往 **[Releases](https://github.com/Allwinner-Technology/thunder-workbench/releases)** 获取最新版本。每次发布包含以下文件（`<version>` 为版本号）：

| 平台 | 用途 | 安装包 |
|---|---|---|
| Windows 10 / 11 x64 | 桌面版（推荐） | `ThunderDesktop-<version>-x64.exe` |
| Ubuntu / Debian x86_64 | 桌面版 deb（推荐） | `thunder-workbench_<version>_amd64.deb` |
| Linux x86_64 | 桌面版 AppImage | `ThunderWorkbench-<version>-linux-x86_64.AppImage` |
| Linux x86_64 | 桌面版便携包（免 FUSE） | `ThunderWorkbench-<version>-linux-x86_64.tar.gz` |
| Ubuntu / Debian 服务器 | 无界面后台服务 | `thunder-workbench-server_<version>_amd64.deb` |
| 全部 | 单文件合集 | `ThunderWorkbench-<version>-release.zip` |

各平台安装包都是自包含的，内置串口、ADB 与固件烧录（openixcli）运行环境，无需额外安装 Python 或命令行工具。

## 核心能力

- **多路串口与日志**：单栏、双栏、品字形、2×2 分屏，同一块板的 Linux、RTOS 等多路串口可以同屏查看；错误、警告与正常输出按颜色区分，支持关键词高亮、跨历史日志检索、日志导出与时间戳。
- **固件烧录与电源控制**：解析镜像分区表，支持全量烧录或指定分区更新，烧录后自动重启。配合 ThunderLinker 继电器可远程断电、延时上电，死锁时无需现场拔线。板端总线电压、电流与瞬时功耗持续采样并可回溯。
- **ADB 与可视化验证**：文件收发、目录管理、持久化 Shell；抓取板端屏幕或主机摄像头画面，让 Agent 能「看到」界面状态；设备重启或 USB 重新插拔后自动恢复连接。
- **GDB 崩溃分析**：程序异常退出后自动拉取 core dump，解析调用栈、寄存器与源码行号；支持在线断点、单步、变量求值与内存读写。
- **Nexus 助手与 MCP 工具桥**：内置 Nexus 可直接读写串口、驱动烧录与掉电复位，并在微信/钉钉群同步任务结论；外部 AI Agent 通过 MCP 调用同一套工具。宿主机级敏感操作默认关闭，所有工具调用留痕可查。
- **异常值守与自动化**：按关键词、超时无输出、连续事件、频次统计等规则触发动作：归档日志、下发串口命令、断电复位、重烧固件、启动 Nexus 排查并推送群通知。可接入团队自定义扩展工具。

## 快速开始

### Windows 桌面版

1. 下载并运行 `ThunderDesktop-<version>-x64.exe`，按向导完成安装。
2. 启动后程序常驻系统托盘，本地服务监听 `http://127.0.0.1:1270`，窗口内即为完整界面。
3. 在「设备」中添加开发板，选择串口或 ADB 设备即可开始调试。

同一台机器只允许运行一个实例（后端独占串口、电源等硬件资源）。再次启动只会唤起已运行的窗口。

### Linux 桌面版

```bash
# Debian / Ubuntu（推荐，会自动安装 udev 规则）
sudo apt install ./thunder-workbench_<version>_amd64.deb

# AppImage
chmod +x ThunderWorkbench-<version>-linux-x86_64.AppImage
./ThunderWorkbench-<version>-linux-x86_64.AppImage
```

Ubuntu 24.04 及更新版本默认不带 FUSE 2，直接运行 AppImage 可能报错，可用 `--appimage-extract-and-run` 参数或改用 deb / `tar.gz` 版本。

桌面版默认只监听 `127.0.0.1`；如需同网段其他机器访问，可在设置中开启局域网访问。

### Linux 服务器（无界面服务）

```bash
sudo apt install ./thunder-workbench-server_<version>_amd64.deb
```

安装后会自动创建 `thunder` 系统用户并启用 `thunder-workbench` 服务，浏览器访问 `http://<服务器IP>:1270` 即可使用。

```bash
sudo systemctl status thunder-workbench
sudo systemctl restart thunder-workbench
```

> 服务端默认监听 `0.0.0.0`（HTTP 1270、HTTPS 6270）。请只在可信网络中使用，或通过防火墙 / 网关令牌限制访问。

### 接入 AI Agent（MCP）

1. 启动 ThunderWorkbench（桌面版或服务端均可）。
2. 打开 **设置 → MCP**，在页面末尾点击「获取安装命令」。
3. 选择 AI Agent（Claude / Codex / OpenCode）、连接方式（本机 / 局域网 / SSH 隧道）与安装内容，复制生成的命令到对应工作区执行。

完成后，Agent 即可调用串口收发、ADB 文件操作、固件烧录、电源控制、GDB 调试等工具。高风险宿主机操作（如执行任意 shell 命令）默认关闭，需要在设置中显式开启，且每次调用都有审计记录。

## 支持平台

| 项目 | 要求 |
|---|---|
| Windows 桌面版 | Windows 10 / 11，x64 |
| Linux 桌面版 | Ubuntu 22.04–26.04、Debian 12 / 13，x86_64 |
| Linux 服务端 | 同上，无图形界面即可 |
| 浏览器访问 | Chrome / Edge / Firefox 等现代浏览器 |

## 配套开源硬件：ThunderLinker

ThunderLinker 是一块为嵌入式调试设计的开源硬件中枢，通过一根 Type-C 线接入主机，把 3 路独立 UART、受控 12V 输出与双继电器、INA226 功耗采样、USB 拓展和下挂 USB 供电集成在一起，由 ThunderWorkbench 与 AI Agent 统一调度。硬件设计遵循 CERN-OHL-P 开源硬件协议：

- 仓库：<https://github.com/Allwinner-Technology/thunder-linker>

## 数据目录与端口

| 运行方式 | 数据目录 | 界面地址 |
|---|---|---|
| Windows 桌面版 | `%APPDATA%\thunder-desktop\data` | `http://127.0.0.1:1270` |
| Linux 桌面版 | `~/.config/thunder-desktop/data` | `http://127.0.0.1:1270` |
| Linux 服务端 | `/var/lib/thunder-workbench` | `http://<服务器IP>:1270` |

数据目录中包含设备配置、串口日志、事件规则、固件镜像、调试配置与会话记录；卸载应用不会自动删除这些数据，如需彻底清理请手动删除。

## 常见问题

**端口 1270 被占用怎么办？**
桌面版会弹出恢复对话框，说明被占端口并推荐一个空闲端口，输入后一键重启后端，新端口会被记住。服务端可通过修改 systemd 单元中的 `--listen` 参数更换端口。

**桌面版和服务器版有什么区别？**
桌面版带图形界面，适合个人工位；服务器版是无界面后台服务，适合机房、工控机长期值守，局域网内用浏览器访问。

**可以同时接入多块开发板吗？**
可以。每块设备独立管理串口会话、电源通道与工作区，互不冲突。

**支持哪些烧录平台？**
内置全志 openixcli 烧录工具，支持其对应的镜像与分区格式；其他平台可通过「固件脚本」在设置中接入。

## 反馈

- 问题反馈与功能建议：本仓库的 [Issues](https://github.com/Allwinner-Technology/thunder-workbench/issues)
- 开发者平台：<https://developers.allwinnertech.com>

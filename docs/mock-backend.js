/* ==========================================================================
   ThunderWorkbench Real Frontend Demo Shim (mock-backend.js)
   Runs synchronously BEFORE the real compiled React 19 ThunderWorkbench bundle.
   Intercepts ONLY /api/* HTTP, EventSource, and WebSocket calls so the 100%
   real ThunderWorkbench UI (xterm.js, Allotment, serialKeywordHighlight.ts,
   Sidebar, BottomBar, Logs, Firmware, Debug, Events, Monitor, ADB, Nexus,
   System/MCP Audit, Settings) runs live without a Rust backend process.
   ========================================================================== */
(function () {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const initTheme = params.get("theme") === "light" ? "light" : "dark";
  const initHl = ["off", "keyword", "line"].includes(params.get("hl")) ? params.get("hl") : "keyword";
  const initLang = params.get("lang") === "en" ? "en" : "zh-CN";
  const isEn = initLang === "en";
  const initRoute = params.get("route") || "/device/v8xx-evb-01/shell";

  /* 0. Online Demo Performance & Safety Guard (reduce polling load, block broken popups/pruned chunks) */
  const rawSetInterval = window.setInterval.bind(window);
  window.setInterval = function (fn, delay) {
    const ms = Number(delay) || 0;
    const args = Array.prototype.slice.call(arguments, 2);
    // Relax 2s-5s background polling loops (hardware / device status) to cut frontend CPU churn
    if (ms >= 2000 && ms <= 5000) {
      return rawSetInterval(function () {
        if (document.hidden) return;
        if (typeof fn === "function") fn.apply(window, args);
      }, 20000);
    }
    if (ms >= 1000 && ms < 2000) {
      return rawSetInterval(function () {
        if (document.hidden) return;
        if (typeof fn === "function") fn.apply(window, args);
      }, ms);
    }
    return rawSetInterval.apply(window, arguments);
  };

  // Prevent any embedded /docs/* or external popup tabs from opening
  window.open = function () {
    return null;
  };

  const ALLOWED_DEMO_ROUTE_RE =
    /^(?:\/nexus|\/device\/[^/]+(?:\/(shell|logs|firmware|debug|events|monitor|adb|adb-shell))?)$/;

  function isAllowedDemoPath(urlOrPath) {
    try {
      const u = new URL(String(urlOrPath), window.location.origin);
      return ALLOWED_DEMO_ROUTE_RE.test(u.pathname);
    } catch (_) {
      return false;
    }
  }

  let demoToastTimer = null;
  function showDemoNotice(msg) {
    try {
      let el = document.getElementById("tw-demo-notice-pill");
      if (!el) {
        el = document.createElement("div");
        el.id = "tw-demo-notice-pill";
        el.setAttribute("role", "status");
        document.body.appendChild(el);
      }
      el.textContent =
        msg ||
        (isEn
          ? "Online demo · Core inspection views only"
          : "在线演示模式 · 仅开放核心调试视图");
      el.classList.add("show");
      if (demoToastTimer) clearTimeout(demoToastTimer);
      demoToastTimer = setTimeout(function () {
        el.classList.remove("show");
      }, 2000);
    } catch (_) {}
  }

  // Inject Demo-Mode Lockdown CSS before React mounts (hides Help, Wizard/Settings, System, Dashboard,
  // Nexus, Add/Edit/Delete device, Workspace Monaco links, and port disconnect buttons)
  try {
    const style = document.createElement("style");
    style.id = "tw-demo-lockdown-style";
    style.textContent = [
      'button[aria-label="Help (F1)"],',
      'button[aria-label="帮助 (F1)"],',
      'aside button[aria-label="Documentation"],',
      'aside button[aria-label="使用文档"],',
      'aside button[title="Documentation"],',
      'aside button[title="使用文档"],',
      'aside [data-onboarding="add-device"],',
      'aside a[href^="/device/"] button[title="Edit"],',
      'aside a[href^="/device/"] button[title="编辑"],',
      'aside a[href^="/device/"] button[title="Delete"],',
      'aside a[href^="/device/"] button[title="删除"],',
      'aside a[href$="/workspace"],',
      'aside a[href="/dashboard"],',
      'aside a[href="/system"],',
      'aside a[href="/settings"],',
      'aside > div:has(> a[href="/settings"]),',
      'button[title="Disconnect port"],',
      'button[title="断开串口"] {',
      "  display: none !important;",
      "}",
      ".tw-demo-sidebar-foot {",
      "  margin-top: auto;",
      "  padding: 10px 12px;",
      "  border-top: 1px solid var(--border, rgba(148, 163, 184, 0.16));",
      "  font-size: 11px;",
      "  line-height: 1.4;",
      "  color: var(--text-muted, #94a3b8);",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 6px;",
      "  white-space: nowrap;",
      "  overflow: hidden;",
      "  text-overflow: ellipsis;",
      "}",
      ".tw-demo-sidebar-dot {",
      "  width: 6px;",
      "  height: 6px;",
      "  border-radius: 999px;",
      "  background: #22c55e;",
      "  flex-shrink: 0;",
      "}",
      'aside[class*="md:w-14"] .tw-demo-sidebar-foot {',
      "  justify-content: center;",
      "  padding: 10px 4px;",
      "}",
      'aside[class*="md:w-14"] .tw-demo-sidebar-text {',
      "  display: none;",
      "}",
      "#tw-demo-notice-pill {",
      "  position: fixed;",
      "  left: 50%;",
      "  bottom: 18px;",
      "  transform: translate(-50%, 8px);",
      "  z-index: 9999;",
      "  padding: 7px 14px;",
      "  border-radius: 999px;",
      "  font-size: 12px;",
      "  font-weight: 500;",
      "  color: #f8fafc;",
      "  background: rgba(15, 23, 42, 0.92);",
      "  border: 1px solid rgba(148, 163, 184, 0.28);",
      "  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);",
      "  opacity: 0;",
      "  pointer-events: none;",
      "  transition: opacity 160ms ease, transform 160ms ease;",
      "}",
      "#tw-demo-notice-pill.show {",
      "  opacity: 1;",
      "  transform: translate(-50%, 0);",
      "}"
    ].join("\n");
    (document.head || document.documentElement).appendChild(style);
  } catch (_) {}

  // Capture-phase guards: block F1 help, Monaco context menus, log double-click editor,
  // file downloads, and destructive / unsupported write buttons in online demo
  window.addEventListener(
    "keydown",
    function (e) {
      if (e.key === "F1") {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  document.addEventListener(
    "contextmenu",
    function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true
  );

  document.addEventListener(
    "dblclick",
    function (e) {
      if (window.location.pathname.endsWith("/logs")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        showDemoNotice(
          isEn
            ? "Log viewer & export are available in the desktop app"
            : "在线演示仅展示日志列表，正文查看与导出请在桌面版使用"
        );
      }
    },
    true
  );

  const BLOCKED_ACTION_LABELS = new Set([
    "Delete All",
    "删除全部",
    "Delete",
    "删除",
    "Download",
    "下载",
    "New Rule",
    "新建规则",
    "Create Rule",
    "创建规则",
    "Upload",
    "上传",
    "New Folder",
    "新建文件夹",
    "Settings",
    "设置",
    "Configure",
    "配置",
    "Edit",
    "编辑"
  ]);

  document.addEventListener(
    "click",
    function (e) {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;

      const anchor = target.closest("a");
      if (anchor) {
        const href = anchor.getAttribute("href") || "";
        if (
          anchor.hasAttribute("download") ||
          href.startsWith("/api/") ||
          href.startsWith("/docs") ||
          (href.startsWith("/") && !isAllowedDemoPath(href))
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
          showDemoNotice();
          return;
        }
      }

      const btn = target.closest("button");
      if (!btn) return;
      const aria = (btn.getAttribute("aria-label") || "").trim();
      const title = (btn.getAttribute("title") || "").trim();
      const text = (btn.textContent || "").trim();
      const path = window.location.pathname;

      if (
        aria === "Help (F1)" ||
        aria === "帮助 (F1)" ||
        aria === "Documentation" ||
        aria === "使用文档" ||
        btn.hasAttribute("data-onboarding")
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }

      if (
        path.endsWith("/logs") ||
        path.endsWith("/events") ||
        path.endsWith("/debug") ||
        path.endsWith("/adb")
      ) {
        if (
          BLOCKED_ACTION_LABELS.has(text) ||
          BLOCKED_ACTION_LABELS.has(title) ||
          /^Delete\s*\(\d+\)$/.test(text) ||
          /^删除\s*\(\d+\)$/.test(text)
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
          showDemoNotice(
            isEn
              ? "Read-only in online demo — full editing available in desktop app"
              : "在线演示模式仅开放浏览，修改与导出请下载桌面版"
          );
        }
      }
    },
    true
  );

  // Append an understated "Online Demo" status badge once the Sidebar mounts, then stop observing
  function attachSidebarDemoBadge() {
    const aside = document.querySelector('aside[data-onboarding="sidebar"]');
    if (!aside) return false;
    if (aside.querySelector(".tw-demo-sidebar-foot")) return true;
    const foot = document.createElement("div");
    foot.className = "tw-demo-sidebar-foot";
    foot.title = isEn
      ? "Online Demo · Core views interactive"
      : "在线演示 · 仅开放核心调试视图";
    foot.innerHTML =
      '<span class="tw-demo-sidebar-dot" aria-hidden="true"></span>' +
      '<span class="tw-demo-sidebar-text">' +
      (isEn ? "Online Demo · Core Views" : "在线演示 · 核心视图") +
      "</span>";
    aside.appendChild(foot);
    return true;
  }

  if (typeof MutationObserver !== "undefined") {
    const obs = new MutationObserver(function () {
      if (attachSidebarDemoBadge()) obs.disconnect();
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () {
      attachSidebarDemoBadge();
      obs.disconnect();
    }, 6000);
  }

  /* 1. Seed authentic localStorage defaults so the real UI boots in the requested language,
        dark/light theme, keyword highlight enabled, and connects cleanly. */
  try {
    if (!params.get("r")) {
      localStorage.removeItem("port-visibility");
    }
    localStorage.setItem("theme", initTheme);
    if (!localStorage.getItem("accent")) localStorage.setItem("accent", "blue");
    localStorage.setItem("language", initLang);
    localStorage.setItem(
      "connection-storage",
      JSON.stringify({ state: { baseUrl: window.location.origin }, version: 2 })
    );
    localStorage.setItem(
      "theme-settings",
      JSON.stringify({
        state: {
          terminalFontFamily: "'Cascadia Code', 'Fira Code', 'Consolas', monospace",
          terminalFontSize: 11,
          terminalColorSchemeId: initTheme === "light" ? "thunder-light" : "thunder-dark",
          terminalKeywordHighlight: initHl,
          serialBackspaceMode: "ctrl-h"
        },
        version: 1
      })
    );
  } catch (_) {}

  // Immediately route BrowserRouter to the real Serial page (no redirect flash)
  try {
    if (window.location.pathname === "/thunder-workbench/workbench.html" || window.location.pathname === "/thunder-workbench/") {
      window.history.replaceState(null, "", initRoute);
    }
  } catch (_) {}

  /* 2. UTF-8 <-> Base64 helpers matching frontend/src/utils/base64.ts */
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function encodeBase64Utf8(str) {
    const bytes = enc.encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  /* 3. Stateful Mock Hardware & Device Store */
  const bootEpochSec = Math.floor(Date.now() / 1000) - 138;
  const nowMs = () => Date.now();

  const mockState = {
    uiSettings: {
      theme: initTheme,
      accent: localStorage.getItem("accent") || "blue",
      onboarding_completed: true,
      setup_wizard: {
        scenario: "remote_build_local_device",
        current_step: null,
        completed_steps: ["device", "mcp"],
        skipped_steps: [],
        device_id: "v8xx-evb-01",
        selected_channels: [],
        dismissed: true,
        completed: true
      }
    },

    settings: {
      client: "web",
      log_rotation_hours: 24,
      show_timestamp: false,
      show_tw_event: true,
      confirm_disconnect_serial_port: false,
      serial_terminal_shortcuts: {},
      language: initLang,
      backend_listen: "0.0.0.0:1270",
      backend_https_listen: null,
      backend_url: "http://127.0.0.1:1270",
      backend_https_url: null,
      backend_lan_urls: [
        { interface: "eth0", address: "192.168.10.42", url: "http://192.168.10.42:1270" }
      ],
      backend_ssh_tunnel_url: "http://127.0.0.1:1271",
      backend_ssh_tunnel_urls: [
        { id: "tun-build", name: "build-server", url: "http://127.0.0.1:1271", mcp_url: "http://127.0.0.1:1271/mcp" }
      ],
      backend_mcp_listen: "127.0.0.1:1271",
      backend_mcp_url: "http://127.0.0.1:1271/mcp",
      tls_certificate_source: "disabled",
      tls_ca_available: false,
      tls_ca_sha256: null,
      default_agent: null,
      ssh_tunnels: [
        {
          id: "tun-build",
          name: "build-server",
          enabled: true,
          ssh_host: "build-server.internal",
          ssh_port: 22,
          username: "dev",
          auth_method: "private_key",
          password: null,
          private_key: null,
          private_key_path: "~/.ssh/id_ed25519",
          private_key_passphrase: null,
          remote_host: "127.0.0.1",
          remote_port: 1271
        }
      ],
      network_proxy: { enabled: false, url: "", username: "", password: "", no_proxy: "localhost,127.0.0.1" },
      notifications: {
        email: { enabled: false, smtp_host: "", smtp_port: 587, tls_mode: "start_tls", username: "", password: "", from: "", to: "" }
      },
      channels: [
        { id: "ch-dingtalk", kind: "ding_talk", name: "嵌入式值班群 (钉钉)", enabled: true, uses: ["nexus", "notification"], config: {} },
        { id: "ch-wechat", kind: "wechat", name: "个人微信频道", enabled: false, uses: ["nexus"], config: {} }
      ],
      mcp_host_operations: { enabled: false },
      mcp_auth: { enabled: false, tokens: [] },
      mcp: { max_tool_timeout_secs: 300, session_idle_timeout_secs: 1800, diagnostics: true },
      nexus: {
        enabled: true,
        protocol: "anthropic_messages",
        model: "default-reasoning-model",
        api_url: "https://llm.example.internal",
        api_key: null,
        has_api_key: true,
        temperature: 0.2,
        turn_timeout_secs: 180,
        system_prompt: "You are Nexus, the ThunderWorkbench hardware debugging assistant.",
        capabilities: {
          memory: true,
          skills: true,
          task_planning: true,
          local_development: true,
          network_access: false,
          device_inspection: true,
          adb: true,
          serial: true,
          power: true,
          monitor: true,
          files: true,
          firmware: true,
          agent_control: false
        }
      },
      thunderlinker: { disabled_boards: [] }
    },

    devices: [
      {
        id: "v8xx-evb-01",
        name: "V8xx EVB",
        description: isEn
          ? "Allwinner V8xx EVB Tina Linux + E907 FreeRTOS dual-core debug board"
          : "Allwinner V8xx EVB Tina Linux + E907 FreeRTOS 双核调试板",
        ports: [
          { label: "Linux", port_path: "/dev/ttyACM0", baud_rate: 115200, visible: true, thunderlinker_uart: 0 },
          { label: "RTOS", port_path: "/dev/ttyACM1", baud_rate: 115200, visible: true, thunderlinker_uart: 1 }
        ],
        power_channel: null,
        thunderlinker_serial: "TL-V8XX-001",
        adb: { identifier: "20080411", transport_id: 4, model: "V8xx-EVB" },
        camera_id: null,
        scrcpy: { enabled: false, max_size: 1080, video_bit_rate: 4000000, max_fps: 30, i_frame_interval_secs: 2 },
        monitor: { enabled: true, interval_secs: 2, power_interval_ms: 500, process_interval_secs: 5, process_retention_days: 7 },
        agent: { kind: "claude", enabled: false, api_url: null, api_key: null, model: null, command: null, fixed_terminal_theme: true, env: {} },
        flash_config: { platform: "allwinner", mode: "keep_data", verify: true, post_action: "reboot", reboot_efex: "serial" },
        firmware_source_path: "/mnt/build/v8xx_linux_evb_uart0_nor.img"
      },
      {
        id: "a5xx-proto-02",
        name: isEn ? "A5xx Prototype" : "A5xx 原型机",
        description: isEn ? "Allwinner A5xx prototype verification board" : "Allwinner A5xx 原型机验证板",
        ports: [
          { label: "Linux", port_path: "/dev/ttyUSB0", baud_rate: 115200, visible: true, thunderlinker_uart: null }
        ],
        power_channel: null,
        thunderlinker_serial: null,
        adb: { identifier: "20080522", transport_id: 7, model: "A5xx-Proto" },
        camera_id: null,
        scrcpy: { enabled: false, max_size: 1080, video_bit_rate: 4000000, max_fps: 30, i_frame_interval_secs: 2 },
        monitor: { enabled: true, interval_secs: 2, power_interval_ms: 500, process_interval_secs: 5, process_retention_days: 7 },
        agent: { kind: "claude", enabled: false, api_url: null, api_key: null, model: null, command: null, fixed_terminal_theme: true, env: {} },
        flash_config: { platform: "allwinner", mode: "keep_data", verify: true, post_action: "reboot", reboot_efex: "serial" },
        firmware_source_path: "/mnt/build/a5xx_linux_proto_uart0_emmc.img"
      }
    ],

    portOpenState: {
      "/dev/ttyACM0": { is_open: true, is_disconnected: false, connected_at: bootEpochSec },
      "/dev/ttyACM1": { is_open: true, is_disconnected: false, connected_at: bootEpochSec },
      "/dev/ttyUSB0": { is_open: true, is_disconnected: false, connected_at: bootEpochSec - 620 }
    },

    powerState: {
      "v8xx-evb-01": "on"
    },
    customRelayState: {
      "v8xx-evb-01": "off"
    },

    macros: [
      { id: "m1", name: isEn ? "Inspect WiFi / SDIO Driver" : "查看 WiFi / SDIO 驱动", command: "lsmod | grep aic && dmesg | grep -i sdio | tail -n 3", append_newline: true },
      { id: "m2", name: isEn ? "Check Memory Usage" : "查看内存占用", command: "free -m", append_newline: true },
      { id: "m3", name: isEn ? "Enter EFEX Flash Mode" : "进入 EFEX 烧录模式", command: "reboot efex", append_newline: true },
      { id: "m4", name: isEn ? "System Information" : "系统信息", command: "uname -a", append_newline: true }
    ],

    serialLines: {
      "/dev/ttyACM0": [
        { text: "HELLO! BOOT0 is starting! (V8xx EVB NOR 16M)\r\n" },
        { text: "U-Boot 2023.04-sunxi -> Booting Tina Linux...\r\n" },
        { text: "[    0.000000] Linux version 6.6.0-sunxi (aarch64-linux-gnu-gcc)\r\n" },
        { text: "[    1.184210] sunxi-mmc 4020000.sdmmc: mmc0 init ok (HS200)\r\n" },
        { text: "[    1.219405] sunxi-mmc 4021000.sdmmc: sdio SDR104 200MHz ok\r\n" },
        { text: "[    2.804118] remoteproc0: powering up e907_rproc ... done\r\n" },
        { text: "[    3.012440] openamp_ept_open: ept('sunxi,rpmsg_ctrl') ready!\r\n" },
        { text: "[    4.118002] vin_v4l2: handoff from E907 fast-boot ok\r\n" },
        { text: "Tina Linux (5.0, r16807-1ff41c3bc6)\r\n" },
        { text: "[   12.408804] adbd: listening on ffs/adb (serial=20080411) ok\r\n" },
        { text: "[   14.920110] aic8800_fdrv: wlan0 registered (192.168.10.142) ready\r\n" },
        { text: "[   15.707052] random: crng init done\r\n" },
        { text: "[   16.018240] init: procd boot completed ok\r\n" },
        { text: "root@(none):/# " }
      ],
      "/dev/ttyACM1": [
        { text: "uart> sunxi_dma_clk_init()285 enter dma clk init\r\n" },
        { text: "**************************************************\r\n" },
        { text: "**   Welcome to V8xx_E907 FreeRTOS V1.6.0       **\r\n" },
        { text: "**           starting riscv FreeRTOS            **\r\n" },
        { text: "**************************************************\r\n" },
        { text: "[SYS] CPU: XuanTie E907F @ 600MHz · Heap 4096 KB\r\n" },
        { text: "[CLK] AMP timestamp device 0 probe success 24MHz\r\n" },
        { text: "[WDT] AMP hardware watchdog feed (timeout: 3s)\r\n" },
        { text: "[PMU] AXP2101 probe at I2C0 0x34 ok\r\n" },
        { text: "[PMU] DCDC1=3300mV ALDO2=1800mV BLDO1=1804mV ready\r\n" },
        { text: "[ISP] gc4663_mipi fast-boot 1920x1080@30fps ok (182ms)\r\n" },
        { text: "[RV] [AMP_INFO] rproc0 init done\r\n" },
        { text: "[RV] [AMP_INFO] Connect to remote master ok\r\n" },
        { text: "[RV] [AMP_INFO] ept('sunxi,rpmsg_ctrl') ready!\r\n" },
        { text: "[RPBUF] rpbuf-service channel 0 ready.\r\n" },
        { text: "[SHELL] E907 debug console initialized ok\r\n" },
        { text: "uart> " }
      ],
      "/dev/ttyUSB0": [
        { text: "Tina Linux (5.0, a5xx-proto)\r\n" },
        { text: "[   5.410220] gpu_drm: display pipeline 1920x1080@60Hz ready\r\n" },
        { text: "[   5.901120] network eth0 link up ok (192.168.10.88)\r\n" },
        { text: "root@TinaLinux:/# " }
      ]
    },

    auditLogs: [
      {
        id: 101,
        timestamp_ms: Date.now() - 48000,
        operation: "get_devices",
        source: "mcp",
        params_json: "{}",
        result_json: JSON.stringify({ devices: ["v8xx-evb-01", "a5xx-proto-02"] }),
        success: true,
        error: null,
        duration_ms: 11
      }
    ],

    flashHistory: [
      {
        job_id: "job-8841",
        device_id: "v8xx-evb-01",
        platform: "allwinner",
        image: "v8xx_linux_evb_uart0_nor.img",
        source_path: "/mnt/build/v8xx_linux_evb_uart0_nor.img",
        openixcli_mode: "keep_data",
        partitions: [],
        config: { platform: "allwinner", mode: "keep_data", verify: true, post_action: "reboot", reboot_efex: "serial" },
        status: "completed",
        started_at: Date.now() - 620000,
        finished_at: Date.now() - 597500,
        exit_code: 0,
        logs: [
          { stream: "stdout", line: "[INFO] Downloading MBR (16384 bytes)...", ts: Date.now() - 618000 },
          { stream: "stdout", line: "[OKAY] MBR verified successfully", ts: Date.now() - 617000 },
          { stream: "stdout", line: "[INFO] Flashing 5 partitions (env, env-redund, boot, riscv0, rootfs)...", ts: Date.now() - 615000 },
          { stream: "stdout", line: "[OKAY] All partitions flashed & verified (8341720 bytes written)", ts: Date.now() - 600000 },
          { stream: "stdout", line: "[OKAY] Boot0/Boot1 downloaded · Device will reboot", ts: Date.now() - 597500 }
        ]
      }
    ],

    eventRules: [
      {
        id: "rule-panic",
        name: "Kernel Panic 自动固化日志并唤醒 Nexus",
        port_path: "/dev/ttyACM0",
        device_id: "v8xx-evb-01",
        enabled: true,
        trigger: { type: "pattern_match", pattern: "Kernel panic|Unable to handle kernel NULL", case_sensitive: false },
        actions: [
          { type: "notify", title: "V8xx EVB Kernel Panic 告警", content: "检测到内核崩溃，已触发 Nexus 排查", channel_id: "ch-dingtalk", use_nexus: true, include_log: true, log_lines: 120, nexus_prompt: "读取最新串口日志分析 Kernel Panic 原因" }
        ],
        cooldown_secs: 30,
        max_executions: 0,
        encoding: "utf-8"
      },
      {
        id: "rule-sdio",
        name: "SDIO CMD52 超时监控（1 字符模糊容差）",
        port_path: "/dev/ttyACM0",
        device_id: "v8xx-evb-01",
        enabled: true,
        trigger: { type: "string_match", pattern: "SDIO CMD52 error", case_sensitive: false, max_edits: 1 },
        actions: [
          { type: "send_serial", port_path: "/dev/ttyACM0", data: "dmesg | grep -i sdio | tail -n 5", append_newline: true }
        ],
        cooldown_secs: 60,
        max_executions: 0,
        encoding: "utf-8"
      }
    ],

    eventExecutions: [
      {
        id: "exec-901",
        rule_id: "rule-sdio",
        rule_name: "SDIO CMD52 超时监控（1 字符模糊容差）",
        port_path: "/dev/ttyACM0",
        trigger_data: "[ 15.844090] aic8800_fdrv: SDIO CMD52 error -110 (RTO)",
        device_id: "v8xx-evb-01",
        device_name: "V8xx EVB",
        trigger_type: "string_match",
        captured_groups: {},
        manual_trigger: false,
        started_at: Date.now() - 180000,
        completed_at: Date.now() - 179820,
        success: true,
        action_results: [{ action_type: "send_serial", success: true, output: "Sent 32 bytes", error: null, duration_ms: 180 }],
        log_before: ["[ 15.801210] warning: ip_need not set"],
        log_after: ["[ 4.510032] mmc1: error -110 whilst initialising SDIO card"]
      }
    ],

    nexusSessions: [
      {
        id: "nx-sess-01",
        title: isEn ? "V8xx EVB Wi-Fi SDIO Timeout Diagnostics" : "V8xx EVB WiFi SDIO 超时排障",
        channel: null,
        created_at: Date.now() - 300000,
        updated_at: Date.now() - 12000,
        message_count: 2
      },
      {
        id: "nx-sess-02",
        title: isEn ? "DingTalk · Overnight Stability Watch" : "钉钉群 · 夜间长稳挂测监控",
        channel: "ding_talk",
        created_at: Date.now() - 7200000,
        updated_at: Date.now() - 900000,
        message_count: 2
      }
    ],

    nexusMessages: {
      "nx-sess-01": [
        {
          id: "nm-1",
          role: "user",
          content: isEn
            ? "wlan0 did not come up after V8xx EVB booted. Check the serial log and verify driver status."
            : "V8xx EVB 启动后 wlan0 没起来，帮我查下串口日志并确认驱动状态。",
          created_at: Date.now() - 280000
        },
        {
          id: "nm-2",
          role: "assistant",
          reasoning: isEn
            ? "Invoked search_serial_log and found aic8800_fdrv returning -110 (RTO) on SDIO CMD52, then checked lsmod and dmesg via execute_serial_command confirming mmc1 timed out during CMD5 initialization."
            : "调用 search_serial_log 定位到 aic8800_fdrv 在 SDIO CMD52 阶段报错 -110 (RTO)，随后通过 execute_serial_command 检查 lsmod 与 dmesg，确认 mmc1 在 CMD5 初始化阶段超时。",
          content: isEn
            ? "### Findings\n\nBoth serial logs and live shell checks point to an **SDIO enumeration timeout (`-110`)**:\n\n| Check | Status | Details |\n|---|---|---|\n| `aic8800_bsp` | Loaded | Visible in `lsmod`, SDIO function card not enumerated |\n| `4021000.sdmmc` | Timeout (`-110`) | `smc 1 p1 err, cmd 5, RTO !!` |\n| `wlan0` | Missing | `wpa_supplicant` failed to initialize |\n\nVerify `WL_REG_ON` power sequencing or power-cycle V8xx EVB through the relay."
            : "### 排查结论\n\n串口日志与实时命令输出一致指向 **SDIO 卡枚举超时（`-110`）**：\n\n| 检查项 | 状态 | 详情 |\n|---|---|---|\n| `aic8800_bsp` | 已加载 | `lsmod` 可见，但未枚举到 SDIO 功能卡 |\n| `4021000.sdmmc` | 超时 (`-110`) | `smc 1 p1 err, cmd 5, RTO !!` |\n| `wlan0` | 未注册 | `wpa_supplicant` 启动失败 |\n\n建议核对 `WL_REG_ON` 供电时序，或直接通过继电器对 V8xx EVB 做一次断电重启。",
          created_at: Date.now() - 260000
        }
      ],
      "nx-sess-02": [
        {
          id: "nm-3",
          role: "user",
          content: isEn
            ? "Check V8xx EVB current power draw and memory usage."
            : "检查 V8xx EVB 当前功耗和系统内存状态。",
          created_at: Date.now() - 920000
        },
        {
          id: "nm-4",
          role: "assistant",
          reasoning: isEn
            ? "Called get_device_status to read ADB memory metrics and ThunderLinker INA226 live power readings."
            : "调用 get_device_status 获取 ADB 内存采样与 ThunderLinker INA226 实时功耗数据。",
          content: isEn
            ? "V8xx EVB is operating normally:\n- **CPU**: `24.8%` (4-Core Cortex-A55)\n- **Memory**: `21.4 / 448 MB`\n- **INA226 Power**: `5.04 V` · `412 mA` · `2.08 W`"
            : "V8xx EVB 当前运行平稳：\n- **CPU**：`24.8%`（4-Core Cortex-A55）\n- **内存**：`21.4 / 448 MB`\n- **INA226 供电**：`5.04 V` · `412 mA` · `2.08 W`",
          created_at: Date.now() - 900000
        }
      ]
    },

    debugStatus: {
      state: "stopped",
      running: false,
      kind: "coredump",
      gdb_path: "/usr/bin/aarch64-linux-gnu-gdb",
      gdb_version: "GNU gdb 14.2",
      mi_version: 3,
      async_supported: true,
      pause_supported: true,
      started_at: Date.now() - 90000,
      last_error: null,
      target: "core.media_srv.1402",
      program: "/mnt/build/symbols/media_srv",
      current_thread_id: "1",
      last_stop: {
        reason: "signal-received",
        thread_id: "1",
        stopped_threads: "all",
        signal_name: "SIGSEGV",
        signal_meaning: "Segmentation fault",
        frame: {
          level: 0,
          addr: "0x0000005582a14c28",
          func: "venc_frame_submit",
          file: "venc_hal.c",
          fullname: "/mnt/src/media/venc_hal.c",
          line: 218
        },
        ts: Date.now() - 88000
      },
      warnings: []
    },

    debugBreakpoints: [
      {
        number: "1",
        type: "breakpoint",
        disp: "keep",
        enabled: true,
        addr: "0x0000005582a14c28",
        func: "venc_frame_submit",
        file: "venc_hal.c",
        fullname: "/mnt/src/media/venc_hal.c",
        line: 218,
        times: 1,
        original_location: "venc_hal.c:218"
      }
    ]
  };

  /* 4. Live Socket & EventSource Registries */
  const serialSockets = new Map(); // portPath -> Set<MockWebSocket>
  const monitorSockets = new Set();
  const eventSources = new Set();
  const nexusChannelSources = new Set();

  function emitSse(eventObj) {
    const payload = JSON.stringify(eventObj);
    eventSources.forEach((es) => es._emit(payload));
  }

  function notifyParent(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, "*");
      }
    } catch (_) {}
  }

  // Track React Router path changes, block non-demo routes, and mirror allowed routes to parent
  try {
    const origPush = history.pushState.bind(history);
    const origReplace = history.replaceState.bind(history);
    history.pushState = function (_state, _title, url) {
      if (url !== undefined && url !== null && !isAllowedDemoPath(url)) {
        showDemoNotice();
        return;
      }
      const r = origPush.apply(history, arguments);
      notifyParent({ type: "tw:route-change", path: window.location.pathname });
      return r;
    };
    history.replaceState = function (_state, _title, url) {
      if (url !== undefined && url !== null && !isAllowedDemoPath(url)) {
        return;
      }
      const r = origReplace.apply(history, arguments);
      notifyParent({ type: "tw:route-change", path: window.location.pathname });
      return r;
    };
    window.addEventListener("popstate", () => {
      notifyParent({ type: "tw:route-change", path: window.location.pathname });
    });
  } catch (_) {}

  function pushSerialLine(portPath, text, isSent, rawChunk) {
    const cleanText = isSent ? String(text).replace(/^>>\[TWEvent\]>>\s*/, "") : String(text);
    const lineText = rawChunk
      ? cleanText
      : cleanText.endsWith("\n") || cleanText.endsWith(" ")
        ? cleanText
        : cleanText + "\r\n";

    if (!mockState.serialLines[portPath]) mockState.serialLines[portPath] = [];
    const sockets = serialSockets.get(portPath);

    // If appending a structured log/sent line after a prompt line (no trailing newline), break line cleanly first
    if (!rawChunk && mockState.serialLines[portPath].length > 0) {
      const prev = mockState.serialLines[portPath][mockState.serialLines[portPath].length - 1];
      if (prev && prev.text && !prev.text.endsWith("\n")) {
        mockState.serialLines[portPath].push({ text: "\r\n", isSent: false });
        if (sockets) {
          const nlFrame = JSON.stringify({
            type: "line",
            data: encodeBase64Utf8("\r\n"),
            timestamp: null,
            is_sent: false
          });
          sockets.forEach((ws) => ws._emitMessage(nlFrame));
        }
      }
    }

    mockState.serialLines[portPath].push({ text: lineText, isSent: !!isSent });
    if (mockState.serialLines[portPath].length > 600) mockState.serialLines[portPath].shift();

    if (!sockets) return;
    const frame = JSON.stringify({
      type: "line",
      data: encodeBase64Utf8(lineText),
      timestamp: rawChunk ? null : nowMs(),
      is_sent: !!isSent
    });
    sockets.forEach((ws) => ws._emitMessage(frame));
  }

  function clearAndReplaySerial(portPath, lines) {
    mockState.serialLines[portPath] = [];
    const sockets = serialSockets.get(portPath);
    if (sockets) {
      // Full terminal reset (RIS: ESC c) wipes viewport + scrollback cleanly before replay
      const clr = JSON.stringify({
        type: "line",
        data: encodeBase64Utf8("\x1bc"),
        timestamp: null,
        is_sent: false
      });
      sockets.forEach((ws) => ws._emitMessage(clr));
    }
    lines.forEach((item) => {
      pushSerialLine(portPath, item.text, !!item.sent);
    });
  }

  /* 5. Generate Realistic Monitor Snapshot & Live Ticks */
  function buildMonitorSnapshot() {
    const now = nowMs();
    const system_window = [];
    const power_window = [];
    for (let i = 24; i >= 0; i--) {
      const ts = now - i * 2000;
      const cpu = +(21 + Math.sin(i * 0.5) * 6 + Math.random() * 2.5).toFixed(1);
      const mem = +(4.7 + Math.cos(i * 0.3) * 0.3).toFixed(2);
      const vUv = Math.round((5.035 + Math.sin(i * 0.4) * 0.012) * 1e6);
      const cUa = Math.round((0.405 + Math.sin(i * 0.6) * 0.035) * 1e6);
      const pUw = Math.round((vUv / 1e6) * (cUa / 1e6) * 1e6);
      system_window.push({
        bucket_start_ms: ts,
        bucket_end_ms: ts + 2000,
        avg_cpu_percent: cpu,
        min_cpu_percent: Math.max(0, cpu - 2),
        max_cpu_percent: cpu + 3,
        avg_cpu_user: +(cpu * 0.68).toFixed(1),
        avg_cpu_system: +(cpu * 0.27).toFixed(1),
        avg_cpu_iowait: +(cpu * 0.05).toFixed(1),
        avg_memory_percent: mem,
        min_memory_percent: mem - 0.1,
        max_memory_percent: mem + 0.1,
        avg_memory_used_percent: mem,
        avg_memory_buffers_percent: 0.9,
        avg_memory_cached_percent: 3.6,
        avg_cpu_temp_mc: 44800 + Math.round(Math.sin(i * 0.3) * 1200),
        sample_count: 1
      });
      power_window.push({
        bucket_start_ms: ts,
        bucket_end_ms: ts + 2000,
        avg_bus_voltage_uv: vUv,
        min_bus_voltage_uv: vUv - 4000,
        max_bus_voltage_uv: vUv + 4000,
        avg_current_ua: cUa,
        min_current_ua: cUa - 9000,
        max_current_ua: cUa + 9000,
        avg_power_uw: pUw,
        min_power_uw: pUw - 45000,
        max_power_uw: pUw + 45000,
        overflow_count: 0,
        sample_count: 4
      });
    }
    const lastSys = system_window[system_window.length - 1];
    const lastPwr = power_window[power_window.length - 1];
    return {
      config: mockState.devices[0].monitor,
      status: { state: "running", last_sample_at: now, last_error: null },
      power_status: { state: "running", last_sample_at: now, last_error: null },
      capabilities: {
        system: true,
        power: true,
        processes: true,
        capture: {
          protocol_version: 2,
          interface_number: 3,
          max_samples: 65536,
          period_ns: 100000,
          mode_mask: 1,
          sample_format: 1,
          sample_stride: 8,
          buffer_bytes: 524288,
          shunt_resistance_uohm: 100000
        }
      },
      details: { kernel_version: "6.6.0-sunxi", cpu_cores: 4, memory_total_mb: 448 },
      latest_system: {
        timestamp_ms: now,
        cpu_percent: lastSys.avg_cpu_percent,
        cpu_user: lastSys.avg_cpu_user,
        cpu_system: lastSys.avg_cpu_system,
        cpu_iowait: lastSys.avg_cpu_iowait,
        memory_percent: lastSys.avg_memory_percent,
        memory_used_mb: 21.4,
        memory_total_mb: 448,
        memory_buffers_mb: 4.1,
        memory_cached_mb: 16.2,
        cpu_temp_mc: 45200
      },
      latest_power: {
        timestamp_ms: now,
        i2c_address: 0x40,
        math_overflow: false,
        bus_voltage_uv: lastPwr.avg_bus_voltage_uv,
        shunt_voltage_uv_x10: 412000,
        current_ua: lastPwr.avg_current_ua,
        power_uw: lastPwr.avg_power_uw,
        mask_enable: 0
      },
      latest_process: {
        timestamp_ms: now,
        output: "  PID USER     VSZ STAT COMMAND\n 1402 root   48210 S    /usr/bin/media_srv --fps 30\n  618 root   22104 S    /usr/bin/isp_daemon\n  412 root    9120 S    /sbin/adbd\n  539 root    7840 S    /usr/sbin/wpa_supplicant -iwlan0"
      },
      system_window,
      power_window
    };
  }

  let monitorSeq = 1;
  rawSetInterval(() => {
    if (document.hidden || !monitorSockets.size) return;
    const now = nowMs();
    const cpu = +(20 + Math.random() * 14).toFixed(1);
    const vUv = Math.round((5.03 + Math.random() * 0.025) * 1e6);
    const cUa = Math.round((0.39 + Math.random() * 0.05) * 1e6);
    const pUw = Math.round((vUv / 1e6) * (cUa / 1e6) * 1e6);
    const frame = JSON.stringify({
      type: "batch",
      sequence: ++monitorSeq,
      system: {
        timestamp_ms: now,
        cpu_percent: cpu,
        cpu_user: +(cpu * 0.68).toFixed(1),
        cpu_system: +(cpu * 0.27).toFixed(1),
        cpu_iowait: +(cpu * 0.05).toFixed(1),
        memory_percent: 4.8,
        memory_used_mb: 21.5,
        memory_total_mb: 448,
        memory_buffers_mb: 4.1,
        memory_cached_mb: 16.2,
        cpu_temp_mc: 45100
      },
      latest_power: {
        timestamp_ms: now,
        i2c_address: 0x40,
        math_overflow: false,
        bus_voltage_uv: vUv,
        shunt_voltage_uv_x10: 410000,
        current_ua: cUa,
        power_uw: pUw,
        mask_enable: 0
      },
      power: {
        bucket_start_ms: now - 1500,
        bucket_end_ms: now,
        avg_bus_voltage_uv: vUv,
        min_bus_voltage_uv: vUv - 3000,
        max_bus_voltage_uv: vUv + 3000,
        avg_current_ua: cUa,
        min_current_ua: cUa - 5000,
        max_current_ua: cUa + 5000,
        avg_power_uw: pUw,
        min_power_uw: pUw - 25000,
        max_power_uw: pUw + 25000,
        overflow_count: 0,
        sample_count: 3
      },
      process: null,
      status: null
    });
    monitorSockets.forEach((ws) => ws._emitMessage(frame));
  }, 2500);

  /* 6. Interactive Serial Shell Simulator (when user types directly into xterm.js!) */
  const serialInputBuf = new Map();
  function handleSerialUserBytes(portPath, rawBytes) {
    const str = dec.decode(rawBytes);
    let buf = serialInputBuf.get(portPath) || "";
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "\r" || ch === "\n") {
        const cmd = buf.trim();
        serialInputBuf.set(portPath, "");
        pushSerialLine(portPath, "\r\n", false, true);
        if (cmd === "lsmod" || cmd.startsWith("lsmod ")) {
          pushSerialLine(portPath, "Module                  Size  Used by\r\naic8800_bsp            86016  0\r\nvin_v4l2              172032  1\r\nsunxi_rpmsg_ctrl       20480  1\r\n", false, true);
        } else if (cmd === "free -m" || cmd === "free") {
          pushSerialLine(portPath, "              total        used        free      shared  buff/cache   available\r\nMem:            448          38         386           2          24         402\r\n", false, true);
        } else if (cmd === "ps" || cmd.startsWith("ps ")) {
          pushSerialLine(portPath, "  PID USER       VSZ STAT COMMAND\r\n  412 root      9120 S    /sbin/adbd\r\n  520 root     11840 S    /usr/bin/rpbuf_daemon -c 0\r\n  618 root     22104 S    /usr/bin/isp_daemon --sensor gc4663\r\n 1402 root     48210 S    /usr/bin/media_srv --fps 30 --venc h265\r\n", false, true);
        } else if (cmd === "uptime") {
          pushSerialLine(portPath, " 08:22:18 up 3 min,  load average: 0.42, 0.36, 0.28\r\n", false, true);
        } else if (cmd.includes("clk_summary") || cmd === "clk") {
          pushSerialLine(portPath, "clock                         enable_cnt  prepare_cnt        rate\r\n pll-cpu                               1            1  1416000000\r\n pll-ddr                               1            1  1584000000\r\n mmc1-clk                              1            1   200000000\r\n", false, true);
        } else if (cmd === "sys_stat") {
          pushSerialLine(portPath, "[SYS] E907F @ 600MHz · CPU 11.4% · FreeHeap 2648 / 4096 KB ok\r\n", false, true);
        } else if (cmd.startsWith("pmu_dump")) {
          pushSerialLine(portPath, "[PMU] AXP2101 DCDC1=3300mV ALDO2=1800mV BLDO1=1804mV (ON) ok\r\n", false, true);
        } else if (cmd === "uname -a") {
          pushSerialLine(portPath, "Linux TinaLinux 6.6.0-sunxi #1 SMP PREEMPT aarch64 GNU/Linux\r\n", false, true);
        } else if (cmd === "reboot efex") {
          pushSerialLine(portPath, "write rtc: efex\r\nThe system is going down NOW!\r\nRequesting system reboot\r\n", false, true);
        } else if (cmd === "help") {
          pushSerialLine(portPath, "Demo commands: free -m, ps, uptime, clk, lsmod, dmesg, uname -a, sys_stat, pmu_dump\r\n", false, true);
        } else if (cmd.startsWith("dmesg")) {
          pushSerialLine(portPath, "[   4.482105] sunxi-mmc 4021000.sdmmc: smc 1 p1 err, cmd 5, RTO !!\r\n[   4.510032] mmc1: error -110 whilst initialising SDIO card\r\n", false, true);
        } else if (cmd) {
          pushSerialLine(portPath, `[demo] executed '${cmd}' done (exit 0)\r\n`, false, true);
        }
        pushSerialLine(portPath, portPath === "/dev/ttyACM1" ? "uart> " : "root@(none):/# ", false, true);
      } else if (ch === "\x7f" || ch === "\x08") {
        if (buf.length > 0) {
          buf = buf.slice(0, -1);
          serialInputBuf.set(portPath, buf);
          pushSerialLine(portPath, "\b \b", false, true);
        }
      } else if (ch >= " ") {
        buf += ch;
        serialInputBuf.set(portPath, buf);
        pushSerialLine(portPath, ch, false, true);
      }
    }
  }

  /* 7. Mock WebSocket (only intercepts /api/ws/*) */
  const NativeWebSocket = window.WebSocket;
  class MockWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    constructor(url) {
      this.url = String(url);
      this.readyState = 0;
      this.binaryType = "arraybuffer";
      this._listeners = { open: new Set(), message: new Set(), close: new Set(), error: new Set() };
      this.onopen = null;
      this.onmessage = null;
      this.onclose = null;
      this.onerror = null;

      const parsed = new URL(this.url, window.location.origin);
      this._pathname = parsed.pathname;

      setTimeout(() => this._connect(), 20);
    }

    addEventListener(type, fn) {
      if (this._listeners[type]) this._listeners[type].add(fn);
    }
    removeEventListener(type, fn) {
      if (this._listeners[type]) this._listeners[type].delete(fn);
    }
    _dispatch(type, evt) {
      const handler = this["on" + type];
      if (typeof handler === "function") handler.call(this, evt);
      if (this._listeners[type]) this._listeners[type].forEach((fn) => fn.call(this, evt));
    }
    _emitMessage(data) {
      if (this.readyState !== 1) return;
      this._dispatch("message", { data });
    }

    _connect() {
      if (this.readyState >= 2) return;
      this.readyState = 1;
      this._dispatch("open", {});

      // /api/ws/serial/:encodedPath
      const serialMatch = this._pathname.match(/^\/api\/ws\/serial\/(.+)$/);
      if (serialMatch) {
        const portPath = decodeURIComponent(serialMatch[1]);
        this._serialPort = portPath;
        if (!serialSockets.has(portPath)) serialSockets.set(portPath, new Set());
        serialSockets.get(portPath).add(this);

        // Emit initial lines through `type: "line"` so REAL serialKeywordHighlight.ts highlights them!
        const initial = mockState.serialLines[portPath] || [{ text: "Connected.\r\n" }];
        setTimeout(() => {
          initial.forEach((lineObj) => {
            this._emitMessage(
              JSON.stringify({
                type: "line",
                data: encodeBase64Utf8(lineObj.text),
                timestamp: null,
                is_sent: !!lineObj.isSent
              })
            );
          });
          if (portPath === "/dev/ttyACM0") {
            notifyParent({ type: "tw:ready", route: window.location.pathname });
          }
        }, 40);
        return;
      }

      // /api/ws/devices/:id/monitor
      if (/^\/api\/ws\/devices\/[^/]+\/monitor$/.test(this._pathname)) {
        monitorSockets.add(this);
        setTimeout(() => {
          this._emitMessage(JSON.stringify({ type: "snapshot", sequence: ++monitorSeq, snapshot: buildMonitorSnapshot() }));
        }, 40);
        return;
      }

      // /api/ws/firmware/:jobId
      const fwMatch = this._pathname.match(/^\/api\/ws\/firmware\/(.+)$/);
      if (fwMatch) {
        const stages = [
          { pct: 15, stage: "MBR", line: "[INFO] Downloading MBR (16384 bytes)... [OKAY] MBR verified" },
          { pct: 35, stage: "env", line: "[INFO] Flashing partition: env (131072 bytes)... [OKAY] verified" },
          { pct: 60, stage: "boot", line: "[INFO] Flashing partition: boot (4079616 bytes)... [OKAY] verified" },
          { pct: 82, stage: "rootfs", line: "[INFO] Flashing partition: rootfs (2883584 bytes)... [OKAY] verified" },
          { pct: 100, stage: "boot0", line: "[OKAY] Boot0/Boot1 downloaded · All partitions flashed successfully" }
        ];
        stages.forEach((st, idx) => {
          setTimeout(() => {
            this._emitMessage(JSON.stringify({ type: "progress", stage: st.stage, percent: st.pct }));
            this._emitMessage(JSON.stringify({ type: "log", stream: "stdout", line: st.line, ts: nowMs() }));
            if (idx === stages.length - 1) {
              setTimeout(() => {
                this._emitMessage(JSON.stringify({ type: "completed", exit_code: 0, success: true }));
              }, 240);
            }
          }, (idx + 1) * 380);
        });
        return;
      }

      // /api/ws/adb-shell/:id
      if (/^\/api\/ws\/adb-shell\/.+$/.test(this._pathname)) {
        this._isAdbShell = true;
        setTimeout(() => {
          this._emitMessage(
            JSON.stringify({
              type: "line",
              data: encodeBase64Utf8("Connected to adb device 20080411 (V8xx-EVB)\r\nadb:/ # ")
            })
          );
        }, 40);
        return;
      }

      // /api/ws/terminal/:id
      if (/^\/api\/ws\/terminal\/.+$/.test(this._pathname)) {
        this._isSysTerm = true;
        setTimeout(() => {
          this._emitMessage(
            JSON.stringify({
              type: "line",
              data: encodeBase64Utf8("ThunderWorkbench Host Shell (Linux x86_64)\r\ndev@workbench:~$ ")
            })
          );
        }, 40);
        return;
      }

      // /api/ws/debug/:id
      if (/^\/api\/ws\/debug\/.+$/.test(this._pathname)) {
        setTimeout(() => {
          this._emitMessage(JSON.stringify({ type: "state", status: mockState.debugStatus }));
          this._emitMessage(
            JSON.stringify({
              type: "console",
              stream: "console",
              text: "Program terminated with signal SIGSEGV, Segmentation fault.\n#0  0x0000005582a14c28 in venc_frame_submit (ctx=0x7f8a1020, buf=0x0) at venc_hal.c:218\n",
              ts: nowMs()
            })
          );
        }, 40);
      }
    }

    send(data) {
      if (this.readyState !== 1) return;
      if (this._serialPort) {
        const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data instanceof Uint8Array ? data : enc.encode(String(data));
        handleSerialUserBytes(this._serialPort, bytes);
      } else if (this._isAdbShell || this._isSysTerm) {
        const txt = data instanceof ArrayBuffer ? dec.decode(new Uint8Array(data)) : String(data);
        const prompt = this._isAdbShell ? "\r\nadb:/ # " : "\r\ndev@workbench:~$ ";
        this._emitMessage(JSON.stringify({ type: "line", data: encodeBase64Utf8(txt === "\r" ? prompt : txt) }));
      }
    }

    close() {
      if (this.readyState >= 2) return;
      this.readyState = 3;
      if (this._serialPort && serialSockets.has(this._serialPort)) {
        serialSockets.get(this._serialPort).delete(this);
      }
      monitorSockets.delete(this);
      this._dispatch("close", { code: 1000, reason: "" });
    }
  }

  window.WebSocket = function (url, protocols) {
    if (String(url).includes("/api/ws/")) return new MockWebSocket(url);
    return new NativeWebSocket(url, protocols);
  };
  Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });

  /* 8. Mock EventSource (intercepts /api/events/stream & /api/nexus/channels/events) */
  const NativeEventSource = window.EventSource;
  class MockEventSource {
    constructor(url) {
      this.url = String(url);
      this.readyState = 1;
      this.onmessage = null;
      this.onerror = null;
      this._listeners = new Set();
      if (this.url.includes("/nexus/channels/events")) {
        nexusChannelSources.add(this);
        setTimeout(() => {
          const channelSessions = mockState.nexusSessions.filter((s) => Boolean(s.channel));
          this._emit(JSON.stringify({ type: "snapshot", sessions: channelSessions, active_session_ids: [] }));
        }, 60);
      } else {
        eventSources.add(this);
      }
    }
    addEventListener(type, fn) { if (type === "message") this._listeners.add(fn); }
    removeEventListener(type, fn) { if (type === "message") this._listeners.delete(fn); }
    _emit(data) {
      if (this.readyState === 2) return;
      if (typeof this.onmessage === "function") this.onmessage({ data });
      this._listeners.forEach((fn) => fn({ data }));
    }
    close() {
      this.readyState = 2;
      eventSources.delete(this);
      nexusChannelSources.delete(this);
    }
  }
  window.EventSource = function (url, opts) {
    if (String(url).includes("/api/")) return new MockEventSource(url);
    return new NativeEventSource(url, opts);
  };

  /* 9. Mock Fetch Router for ALL /api/* endpoints */
  const nativeFetch = window.fetch.bind(window);
  function jsonRes(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json" }
    });
  }

  function buildNexusStreamResponse(sessionId, userText) {
    const replyId = "nm-" + Date.now();
    const userMsg = { id: "nu-" + Date.now(), role: "user", content: userText, created_at: nowMs() };
    if (!mockState.nexusMessages[sessionId]) mockState.nexusMessages[sessionId] = [];
    mockState.nexusMessages[sessionId].push(userMsg);

    const reasoning = isEn
      ? `Received request: "${userText}". Checking V8xx EVB serial status and live telemetry through built-in hardware tools.`
      : `收到指令：“${userText}”。准备通过 ThunderWorkbench 内置硬件工具检查 V8xx EVB 串口状态与实时监控采样。`;
    const replyText = isEn
      ? `Completed live status check on \`V8xx EVB\` via built-in **Nexus**:\n\n- **Serial**: \`Linux (/dev/ttyACM0)\` and \`RTOS (/dev/ttyACM1)\` online\n- **Power**: ThunderLinker \`relay1 = ON\`, \`5.04 V · 412 mA · 2.08 W\`\n- **ADB**: \`20080411\` (\`transport_id = 4\`)\n\nSend another instruction to run serial commands, pull a coredump, or flash firmware.`
      : `已通过内置 **Nexus** 完成对 \`V8xx EVB\` 的实时核查：\n\n- **串口状态**：\`Linux (/dev/ttyACM0)\` 与 \`RTOS (/dev/ttyACM1)\` 均在线\n- **电源与功耗**：ThunderLinker \`relay1 = ON\`，\`5.04 V · 412 mA · 2.08 W\`\n- **ADB 绑定**：\`20080411\`（\`transport_id = 4\`）\n\n如需进一步执行串口命令、拉取 CoreDump 或烧录固件，可直接发送指令。`;
    const finalMsg = { id: replyId, role: "assistant", content: replyText, reasoning, created_at: nowMs() + 900 };
    mockState.nexusMessages[sessionId].push(finalMsg);
    const sess = mockState.nexusSessions.find((s) => s.id === sessionId);
    if (sess) {
      sess.message_count = mockState.nexusMessages[sessionId].length;
      sess.updated_at = nowMs();
    }

    const events = [
      { type: "reasoning_delta", delta: reasoning },
      { type: "tool_call_started", call_id: "c1", name: "get_device_status", arguments: '{"device_id":"v8xx-evb-01"}' },
      { type: "tool_call_completed", call_id: "c1", name: "get_device_status", success: true, output: '{"serial":"online","power":"5.04V 2.08W"}', elapsed_ms: 14 },
      { type: "text_delta", delta: replyText },
      { type: "completed", message: finalMsg }
    ];

    const stream = new ReadableStream({
      start(controller) {
        events.forEach((ev, idx) => {
          setTimeout(() => {
            controller.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
            if (idx === events.length - 1) controller.close();
          }, idx * 240);
        });
      }
    });

    return new Response(stream, {
      status: 200,
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" }
    });
  }

  window.fetch = async function (input, init) {
    const rawUrl = typeof input === "string" ? input : input.url;
    const url = new URL(rawUrl, window.location.origin);
    if (!url.pathname.startsWith("/api/")) {
      return nativeFetch(input, init);
    }

    const p = url.pathname.replace(/^\/api/, "");
    const method = (init && init.method ? init.method : "GET").toUpperCase();
    let body = null;
    if (init && typeof init.body === "string") {
      try { body = JSON.parse(init.body); } catch (_) {}
    }

    // Health
    if (p === "/health") return jsonRes({ status: "ok", version: "0.5.1" });

    // UI Settings & Global Settings
    if (p === "/ui-settings") {
      if (method === "PUT" && body) {
        Object.assign(mockState.uiSettings, body);
        if (body.theme) {
          notifyParent({ type: "tw:theme-changed", theme: body.theme });
        }
      }
      return jsonRes(mockState.uiSettings);
    }
    if (p === "/settings") {
      if (method === "PUT" && body) Object.assign(mockState.settings, body);
      return jsonRes(mockState.settings);
    }

    // Hardware
    if (p === "/hardware" || p === "/thunder-workbench/hardware/refresh") {
      return jsonRes({
        thunderlinker_supported: true,
        thunderlinkers: [
          {
            serial_number: "TL-V8XX-001",
            product: "ThunderLinker Pro",
            connected: true,
            identity_conflict: false,
            protocol_major: 2,
            protocol_minor: 1,
            cdc_count: 2,
            relay_count: 2,
            power_monitor_count: 1,
            capture_protocol_version: 2,
            capture_interface: 3,
            capture_max_samples: 65536,
            capture_period_ns: 100000,
            capture_mode_mask: 1,
            capture_sample_format: 1,
            capture_sample_stride: 8,
            capture_buffer_bytes: 524288,
            shunt_resistance_uohm: 100000,
            relay_0_state: false,
            relay_1_state: mockState.powerState["v8xx-evb-01"] === "on",
            usb_configured: true,
            last_error: null,
            serial_ports: [
              { alias: "TLS #0", path: "/dev/ttyACM0", uart_index: 0, interface_number: 0 },
              { alias: "TLS #1", path: "/dev/ttyACM1", uart_index: 1, interface_number: 2 }
            ],
            bound_device_id: "v8xx-evb-01",
            bound_device_name: "V8xx EVB"
          }
        ],
        thunderlinker_inventory: [{ serial_number: "TL-V8XX-001", product: "ThunderLinker Pro" }],
        thunder_probe: { available: false, tty_aliases: {}, power_channels: [], custom_relay_channels: {}, thunder_probe_slots: [] }
      });
    }

    // Devices & Dashboard
    if (p === "/devices" && method === "GET") return jsonRes(mockState.devices);
    if (p === "/dashboard/devices") {
      return jsonRes({
        devices: mockState.devices.map((d) => ({
          id: d.id,
          name: d.name,
          ports: d.ports.map((pt) => ({
            port_path: pt.port_path,
            label: pt.label,
            baud_rate: pt.baud_rate,
            ...(mockState.portOpenState[pt.port_path] || { is_open: true, is_disconnected: false, connected_at: bootEpochSec })
          }))
        }))
      });
    }
    const devStatusMatch = p.match(/^\/devices\/([^/]+)\/status$/);
    if (devStatusMatch) {
      const dev = mockState.devices.find((d) => d.id === devStatusMatch[1]) || mockState.devices[0];
      return jsonRes({
        device_id: dev.id,
        device_name: dev.name,
        ports: dev.ports.map((pt) => ({
          port_path: pt.port_path,
          label: pt.label,
          baud_rate: pt.baud_rate,
          ...(mockState.portOpenState[pt.port_path] || { is_open: true, is_disconnected: false, connected_at: bootEpochSec })
        }))
      });
    }
    const devUpdateMatch = p.match(/^\/devices\/([^/]+)$/);
    if (devUpdateMatch && method === "PUT" && body) {
      const idx = mockState.devices.findIndex((d) => d.id === devUpdateMatch[1]);
      if (idx >= 0) {
        mockState.devices[idx] = { ...mockState.devices[idx], ...body };
        return jsonRes(mockState.devices[idx]);
      }
    }

    // Serial Ports & Macros
    if (p === "/serial/ports") {
      return jsonRes([
        { path: "/dev/ttyACM0", port_type: "USB", product: "ThunderLinker UART0" },
        { path: "/dev/ttyACM1", port_type: "USB", product: "ThunderLinker UART1" },
        { path: "/dev/ttyUSB0", port_type: "USB", product: "CH343 Serial" }
      ]);
    }
    if (p === "/serial/open-ports") {
      return jsonRes(Object.keys(mockState.portOpenState).filter((k) => mockState.portOpenState[k].is_open));
    }
    if (p === "/serial/open" && body) {
      mockState.portOpenState[body.port_path] = { is_open: true, is_disconnected: false, connected_at: Math.floor(Date.now() / 1000) };
      emitSse({ type: "serial_port_changed", device_id: body.device_id || "v8xx-evb-01", port_path: body.port_path, status: "opened" });
      return jsonRes({ status: "ok" });
    }
    if (p === "/serial/close" && body) {
      mockState.portOpenState[body.port_path] = { is_open: false, is_disconnected: false, connected_at: null };
      emitSse({ type: "serial_port_changed", device_id: "v8xx-evb-01", port_path: body.port_path, status: "closed" });
      return jsonRes({ status: "ok" });
    }
    if (p === "/serial/reconnect" && body) {
      mockState.portOpenState[body.port_path] = { is_open: true, is_disconnected: false, connected_at: Math.floor(Date.now() / 1000) };
      emitSse({ type: "serial_port_changed", device_id: "v8xx-evb-01", port_path: body.port_path, status: "reconnected" });
      return jsonRes({ status: "ok" });
    }
    if (p === "/serial/clear-history") return jsonRes({ status: "ok" });
    if (p === "/serial-macros/global") {
      if (method === "PUT" && body && Array.isArray(body.macros)) mockState.macros = body.macros;
      return jsonRes({ macros: mockState.macros });
    }

    // Power & Relay
    const customRelayMatch = p.match(/^\/power\/([^/]+)\/custom-relay\/(status|on|off)$/);
    if (customRelayMatch) {
      const devId = customRelayMatch[1];
      const act = customRelayMatch[2];
      if (act === "on" || act === "off") {
        mockState.customRelayState[devId] = act;
        pushSerialLine(
          "/dev/ttyACM0",
          act === "on"
            ? "[ThunderLinker] custom_relay (relay0) -> ON ok\r\n"
            : "[ThunderLinker] custom_relay (relay0) -> OFF\r\n",
          false
        );
      }
      return jsonRes({ device_id: devId, channel: "relay0", state: mockState.customRelayState[devId] || "off" });
    }
    const powerMatch = p.match(/^\/power\/([^/]+)\/(status|on|off)$/);
    if (powerMatch) {
      const devId = powerMatch[1];
      const act = powerMatch[2];
      if (act === "on" || act === "off") {
        mockState.powerState[devId] = act;
        emitSse({ type: "power_changed", device_id: devId, state: act });
        pushSerialLine(
          "/dev/ttyACM0",
          act === "on"
            ? "[ThunderLinker] power_relay -> ON (5.04V · 412mA) ready\r\nroot@(none):/# "
            : "[ThunderLinker] warning: power_relay -> OFF (0.00V)\r\n",
          false
        );
      }
      return jsonRes({ device_id: devId, channel: "relay1", state: mockState.powerState[devId] || "on" });
    }

    // Logs
    if (p === "/logs") {
      return jsonRes([
        { name: "20261205_080112_Linux_ttyACM0.log", path: "v8xx-evb-01/20261205_080112_Linux_ttyACM0.log", device_id: "v8xx-evb-01", size: 1928412, modified: "2026-12-05 08:20:15" },
        { name: "20261205_080112_RTOS_ttyACM1.log", path: "v8xx-evb-01/20261205_080112_RTOS_ttyACM1.log", device_id: "v8xx-evb-01", size: 628114, modified: "2026-12-05 08:20:10" },
        { name: "20261204_214009_Linux_ttyACM0.log", path: "v8xx-evb-01/20261204_214009_Linux_ttyACM0.log", device_id: "v8xx-evb-01", size: 4321008, modified: "2026-12-04 23:18:42" }
      ]);
    }
    if (p.startsWith("/logs/") && p.endsWith("/text")) {
      const content = (mockState.serialLines["/dev/ttyACM0"] || []).map((l) => l.text).join("");
      return jsonRes({ content, start_offset: 0, has_more: false, total_size: content.length, line_number_base: 0 });
    }

    // Firmware
    if (/^\/firmware\/[^/]+\/images$/.test(p)) {
      return jsonRes([
        { name: "20261205_075312_v8xx_linux_evb_uart0_nor.img", original_name: "v8xx_linux_evb_uart0_nor.img", size: 18650112, uploaded_at: Date.now() - 3600000 }
      ]);
    }
    if (/^\/firmware\/[^/]+\/source\/validate$/.test(p)) {
      return jsonRes({ path: "/mnt/build/v8xx_linux_evb_uart0_nor.img", name: "v8xx_linux_evb_uart0_nor.img", size: 18650112 });
    }
    if (/^\/firmware\/[^/]+\/inspect$/.test(p)) {
      return jsonRes([
        { name: "env", class: "DISK", address: 1056, length: 256, read_only: false },
        { name: "env-redund", class: "DISK", address: 1312, length: 256, read_only: false },
        { name: "boot", class: "DISK", address: 1568, length: 7968, read_only: false },
        { name: "riscv0", class: "DISK", address: 11936, length: 2180, read_only: false },
        { name: "rootfs", class: "DISK", address: 14368, length: 5632, read_only: false }
      ]);
    }
    if (/^\/firmware\/[^/]+\/flash$/.test(p)) {
      return jsonRes({ job_id: "job-" + Date.now() });
    }
    if (/^\/firmware\/[^/]+\/scan$/.test(p)) return jsonRes({ success: true });
    if (/^\/firmware\/[^/]+\/history$/.test(p)) return jsonRes(mockState.flashHistory);
    if (p === "/firmware/jobs") return jsonRes([]);

    // Events
    if (p === "/events/rules") return jsonRes(mockState.eventRules);
    const ruleToggle = p.match(/^\/events\/rules\/([^/]+)\/toggle$/);
    if (ruleToggle) {
      const r = mockState.eventRules.find((x) => x.id === ruleToggle[1]);
      if (r) r.enabled = !r.enabled;
      return jsonRes(r || {});
    }
    if (/^\/events\/rules\/[^/]+\/trigger$/.test(p)) return jsonRes({ success: true });
    if (p === "/events/executions") return jsonRes(mockState.eventExecutions);
    if (p === "/events/statistics") {
      return jsonRes({
        total_executions: 14,
        success_count: 13,
        failure_count: 1,
        success_rate: 92.8,
        by_rule: [{ rule_id: "rule-sdio", rule_name: "SDIO CMD52 超时监控", count: 14, success_count: 13, failure_count: 1, success_rate: 92.8, avg_duration_ms: 142 }],
        by_trigger_type: { string_match: 11, pattern_match: 3 },
        by_device: [{ device_id: "v8xx-evb-01", device_name: "V8xx EVB", count: 14, success_rate: 92.8 }],
        recent_failures: []
      });
    }

    // Monitor REST
    if (/^\/devices\/[^/]+\/monitor$/.test(p)) {
      return jsonRes({ type: "snapshot", sequence: monitorSeq, snapshot: buildMonitorSnapshot() });
    }
    if (/^\/devices\/[^/]+\/monitor\/history\/bounds$/.test(p)) {
      const now = nowMs();
      return jsonRes({ system: { start_ms: now - 3600000, end_ms: now }, power: { start_ms: now - 3600000, end_ms: now }, power_raw: null });
    }
    if (/^\/devices\/[^/]+\/monitor\/history$/.test(p)) {
      const metric = url.searchParams.get("metric") || "cpu_user";
      const start = Number(url.searchParams.get("range_start_ms")) || nowMs() - 600000;
      const end = Number(url.searchParams.get("range_end_ms")) || nowMs();
      const points = [];
      for (let i = 0; i <= 24; i++) {
        const ts = Math.round(start + ((end - start) * i) / 24);
        const val = metric === "voltage" ? 5.04 : metric === "current" ? 0.41 : metric === "power" ? 2.08 : 22 + Math.sin(i * 0.5) * 6;
        points.push({ timestamp_ms: ts, value: +val.toFixed(2), sample_count: 2 });
      }
      return jsonRes({ metric, range_start_ms: start, range_end_ms: end, bucket_ms: 15000, points });
    }
    if (/^\/devices\/[^/]+\/monitor\/processes$/.test(p)) {
      return jsonRes([buildMonitorSnapshot().latest_process]);
    }
    if (/^\/devices\/[^/]+\/monitor\/captures$/.test(p)) return jsonRes([]);

    // Debug (GDB)
    if (/^\/debug\/[^/]+\/config$/.test(p)) {
      return jsonRes({
        config: {
          kind: "coredump",
          gdb_path: "/usr/bin/aarch64-linux-gnu-gdb",
          program: "/mnt/build/symbols/media_srv",
          core: "debug/cores/core.media_srv.1402",
          extended_remote: false,
          solib_search_path: ["/mnt/build/sysroot/lib"],
          init_commands: [],
          post_connect_commands: [],
          restart_commands: [],
          stop_on_connect: true
        }
      });
    }
    if (/^\/debug\/[^/]+\/status$/.test(p)) return jsonRes(mockState.debugStatus);
    if (/^\/debug\/[^/]+\/(start|restart)$/.test(p)) {
      mockState.debugStatus.state = "stopped";
      return jsonRes(mockState.debugStatus);
    }
    if (/^\/debug\/[^/]+\/stop$/.test(p)) {
      mockState.debugStatus.state = "idle";
      return jsonRes(mockState.debugStatus);
    }
    if (/^\/debug\/[^/]+\/threads$/.test(p)) {
      return jsonRes({
        current_thread_id: "1",
        threads: [
          { id: "1", target_id: "LWP 1402", name: "media_srv-isp", state: "stopped", core: "2", frame: mockState.debugStatus.last_stop.frame },
          { id: "2", target_id: "LWP 1408", name: "venc_worker", state: "stopped", core: "1", frame: { level: 0, addr: "0x0000007fb7e10240", func: "pthread_cond_wait", file: "libc.so.6" } }
        ]
      });
    }
    if (/^\/debug\/[^/]+\/stack$/.test(p)) {
      return jsonRes({
        thread_id: "1",
        truncated: false,
        frames: [
          { level: 0, addr: "0x0000005582a14c28", func: "venc_frame_submit", file: "venc_hal.c", fullname: "/mnt/src/media/venc_hal.c", line: 218, args: [{ name: "ctx", value: "0x7f8a1020" }, { name: "buf", value: "0x0" }] },
          { level: 1, addr: "0x0000005582a11904", func: "isp_capture_loop", file: "isp_pipe.c", fullname: "/mnt/src/media/isp_pipe.c", line: 412, args: [{ name: "arg", value: "0x7f8a0040" }] },
          { level: 2, addr: "0x0000007fb7e21880", func: "start_thread", file: "libc.so.6", line: null }
        ]
      });
    }
    if (/^\/debug\/[^/]+\/variables$/.test(p)) {
      return jsonRes({
        args: [
          { name: "ctx", expression: "ctx", type: "venc_ctx_t *", value: "0x7f8a1020", numchild: 3, expandable: true },
          { name: "buf", expression: "buf", type: "dma_buf_t *", value: "0x0 (NULL)", numchild: 0, expandable: false }
        ],
        locals: [
          { name: "ret", expression: "ret", type: "int", value: "-12 (-ENOMEM)", numchild: 0, expandable: false },
          { name: "pool_free", expression: "pool_free", type: "uint32_t", value: "0", numchild: 0, expandable: false }
        ]
      });
    }
    if (/^\/debug\/[^/]+\/breakpoints$/.test(p)) return jsonRes({ breakpoints: mockState.debugBreakpoints });
    if (/^\/debug\/[^/]+\/registers$/.test(p)) {
      return jsonRes({
        registers: [
          { number: 32, name: "pc", value: "0x0000005582a14c28" },
          { number: 0, name: "x0", value: "0x0000000000000000" },
          { number: 1, name: "x1", value: "0x0000007f8a102000" },
          { number: 31, name: "sp", value: "0x0000007fb6ffd920" },
          { number: 30, name: "lr", value: "0x0000005582a11904" }
        ]
      });
    }
    if (/^\/debug\/[^/]+\/disassemble$/.test(p)) {
      return jsonRes({
        instructions: [
          { address: "0x0000005582a14c20", func_name: "venc_frame_submit", offset: 24, inst: "cbz x1, 0x5582a14c54", file: "venc_hal.c", line: 215 },
          { address: "0x0000005582a14c24", func_name: "venc_frame_submit", offset: 28, inst: "ldr x2, [x1, #0x40]", file: "venc_hal.c", line: 216 },
          { address: "0x0000005582a14c28", func_name: "venc_frame_submit", offset: 32, inst: "ldr x3, [x0, #0x18]  ; <-- SIGSEGV (x0 = 0x0)", file: "venc_hal.c", line: 218 },
          { address: "0x0000005582a14c2c", func_name: "venc_frame_submit", offset: 36, inst: "str x3, [x2, #0x0]", file: "venc_hal.c", line: 218 }
        ]
      });
    }
    if (/^\/debug\/[^/]+\/memory\/read$/.test(p)) {
      return jsonRes({ begin: "0x7f8a1020", end: "0x7f8a1060", data_hex: "010000000e00000080248a7f000000000000000000000000" });
    }
    if (/^\/debug\/[^/]+\/command$/.test(p)) {
      return jsonRes({ output: `(gdb) ${body?.command || ""}\nDone.\n`, result: { class: "done", payload: {}, log: [] } });
    }

    // ADB & Workspace
    if (p === "/adb/devices") {
      return jsonRes([
        { identifier: "20080411", transport_id: 4, state: "device", model: "V8xx-EVB", product: "v8xx", device: "v8xx_evb" },
        { identifier: "20080522", transport_id: 7, state: "device", model: "A5xx-Proto", product: "a5xx", device: "a5xx_proto" }
      ]);
    }
    if (/^\/adb\/[^/]+\/files$/.test(p)) {
      const dir = url.searchParams.get("path") || "/";
      if (dir === "/data/local/tmp") {
        return jsonRes([
          { name: "test_isp", path: "/data/local/tmp/test_isp", is_dir: false, size: 1488912, modified: Math.floor(Date.now() / 1000) - 120, permissions: "-rwxr-xr-x" },
          { name: "app.log", path: "/data/local/tmp/app.log", is_dir: false, size: 86220, modified: Math.floor(Date.now() / 1000) - 300, permissions: "-rw-r--r--" }
        ]);
      }
      return jsonRes([
        { name: "data", path: "/data", is_dir: true, size: 4096, modified: bootEpochSec, permissions: "drwxr-xr-x" },
        { name: "etc", path: "/etc", is_dir: true, size: 4096, modified: bootEpochSec, permissions: "drwxr-xr-x" },
        { name: "tmp", path: "/tmp", is_dir: true, size: 4096, modified: bootEpochSec, permissions: "drwxrwxrwt" }
      ]);
    }
    if (/^\/adb-shell\/[^/]+\/status$/.test(p)) return jsonRes({ running: true, started_at: bootEpochSec * 1000 });
    if (/^\/workspace\/[^/]+\/files$/.test(p)) {
      return jsonRes([
        { name: "adb-pull", path: "adb-pull", is_dir: true, size: 4096, modified: bootEpochSec },
        { name: "screenshots", path: "screenshots", is_dir: true, size: 4096, modified: bootEpochSec },
        { name: "AGENT.md", path: "AGENT.md", is_dir: false, size: 3240, modified: bootEpochSec }
      ]);
    }
    if (/^\/workspace\/[^/]+\/files\/text$/.test(p)) {
      return jsonRes({ content: "# V8xx EVB Device Context\n- device_id: v8xx-evb-01\n- serial: /dev/ttyACM0 (Linux), /dev/ttyACM1 (RTOS)\n- adb: 20080411\n" });
    }

    // Nexus
    if (p === "/nexus/status") {
      return jsonRes({ enabled: true, state: "running", protocol: "anthropic_messages", model: "default-reasoning-model", active_sessions: mockState.nexusSessions.length, enabled_channels: 1 });
    }
    if (p === "/nexus/config") return jsonRes(mockState.settings.nexus);
    if (p === "/nexus/sessions" && method === "GET") return jsonRes(mockState.nexusSessions);
    if (p === "/nexus/sessions" && method === "POST") {
      const s = { id: "nx-sess-" + Date.now(), title: "新对话", channel: null, created_at: nowMs(), updated_at: nowMs(), message_count: 0 };
      mockState.nexusSessions.unshift(s);
      mockState.nexusMessages[s.id] = [];
      return jsonRes(s);
    }
    const nxMsgMatch = p.match(/^\/nexus\/sessions\/([^/]+)\/messages$/);
    if (nxMsgMatch && method === "GET") {
      const list = mockState.nexusMessages[nxMsgMatch[1]] || [];
      return jsonRes({ messages: list, next_before: null, has_more: false, total: list.length });
    }
    const nxStreamMatch = p.match(/^\/nexus\/sessions\/([^/]+)\/messages\/stream$/);
    if (nxStreamMatch && method === "POST") {
      return buildNexusStreamResponse(nxStreamMatch[1], (body && body.content) || "");
    }

    // System, MCP Audit, Plugins, Gateway, Tunnels, Terminal
    if (p === "/audit/mcp/logs") {
      if (method === "DELETE") {
        mockState.auditLogs = [];
        return jsonRes({ status: "ok", deleted: 0 });
      }
      return jsonRes(mockState.auditLogs);
    }
    if (p === "/plugins") return jsonRes([]);
    if (p === "/plugins/directory") return jsonRes({ directory: "~/.thunder-workbench/plugins" });
    if (p === "/gateway") return jsonRes({ enabled: true, tokens: ["twg-demo-token-xxxx"] });
    if (p === "/ssh-tunnel/status") {
      return jsonRes([{ id: "tun-build", name: "build-server", enabled: true, running: true, connected: true, connected_at: bootEpochSec * 1000, last_error: null, last_error_kind: null }]);
    }
    if (p === "/system/deleted-workspaces") return jsonRes([]);
    if (p === "/host/info") {
      return jsonRes({ os_type: "linux", os_family: "unix", arch: "x86_64", path_separator: "/", current_dir: "/mnt/build", data_dir: "/home/dev/.thunder-workbench", workspace_dir: "/home/dev/.thunder-workbench/workspace", temp_dir: "/tmp", home_dir: "/home/dev" });
    }
    if (p === "/host/files") {
      return jsonRes([
        { name: "v8xx_linux_evb_uart0_nor.img", path: "/mnt/build/v8xx_linux_evb_uart0_nor.img", is_dir: false, size: 18650112, modified: bootEpochSec, permissions: "-rw-r--r--" },
        { name: "symbols", path: "/mnt/build/symbols", is_dir: true, size: 4096, modified: bootEpochSec, permissions: "drwxr-xr-x" }
      ]);
    }
    if (p === "/terminal" && method === "POST") return jsonRes({ session_id: "term-" + Date.now() });
    if (p.startsWith("/terminal/") && method === "DELETE") return jsonRes({ status: "ok" });
    if (p === "/cameras") return jsonRes({ cameras: [], available: [] });

    // Safe default for any other /api/* POST/PUT/DELETE/GET
    return jsonRes({ status: "ok" });
  };

  /* 10. Parent Landing Page <-> Real ThunderWorkbench Live Bridge */
  const portStreamQueues = new Map(); // portPath -> { items: Array<{text, sent, delayMs}>, timer: number | null }
  function clearPortStreamTimers(portPath) {
    const entry = portStreamQueues.get(portPath);
    if (!entry) return;
    if (entry.timer !== null) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    entry.items.length = 0;
  }

  function drainPortQueue(portPath) {
    const entry = portStreamQueues.get(portPath);
    if (!entry || entry.timer !== null || entry.items.length === 0) return;

    const next = entry.items.shift();
    pushSerialLine(portPath, next.text, !!next.sent);

    if (entry.items.length > 0) {
      entry.timer = setTimeout(() => {
        entry.timer = null;
        drainPortQueue(portPath);
      }, next.delayMs);
    }
  }

  window.addEventListener("message", function (event) {
    const msg = event.data;
    if (!msg || typeof msg !== "object" || !msg.type) return;

    if (msg.type === "tw:serial-reset") {
      const portPath = msg.portPath || "/dev/ttyACM0";
      clearPortStreamTimers(portPath);
      clearAndReplaySerial(portPath, msg.lines || []);
    } else if (msg.type === "tw:serial-append") {
      const portPath = msg.portPath || "/dev/ttyACM0";
      const lines = msg.lines || [];
      const stagger = Number(msg.staggerMs) || 0;
      if (stagger > 0 && lines.length > 0) {
        if (!portStreamQueues.has(portPath)) {
          portStreamQueues.set(portPath, { items: [], timer: null });
        }
        const entry = portStreamQueues.get(portPath);
        lines.forEach((line) => {
          entry.items.push({ text: line.text, sent: !!line.sent, delayMs: stagger });
        });
        drainPortQueue(portPath);
      } else {
        lines.forEach((line) => {
          pushSerialLine(portPath, line.text, !!line.sent);
        });
      }
    } else if (msg.type === "tw:power-state") {
      const devId = msg.deviceId || "v8xx-evb-01";
      mockState.powerState[devId] = msg.state;
      emitSse({ type: "power_changed", device_id: devId, state: msg.state });
    } else if (msg.type === "tw:record-mcp") {
      mockState.auditLogs.unshift({
        id: Date.now(),
        timestamp_ms: nowMs(),
        operation: msg.tool,
        source: "mcp",
        params_json: JSON.stringify(msg.args || {}),
        result_json: JSON.stringify({ summary: msg.resultText || "ok" }),
        success: true,
        error: null,
        duration_ms: msg.elapsedMs || 15
      });
      if (mockState.auditLogs.length > 50) mockState.auditLogs.pop();
    } else if (msg.type === "tw:navigate") {
      // Trigger React Router navigation smoothly if requested
      try {
        window.history.pushState(null, "", msg.path);
        window.dispatchEvent(new PopStateEvent("popstate"));
      } catch (_) {}
    }
  });

  // Fallback readiness signal when iframe loads on non-serial routes
  window.addEventListener("load", function () {
    setTimeout(() => {
      notifyParent({ type: "tw:ready", route: window.location.pathname });
    }, 180);
  });
})();

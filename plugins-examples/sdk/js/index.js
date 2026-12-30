/**
 * @thunder-workbench/plugin-sdk
 * Self-bootstrapping ESM wrapper around the ThunderWorkbench v2 Host Bridge.
 * Works both in production (/api/plugins/{id}/ui/*) and in external HMR dev servers (e.g. Vite localhost:5174).
 */

function bootstrapWindowTw() {
  if (typeof window === "undefined") {
    return null;
  }
  if (window.tw) {
    return window.tw;
  }

  let seq = 0;
  let initialized = false;
  let pluginMeta = {
    pluginId: "",
    instanceId: "",
    surface: "panel",
    panelId: null,
    panelMode: "dock-right",
    capabilities: [],
    apiBasePath: "",
    backendProxyBaseUrl: "",
    wsProxyBaseUrl: "",
  };
  let currentContext = {
    theme: "dark",
    accent: "blue",
    language: "zh-CN",
    cssVariables: {},
    deviceId: null,
    device: null,
    portPath: null,
    routePath: "/",
  };

  const pendingRequests = new Map();
  const contextListeners = new Set();
  const eventListeners = new Map();
  const serialSubscribers = new Map();
  let readyResolvers = [];

  function decodeBase64Bytes(base64) {
    try {
      const bin = atob(base64 || "");
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      return bytes;
    } catch {
      return new Uint8Array(0);
    }
  }

  function applyThemeAndVariables(ctx) {
    if (!ctx || typeof document === "undefined") return;
    const root = document.documentElement;
    const theme = ctx.theme === "light" ? "light" : "dark";
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    if (ctx.accent) root.dataset.accent = ctx.accent;
    if (ctx.cssVariables && typeof ctx.cssVariables === "object") {
      for (const [k, v] of Object.entries(ctx.cssVariables)) {
        if (k.startsWith("--") && typeof v === "string") {
          root.style.setProperty(k, v);
        }
      }
    }
  }

  function postToHost(message) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(message, "*");
    }
  }

  function emitEvent(eventName, payload) {
    const set = eventListeners.get(eventName);
    if (set) {
      for (const fn of Array.from(set)) {
        try {
          fn(payload);
        } catch (err) {
          console.error("[tw-sdk]", err);
        }
      }
    }
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data || typeof event.data !== "object") return;
    const data = event.data;
    if (data.type === "plugin:ping") {
      postToHost({ type: "plugin:ready", protocolVersion: 2 });
      return;
    }
    if (data.type === "plugin:init") {
      pluginMeta = {
        pluginId: data.pluginId || "",
        instanceId: data.instanceId || "",
        surface: data.surface || "panel",
        panelId: data.panelId ?? null,
        panelMode: data.panelMode || "dock-right",
        capabilities: Array.isArray(data.capabilities) ? data.capabilities : [],
        apiBasePath: data.apiBasePath || "",
        backendProxyBaseUrl: data.backendProxyBaseUrl || "",
        wsProxyBaseUrl: data.wsProxyBaseUrl || "",
      };
      if (data.context) {
        currentContext = { ...currentContext, ...data.context };
        applyThemeAndVariables(currentContext);
      }
      const wasInit = initialized;
      initialized = true;
      const resolvers = readyResolvers;
      readyResolvers = [];
      for (const r of resolvers) r(currentContext);
      if (wasInit) {
        for (const fn of Array.from(contextListeners)) fn(currentContext);
      }
      return;
    }
    if (data.type === "plugin:context") {
      if (data.panelMode) pluginMeta.panelMode = data.panelMode;
      if (data.context) {
        currentContext = { ...currentContext, ...data.context };
        applyThemeAndVariables(currentContext);
        for (const fn of Array.from(contextListeners)) fn(currentContext);
      }
      return;
    }
    if (data.type === "plugin:response" && typeof data.requestId === "string") {
      const entry = pendingRequests.get(data.requestId);
      if (!entry) return;
      pendingRequests.delete(data.requestId);
      window.clearTimeout(entry.timer);
      if (data.ok) entry.resolve(data.result);
      else entry.reject(new Error(data.error || "Host request failed"));
      return;
    }
    if (data.type === "plugin:event" && typeof data.event === "string") {
      const payload = data.payload !== undefined ? data.payload : data;
      if (data.event === "serial.data" && payload?.portPath) {
        const bytes = decodeBase64Bytes(payload.dataBase64);
        const text =
          typeof payload.text === "string"
            ? payload.text
            : new TextDecoder("utf-8", { fatal: false }).decode(bytes);
        const enriched = { ...payload, bytes, text };
        const subs = serialSubscribers.get(payload.portPath);
        if (subs) {
          for (const fn of Array.from(subs)) fn(enriched);
        }
        emitEvent("serial.data", enriched);
        return;
      }
      emitEvent(data.event, payload);
    }
  });

  window.addEventListener("pointerdown", () => postToHost({ type: "plugin:focus" }), {
    passive: true,
  });

  function request(method, payload = {}, timeoutMs = 30000) {
    seq += 1;
    const requestId = `tw_${Date.now()}_${seq}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        pendingRequests.delete(requestId);
        reject(new Error(`Host request timed out: ${method}`));
      }, timeoutMs);
      pendingRequests.set(requestId, { resolve, reject, timer });
      postToHost({ type: "plugin:request", requestId, method, payload });
    });
  }

  function ready() {
    if (initialized) return Promise.resolve(currentContext);
    postToHost({ type: "plugin:ready", protocolVersion: 2 });
    return new Promise((resolve) => readyResolvers.push(resolve));
  }

  function resolveDeviceId(explicit) {
    const id = explicit || currentContext.deviceId;
    if (!id) throw new Error("No active device selected");
    return id;
  }

  function resolveBackendUrl(path) {
    const norm = path.startsWith("/") ? path : `/${path}`;
    if (pluginMeta.backendProxyBaseUrl) {
      return `${pluginMeta.backendProxyBaseUrl.replace(/\/$/, "")}${norm}`;
    }
    return `/api/plugins/${encodeURIComponent(pluginMeta.pluginId)}/backend${norm}`;
  }

  function resolveWsUrl(path) {
    const norm = path.startsWith("/") ? path : `/${path}`;
    if (pluginMeta.wsProxyBaseUrl) {
      return `${pluginMeta.wsProxyBaseUrl.replace(/\/$/, "")}${norm}`;
    }
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/api/plugins/${encodeURIComponent(pluginMeta.pluginId)}/ws${norm}`;
  }

  const client = {
    version: "2.0.0",
    ready,
    request,
    onContextChange(cb) {
      contextListeners.add(cb);
      return () => contextListeners.delete(cb);
    },
    onEvent(name, cb) {
      let set = eventListeners.get(name);
      if (!set) {
        set = new Set();
        eventListeners.set(name, set);
      }
      set.add(cb);
      return () => set.delete(cb);
    },
    get meta() {
      return { ...pluginMeta };
    },
    get context() {
      return { ...currentContext };
    },
    invoke: (method, params = {}) => request("actuator.invoke", { method, params }),
    listMethods: () => request("actuator.listMethods", {}),
    devices: {
      list: () => request("actuator.invoke", { method: "get_devices", params: {} }),
      getStatus: (id) =>
        request("actuator.invoke", {
          method: "get_device_status",
          params: { device_id: resolveDeviceId(id) },
        }),
      getConfig: (id) =>
        request("actuator.invoke", {
          method: "get_device_config",
          params: { device_id: resolveDeviceId(id) },
        }),
    },
    power: {
      status: (id, relay = "power_relay") =>
        request("actuator.invoke", {
          method: "power_status",
          params: { device_id: resolveDeviceId(id), relay },
        }),
      on: (id, relay = "power_relay") =>
        request("actuator.invoke", {
          method: "power_control",
          params: { device_id: resolveDeviceId(id), relay, action: "on" },
        }),
      off: (id, relay = "power_relay") =>
        request("actuator.invoke", {
          method: "power_control",
          params: { device_id: resolveDeviceId(id), relay, action: "off" },
        }),
      cycle: (id, delayMs = 1000, relay = "power_relay") =>
        request("actuator.invoke", {
          method: "power_control",
          params: {
            device_id: resolveDeviceId(id),
            relay,
            action: "cycle",
            delay_ms: delayMs,
          },
        }),
    },
    adb: {
      shell: (command, id) =>
        request("actuator.invoke", {
          method: "adb_command",
          params: { device_id: resolveDeviceId(id), command },
        }),
    },
    serial: {
      listPorts: () => request("serial.listPorts", {}),
      getHistory: (portPath) =>
        request("serial.getHistory", { portPath: portPath || currentContext.portPath }),
      write(portOrData, maybeData) {
        const portPath = maybeData !== undefined ? portOrData : currentContext.portPath;
        const data = maybeData !== undefined ? maybeData : portOrData;
        if (!portPath) return Promise.reject(new Error("No serial port active"));
        return request("serial.write", { portPath, data });
      },
      async subscribe(portOrCb, maybeCb) {
        const targetPort = typeof portOrCb === "function" ? currentContext.portPath : portOrCb;
        const handler = typeof portOrCb === "function" ? portOrCb : maybeCb;
        if (!targetPort || typeof handler !== "function") {
          throw new Error("serial.subscribe requires portPath and callback");
        }
        let set = serialSubscribers.get(targetPort);
        const first = !set || set.size === 0;
        if (!set) {
          set = new Set();
          serialSubscribers.set(targetPort, set);
        }
        set.add(handler);
        if (first) await request("serial.subscribe", { portPath: targetPort });
        return () => {
          const cur = serialSubscribers.get(targetPort);
          if (!cur) return;
          cur.delete(handler);
          if (cur.size === 0) {
            serialSubscribers.delete(targetPort);
            request("serial.unsubscribe", { portPath: targetPort }).catch(() => undefined);
          }
        };
      },
    },
    terminal: {
      create: () => request("terminal.create", {}),
      write: (sessionId, data) => request("terminal.write", { sessionId, data }),
      resize: (sessionId, cols, rows) => request("terminal.resize", { sessionId, cols, rows }),
      close: (sessionId) => request("terminal.close", { sessionId }),
    },
    storage: {
      getAll: () => request("storage.getAll", {}),
      get: (key, fallback = null) =>
        request("storage.get", { key }).then((v) => (v === null || v === undefined ? fallback : v)),
      set: (key, value) => request("storage.set", { key, value }),
      delete: (key) => request("storage.delete", { key }),
      clear: () => request("storage.clear", {}),
    },
    panel: {
      setTitle: (title) => request("panel.setTitle", { title }),
      setBadge: (badge) => request("panel.setBadge", { badge }),
      setMode: (mode) => request("panel.setMode", { mode }),
      resize: (width, height) => request("panel.resize", { width, height }),
      minimize: () => request("panel.minimize", {}),
      restore: () => request("panel.restore", {}),
      close: () => request("panel.close", {}),
      open: (panelId, payload = {}) => request("panel.open", { panelId, payload }),
    },
    ui: {
      toast: (message, options = {}) =>
        request("ui.toast", {
          message,
          variant: options.variant || options.type || "info",
          description: options.description,
        }),
      confirm: (options) =>
        request(
          "ui.confirm",
          typeof options === "string" ? { title: "Confirm", message: options } : options
        ),
      copyText: (text) => request("ui.copyText", { text }),
      navigate: (path) => request("ui.navigate", { path }),
    },
    backend: {
      url: resolveBackendUrl,
      wsUrl: resolveWsUrl,
      async fetch(path, init = {}) {
        await ready();
        return fetch(resolveBackendUrl(path), { cache: "no-store", ...init });
      },
      async getJson(path) {
        const res = await this.fetch(path);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        return data;
      },
      async postJson(path, body) {
        const res = await this.fetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body ?? {}),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        return data;
      },
      connectWs: (path) => new WebSocket(resolveWsUrl(path)),
    },
  };

  window.tw = client;
  postToHost({ type: "plugin:ready", protocolVersion: 2 });
  return client;
}

export const tw = bootstrapWindowTw();
export default tw;

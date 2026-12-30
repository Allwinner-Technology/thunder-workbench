export type PluginPanelMode = "floating" | "dock-right" | "dock-bottom";

export interface ThunderDevicePort {
  port_path: string;
  baud_rate: number;
  label: string;
}

export interface ThunderDevice {
  id: string;
  name: string;
  ports: ThunderDevicePort[];
  adb?: string | null;
  power_channel?: string | null;
}

export interface ThunderPluginContext {
  theme: "dark" | "light";
  accent: string;
  language: string;
  cssVariables: Record<string, string>;
  deviceId: string | null;
  device: ThunderDevice | null;
  portPath: string | null;
  routePath: string;
}

export interface ThunderPluginMeta {
  pluginId: string;
  instanceId: string;
  surface: "panel" | "page";
  panelId: string | null;
  panelMode: PluginPanelMode;
  capabilities: string[];
  apiBasePath: string;
  backendProxyBaseUrl: string;
  wsProxyBaseUrl: string;
}

export interface SerialDataEvent {
  portPath: string;
  dataBase64: string;
  bytes: Uint8Array;
  text: string;
  timestamp: number | null;
  isSent: boolean;
}

export interface SerialSelectionEvent {
  deviceId: string | null;
  portPath: string;
  selection: string;
  menuId: string;
  timestamp: number;
}

export interface ThunderClient {
  readonly version: string;
  readonly meta: ThunderPluginMeta;
  readonly context: ThunderPluginContext;

  ready(): Promise<ThunderPluginContext>;
  request<T = unknown>(method: string, payload?: Record<string, unknown>, timeoutMs?: number): Promise<T>;
  onContextChange(callback: (ctx: ThunderPluginContext) => void): () => void;
  onEvent<T = unknown>(eventName: string, callback: (payload: T) => void): () => void;

  invoke<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
  listMethods(): Promise<string[]>;

  devices: {
    list(): Promise<unknown>;
    getStatus(deviceId?: string): Promise<unknown>;
    getConfig(deviceId?: string): Promise<unknown>;
  };

  power: {
    status(deviceId?: string): Promise<unknown>;
    on(deviceId?: string): Promise<unknown>;
    off(deviceId?: string): Promise<unknown>;
  };

  adb: {
    shell(command: string, deviceId?: string): Promise<unknown>;
  };

  serial: {
    listPorts(): Promise<{
      activePortPath: string | null;
      openPorts: string[];
      devicePorts: Array<{
        deviceId: string;
        deviceName: string;
        portPath: string;
        label: string;
        baudRate: number;
        isConnected: boolean;
      }>;
    }>;
    getHistory(portPath?: string): Promise<{ portPath: string; text: string; dataBase64: string }>;
    write(data: string): Promise<{ status: string; portPath: string }>;
    write(portPath: string, data: string): Promise<{ status: string; portPath: string }>;
    subscribe(callback: (event: SerialDataEvent) => void): Promise<() => void>;
    subscribe(portPath: string, callback: (event: SerialDataEvent) => void): Promise<() => void>;
  };

  terminal: {
    create(): Promise<{ sessionId: string }>;
    write(sessionId: string, data: string): Promise<{ status: string }>;
    resize(sessionId: string, cols: number, rows: number): Promise<{ status: string }>;
    close(sessionId: string): Promise<{ status: string }>;
  };

  storage: {
    getAll(): Promise<Record<string, unknown>>;
    get<T = unknown>(key: string, fallback?: T): Promise<T>;
    set(key: string, value: unknown): Promise<{ status: string }>;
    delete(key: string): Promise<{ status: string }>;
    clear(): Promise<{ status: string }>;
  };

  panel: {
    setTitle(title: string | null): Promise<{ status: string }>;
    setBadge(badge: string | null): Promise<{ status: string }>;
    setMode(mode: PluginPanelMode): Promise<{ status: string }>;
    resize(width: number, height: number): Promise<{ status: string }>;
    minimize(): Promise<{ status: string }>;
    restore(): Promise<{ status: string }>;
    close(): Promise<{ status: string }>;
    open(panelId?: string, payload?: unknown): Promise<{ instanceId: string | null }>;
  };

  ui: {
    toast(
      message: string,
      options?: { variant?: "info" | "success" | "warning" | "error"; description?: string }
    ): Promise<{ status: string }>;
    confirm(
      options: string | { title?: string; message: string }
    ): Promise<boolean>;
    copyText(text: string): Promise<{ status: string }>;
    navigate(path: string): Promise<{ status: string }>;
  };

  backend: {
    url(path: string): string;
    wsUrl(path: string): string;
    fetch(path: string, init?: RequestInit): Promise<Response>;
    getJson<T = unknown>(path: string): Promise<T>;
    postJson<T = unknown>(path: string, body?: unknown): Promise<T>;
    connectWs(path: string): WebSocket;
  };
}

export const tw: ThunderClient;
export default tw;

declare global {
  interface Window {
    tw: ThunderClient;
  }
}

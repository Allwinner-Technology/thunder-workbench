import type { ThunderClient, ThunderPluginContext } from "./index.js";

export function useThunderContext(): {
  context: ThunderPluginContext;
  ready: boolean;
  tw: ThunderClient;
};

export function usePluginEvent<T = unknown>(
  eventName: string,
  handler: (payload: T) => void
): void;

export function usePluginStorage<T>(
  key: string,
  initialValue?: T
): [T, (nextValue: T) => Promise<void>, boolean];

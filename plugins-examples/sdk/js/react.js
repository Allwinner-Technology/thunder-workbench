import { useCallback, useEffect, useState } from "react";
import { tw } from "./index.js";

export function useThunderContext() {
  const [context, setContext] = useState(() => tw.context);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    tw.ready().then((ctx) => {
      if (active) {
        setContext(ctx);
        setReady(true);
      }
    });
    const unsub = tw.onContextChange((ctx) => {
      if (active) setContext(ctx);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  return { context, ready, tw };
}

export function usePluginEvent(eventName, handler) {
  useEffect(() => {
    if (!eventName || typeof handler !== "function") return undefined;
    return tw.onEvent(eventName, handler);
  }, [eventName, handler]);
}

export function usePluginStorage(key, initialValue = null) {
  const [value, setValue] = useState(initialValue);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    tw.storage
      .get(key, initialValue)
      .then((stored) => {
        if (active) {
          setValue(stored);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [key]);

  const save = useCallback(
    async (nextValue) => {
      setValue(nextValue);
      await tw.storage.set(key, nextValue);
    },
    [key]
  );

  return [value, save, loading];
}

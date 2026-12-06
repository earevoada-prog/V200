import type {
  AuthenticationCreds,
  SignalDataSet,
  SignalDataTypeMap,
  SignalKeyStore,
} from '@whiskeysockets/baileys';

const DEFERRED_WRITE_TYPES = new Set([
  'sender-key-memory',
  'device-list',
  'lid-mapping',
  'tctoken',
]);

const MAX_MEM_ENTRIES = 15_000;
const DEFERRED_FLUSH_DEBOUNCE_MS = 250;
const MAX_PARALLEL_DISK_WRITES = 12;

export interface WrappedMultiFileAuth {
  state: {
    creds: AuthenticationCreds;
    keys: SignalKeyStore;
  };
  saveCreds: () => Promise<void>;
  flush: () => Promise<void>;
  dispose: () => void;
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  const effectiveLimit = Math.min(limit, items.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: effectiveLimit }, async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        await worker(items[index]);
      }
    }),
  );
}

export function wrapFastMultiFileAuthState(base: {
  state: { creds: AuthenticationCreds; keys: SignalKeyStore };
  saveCreds: () => Promise<void>;
}): WrappedMultiFileAuth {
  const baseKeys = base.state.keys;
  // null sentinel means confirmed absent on disk, eliminating repeated ENOENT lookups
  const memCache = new Map<string, unknown | null>();
  const deferredWrites = new Map<string, { type: string; id: string; value: unknown }>();
  const inFlightByKey = new Map<string, Promise<void>>();
  let deferredTimer: NodeJS.Timeout | null = null;
  let flushPromise: Promise<void> | null = null;
  let flushRequestedAgain = false;
  let credsInFlight: Promise<void> | null = null;
  let credsQueued = false;
  let disposed = false;

  const makeKey = (type: string, id: string): string => `${type}\0${id}`;

  const setMem = (key: string, value: unknown | null): void => {
    if (memCache.has(key)) {
      memCache.delete(key);
    } else if (memCache.size >= MAX_MEM_ENTRIES) {
      const oldestKey = memCache.keys().next().value;
      if (oldestKey !== undefined) {
        memCache.delete(oldestKey);
      }
    }
    memCache.set(key, value);
  };

  const persistSingleEntry = (type: string, id: string, value: unknown): Promise<void> => {
    const key = makeKey(type, id);
    const prev = inFlightByKey.get(key) ?? Promise.resolve();
    const next = prev
      .catch(() => undefined)
      .then(async () => {
        if (disposed) return;
        const singleSet = { [type]: { [id]: value } } as unknown as SignalDataSet;
        await baseKeys.set(singleSet);
      })
      .finally(() => {
        if (inFlightByKey.get(key) === next) {
          inFlightByKey.delete(key);
        }
      });
    inFlightByKey.set(key, next);
    return next;
  };

  const flushDeferredWrites = async (): Promise<void> => {
    if (deferredTimer) {
      clearTimeout(deferredTimer);
      deferredTimer = null;
    }
    if (flushPromise) {
      flushRequestedAgain = true;
      return flushPromise;
    }

    flushPromise = (async () => {
      do {
        flushRequestedAgain = false;
        if (disposed || deferredWrites.size === 0) break;
        const snapshot = Array.from(deferredWrites.entries());
        for (const [k] of snapshot) {
          deferredWrites.delete(k);
        }
        await runWithConcurrency(snapshot, MAX_PARALLEL_DISK_WRITES, async ([, entry]) => {
          try {
            await persistSingleEntry(entry.type, entry.id, entry.value);
          } catch {
            // Best-effort for regenerable cache namespaces
          }
        });
      } while (!disposed && (flushRequestedAgain || deferredWrites.size > 0));
    })().finally(() => {
      flushPromise = null;
    });

    return flushPromise;
  };

  const scheduleDeferredFlush = (): void => {
    if (disposed) return;
    if (deferredWrites.size >= 250) {
      void flushDeferredWrites();
      return;
    }
    if (deferredTimer) return;
    deferredTimer = setTimeout(() => {
      deferredTimer = null;
      void flushDeferredWrites();
    }, DEFERRED_FLUSH_DEBOUNCE_MS);
    deferredTimer.unref?.();
  };

  const wrappedKeys: SignalKeyStore = {
    get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
      const result: Record<string, unknown> = {};
      const missingIds: string[] = [];

      for (const id of ids) {
        const key = makeKey(type, id);
        if (memCache.has(key)) {
          const cachedVal = memCache.get(key);
          // LRU bump
          memCache.delete(key);
          memCache.set(key, cachedVal);
          if (cachedVal !== null && cachedVal !== undefined) {
            result[id] = cachedVal;
          }
        } else {
          missingIds.push(id);
        }
      }

      if (missingIds.length > 0) {
        const fetched = await baseKeys.get(type, missingIds);
        for (const id of missingIds) {
          const key = makeKey(type, id);
          if (memCache.has(key)) {
            const freshVal = memCache.get(key);
            if (freshVal !== null && freshVal !== undefined) {
              result[id] = freshVal;
            }
            continue;
          }
          const loaded = (fetched as Record<string, unknown>)[id];
          if (loaded !== null && loaded !== undefined) {
            setMem(key, loaded);
            result[id] = loaded;
          } else {
            setMem(key, null);
          }
        }
      }

      return result as { [id: string]: SignalDataTypeMap[T] };
    },

    set: async (data) => {
      const durableWrites: Array<{ type: string; id: string; value: unknown }> = [];

      for (const category of Object.keys(data)) {
        const bucket = data[category as keyof SignalDataSet];
        if (!bucket || typeof bucket !== 'object') continue;
        const isDeferred = DEFERRED_WRITE_TYPES.has(category);

        for (const id of Object.keys(bucket)) {
          const value = (bucket as Record<string, unknown>)[id];
          const key = makeKey(category, id);

          if (isDeferred) {
            setMem(key, value === undefined ? null : value);
            deferredWrites.set(key, {
              type: category,
              id,
              value: value === undefined ? null : value,
            });
          } else {
            durableWrites.push({
              type: category,
              id,
              value: value === undefined ? null : value,
            });
          }
        }
      }

      if (deferredWrites.size > 0) {
        scheduleDeferredFlush();
      }

      if (durableWrites.length > 0) {
        await runWithConcurrency(durableWrites, MAX_PARALLEL_DISK_WRITES, async (entry) => {
          await persistSingleEntry(entry.type, entry.id, entry.value);
          setMem(makeKey(entry.type, entry.id), entry.value === undefined ? null : entry.value);
        });
      }
    },

    clear: async () => {
      if (deferredTimer) {
        clearTimeout(deferredTimer);
        deferredTimer = null;
      }
      deferredWrites.clear();
      memCache.clear();
      await Promise.allSettled(Array.from(inFlightByKey.values()));
      await baseKeys.clear?.();
    },

    ...(baseKeys.list
      ? {
          list: async function* (type: keyof SignalDataSet) {
            if (DEFERRED_WRITE_TYPES.has(String(type)) && deferredWrites.size > 0) {
              await flushDeferredWrites();
            }
            for await (const entry of baseKeys.list!(type)) {
              yield entry;
            }
          },
        }
      : {}),

    ...(baseKeys.listIds
      ? {
          listIds: async function* (type: keyof SignalDataSet) {
            if (DEFERRED_WRITE_TYPES.has(String(type)) && deferredWrites.size > 0) {
              await flushDeferredWrites();
            }
            for await (const id of baseKeys.listIds!(type)) {
              yield id;
            }
          },
        }
      : {}),
  };

  const coalescedSaveCreds = async (): Promise<void> => {
    if (disposed) return;
    if (credsInFlight) {
      credsQueued = true;
      return credsInFlight;
    }

    credsInFlight = (async () => {
      do {
        credsQueued = false;
        if (disposed) break;
        await base.saveCreds();
      } while (!disposed && credsQueued);
    })().finally(() => {
      credsInFlight = null;
    });

    return credsInFlight;
  };

  const flush = async (): Promise<void> => {
    await flushDeferredWrites();
    if (inFlightByKey.size > 0) {
      await Promise.allSettled(Array.from(inFlightByKey.values()));
    }
    if (credsInFlight) {
      await credsInFlight.catch(() => undefined);
    }
  };

  const dispose = (): void => {
    disposed = true;
    if (deferredTimer) {
      clearTimeout(deferredTimer);
      deferredTimer = null;
    }
    deferredWrites.clear();
    memCache.clear();
  };

  return {
    state: {
      creds: base.state.creds,
      keys: wrappedKeys,
    },
    saveCreds: coalescedSaveCreds,
    flush,
    dispose,
  };
}

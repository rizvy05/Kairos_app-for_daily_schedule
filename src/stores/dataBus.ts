type Listener = () => void;

let version = 0;
let suspendDepth = 0;
let pendingEmit = false;
const listeners = new Set<Listener>();

function flush(): void {
  version += 1;
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A failing listener must not prevent others from refreshing.
    }
  });
}

/** Notifies every active query that persisted data changed so it reloads. */
export function emitDataChanged(): void {
  if (suspendDepth > 0) {
    pendingEmit = true;
    return;
  }
  flush();
}

/** Groups many repository mutations into a single refresh notification. */
export async function batchDataChanges<T>(task: () => Promise<T>): Promise<T> {
  suspendDepth += 1;
  try {
    return await task();
  } finally {
    suspendDepth -= 1;
    if (suspendDepth === 0 && pendingEmit) {
      pendingEmit = false;
      flush();
    }
  }
}

export function subscribeData(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDataVersion(): number {
  return version;
}

// Separate channel for "notification sync finished" so screens showing mirrored reminder rows can
// refresh without re-triggering a database change notification (which would loop the sync).
const syncListeners = new Set<Listener>();

export function emitSyncCompleted(): void {
  syncListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener failures.
    }
  });
}

export function subscribeSyncCompleted(listener: Listener): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

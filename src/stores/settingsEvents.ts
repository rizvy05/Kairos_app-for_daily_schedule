type Listener = () => void;

const listeners = new Set<Listener>();

/**
 * Signals that persisted settings were replaced outside the normal setters
 * (backup restore or full data reset). Providers re-read AsyncStorage.
 */
export function emitSettingsReload(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // One failing listener must not block the others.
    }
  });
}

export function subscribeSettingsReload(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

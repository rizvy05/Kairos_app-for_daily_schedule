import { useEffect } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

/**
 * Keeps the display awake while `active` is true. Uses a caller-provided tag so different
 * screens (full-screen timer, Focus Shield) can hold independent locks.
 */
export function useKeepAwakeWhile(active: boolean, tag: string): void {
  useEffect(() => {
    if (!active) return;
    void activateKeepAwakeAsync(tag).catch(() => {
      // Keep-awake is a convenience; unsupported platforms simply ignore it.
    });
    return () => {
      void deactivateKeepAwake(tag).catch(() => {
        // Lock may already be released.
      });
    };
  }, [active, tag]);
}

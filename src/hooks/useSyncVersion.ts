import { useEffect, useState } from 'react';
import { subscribeSyncCompleted } from '@/stores/dataBus';

/** Increments whenever the reminder sync finishes, so screens can re-read mirrored reminder rows. */
export function useSyncVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribeSyncCompleted(() => setVersion((v) => v + 1)), []);
  return version;
}

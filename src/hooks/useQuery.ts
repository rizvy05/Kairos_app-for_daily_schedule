import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { errorMessage } from '@/utils/id';
import { subscribeData } from '@/stores/dataBus';

export interface QueryResult<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/**
 * Loads data from the local repositories and keeps it fresh:
 * - reloads when dependencies change
 * - reloads when any mutation emits a data change
 * - reloads when the screen regains focus (covers date rollovers and tab switches)
 */
export function useQuery<T>(loader: () => Promise<T>, deps: DependencyList): QueryResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const requestId = useRef(0);
  const hasData = useRef(false);

  const run = useCallback(async (mode: 'initial' | 'silent' | 'refresh') => {
    const id = requestId.current + 1;
    requestId.current = id;
    if (mode === 'refresh') setRefreshing(true);
    else if (mode === 'initial' && !hasData.current) setLoading(true);
    try {
      const result = await loaderRef.current();
      if (requestId.current !== id) return;
      hasData.current = true;
      setData(result);
      setError(null);
    } catch (e) {
      if (requestId.current !== id) return;
      setError(errorMessage(e, 'Unable to load your data.'));
    } finally {
      if (requestId.current === id) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Reset cached data marker when dependencies change (e.g. filtered queries).
  useEffect(() => {
    hasData.current = false;
    void run('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => subscribeData(() => void run('silent')), [run]);

  useFocusEffect(
    useCallback(() => {
      void run('silent');
    }, [run]),
  );

  const refresh = useCallback(async () => {
    await run('refresh');
  }, [run]);

  return { data, loading, refreshing, error, refresh };
}

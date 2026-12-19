import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from './api';

export interface ResourceOptions<T> {
  /** Re-fetch every `pollMs` while this returns true (e.g. OCR in progress). Stops when false or unmounted. */
  pollWhile?: (data: T) => boolean;
  pollMs?: number;
}

/**
 * Loads data for the given identity (`deps`).
 * - A change of identity clears the old data and shows loading.
 * - `refresh()` and polling keep the current data on screen while re-fetching (no flicker or scroll jump),
 *   and keep it if the refresh fails.
 * - Responses that arrive after the identity changed are ignored.
 */
export function useResource<T>(load: () => Promise<T>, deps: unknown[], options: ResourceOptions<T> = {}) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);
  const identity = JSON.stringify(deps);
  const loadedIdentity = useRef<string | null>(null);
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    let active = true;
    const sameIdentity = loadedIdentity.current === identity;
    if (sameIdentity) setRefreshing(true);
    else { setLoading(true); setData(undefined); }
    setError('');
    load()
      .then(v => { if (active) { setData(v); loadedIdentity.current = identity; } })
      .catch(e => { if (active) setError(errorMessage(e)); })
      .finally(() => { if (active) { setLoading(false); setRefreshing(false); } });
    return () => { active = false; };
    // The caller supplies the resource identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, revision]);

  const { pollWhile, pollMs = 3000 } = options;
  const shouldPoll = data !== undefined && !!pollWhile?.(data);
  useEffect(() => {
    if (!shouldPoll || refreshing) return;
    const timer = setTimeout(refresh, pollMs);
    return () => clearTimeout(timer);
  }, [shouldPoll, refreshing, pollMs, refresh, data]);

  return { data, error, loading, refreshing, refresh };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  async function run(action: () => Promise<void>) {
    // A ref guards against double submission before React re-renders with busy=true.
    if (running.current) return;
    running.current = true; setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorMessage(e)); } finally { running.current = false; setBusy(false); }
  }
  return { busy, error, run, clearError: () => setError(''), setError };
}

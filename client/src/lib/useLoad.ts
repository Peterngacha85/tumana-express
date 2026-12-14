import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

const REFRESH_EVERY_MS = 20_000;

/** Loads a list and keeps it fresh while the page is visible. Old data stays on screen meanwhile. */
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const reload = useCallback(async () => {
    // Only the newest request may answer, or a slow old search could overwrite a newer one.
    const request = ++latest.current;
    try {
      const result = await api.get<T>(path);
      if (request !== latest.current) return;
      setData(result);
      setError('');
    } catch (err) {
      if (request === latest.current) setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }, [path]);

  useEffect(() => {
    const refresh = () => void (document.hidden || reload());
    void reload();
    const timer = setInterval(refresh, REFRESH_EVERY_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      latest.current++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);

  return { data, error, reload };
}

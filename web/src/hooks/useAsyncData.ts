import { useCallback, useEffect, useRef, useState } from 'react';

interface AsyncState<T> {
  data: T | undefined;
  error: string | undefined;
  isLoading: boolean;
}

/**
 * Loads remote data once per dependency change and exposes a manual reload.
 * Errors are surfaced as readable strings so screens can render them inline.
 */
export function useAsyncData<T>(
  loader: () => Promise<T>,
  deps: unknown[] = [],
): AsyncState<T> & { reload: () => void; setData: (next: T | ((prev: T | undefined) => T)) => void } {
  const [state, setState] = useState<AsyncState<T>>({
    data: undefined,
    error: undefined,
    isLoading: true,
  });
  const [reloadToken, setReloadToken] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ ...current, isLoading: true, error: undefined }));
    loaderRef
      .current()
      .then((result) => {
        if (cancelled) return;
        setState({ data: result, error: undefined, isLoading: false });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          data: undefined,
          error: error instanceof Error ? error.message : 'Something went wrong',
          isLoading: false,
        });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadToken, ...deps]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  const setData = useCallback((next: T | ((prev: T | undefined) => T)) => {
    setState((current) => ({
      data: typeof next === 'function' ? (next as (prev: T | undefined) => T)(current.data) : next,
      error: undefined,
      isLoading: false,
    }));
  }, []);

  return { ...state, reload, setData };
}

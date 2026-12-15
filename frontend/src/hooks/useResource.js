import { useCallback, useEffect, useRef, useState } from "react";

export function useResource(fetchFn, deps = [], { initial = null, pollMs = 0 } = {}) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fetchRef = useRef(fetchFn);
  fetchRef.current = fetchFn;
  const mounted = useRef(true);
  const latest = useRef(0);
  const inFlight = useRef(false);

  const load = useCallback((silent = false, skipIfBusy = false) => {
    if (skipIfBusy && inFlight.current) return Promise.resolve();
    // Answers from superseded requests (a changed range, a slow network) are ignored.
    const ticket = ++latest.current;
    inFlight.current = true;
    const current = () => mounted.current && ticket === latest.current;
    if (!silent) setLoading(true);
    return fetchRef
      .current()
      .then((result) => {
        if (current()) {
          setData(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (current()) setError(err);
      })
      .finally(() => {
        if (ticket === latest.current) inFlight.current = false;
        if (current()) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass the values that identify the request
  }, deps);

  useEffect(() => {
    mounted.current = true;
    load();
    if (pollMs <= 0)
      return () => {
        mounted.current = false;
      };

    const refresh = () => {
      if (!document.hidden) load(true, true);
    };
    const timer = setInterval(refresh, pollMs);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, pollMs]);

  return { data, loading, error, refetch: () => load(true) };
}

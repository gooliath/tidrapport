import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteMeta, getMeta, setMeta } from '../db/db';

/**
 * Formulärutkast som sparas automatiskt i IndexedDB, så att osparad text finns kvar
 * även om appen stängs eller telefonen startas om.
 */
export function useDraft<T extends object>(key: string, initial: () => T) {
  const storageKey = `draft:${key}`;
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  const dirty = useRef(false);
  const latest = useRef(value);
  latest.current = value;
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    dirty.current = false;
    getMeta<T>(storageKey)
      .then((saved) => {
        if (cancelled) return;
        if (saved && typeof saved === 'object') setValue({ ...initial(), ...saved });
        else setValue(initial());
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
    // initial avsiktligt utelämnad: ska bara användas när nyckeln byts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    if (dirty.current) {
      dirty.current = false;
      void setMeta(storageKey, latest.current).catch(() => undefined);
    }
  }, [storageKey]);

  useEffect(() => {
    const onHide = () => flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      flush();
    };
  }, [flush]);

  const update = useCallback(
    (patch: Partial<T> | ((v: T) => T)) => {
      setValue((v) => {
        const next = typeof patch === 'function' ? patch(v) : { ...v, ...patch };
        latest.current = next;
        return next;
      });
      dirty.current = true;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 350);
    },
    [flush],
  );

  const clear = useCallback(
    (next?: T) => {
      window.clearTimeout(timer.current);
      dirty.current = false;
      const v = next ?? initial();
      latest.current = v;
      setValue(v);
      void deleteMeta(storageKey).catch(() => undefined);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storageKey],
  );

  return { value, update, clear, loaded };
}

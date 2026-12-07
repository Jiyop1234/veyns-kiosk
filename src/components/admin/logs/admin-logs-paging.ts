// VEYNS Admin, Logs: the shared loader for the long lists (Step L2).
// Loads one page (50 rows) at a time and adds the next page on request, so a long history never loads in one go.
// A new search, filter or date range starts again from page one; an answer from an older search is ignored.
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type PageResult<T> = { rows: T[]; error: string };

export function usePagedLog<T extends { id: string }>(fetchPage: (offset: number) => Promise<PageResult<T>>, resetKey: string, pageSize: number) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const request = useRef(0);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const first = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError('');
    const r = await fetchRef.current(0);
    if (id !== request.current) return;
    setLoading(false);
    if (r.error) {
      setError(r.error);
      setRows([]);
      setHasMore(false);
      return;
    }
    setRows(r.rows);
    setHasMore(r.rows.length >= pageSize);
  }, [pageSize]);

  useEffect(() => {
    void first();
  }, [resetKey, first]);

  const more = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const id = request.current;
    setLoadingMore(true);
    const r = await fetchRef.current(rows.length);
    if (id !== request.current) return;
    setLoadingMore(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    setRows((prev) => {
      const seen = new Set(prev.map((p) => p.id));
      return [...prev, ...r.rows.filter((x) => !seen.has(x.id))];
    });
    setHasMore(r.rows.length >= pageSize);
  }, [loadingMore, hasMore, rows.length, pageSize]);

  return { rows, loading, loadingMore, error, hasMore, more, reload: first };
}

// The text typed in a box, delayed a little so the database is asked once the owner stops typing.
export function useDebounced(value: string, ms: number): string {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// Staff names for the people behind the rows. If the lookup fails the lists simply show no names.
export function useStaffNames(ids: string[]): Map<string, string> {
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const tried = useRef<Set<string>>(new Set());
  const key = ids.join('|');
  useEffect(() => {
    const missing = ids.filter((id) => !tried.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => tried.current.add(id));
    void (async () => {
      // The ledger and stock tables remember the SIGN-IN id of the person, which the profile keeps in auth_user_id (the profile's own id is different).
      const res = await supabase.from('profiles').select('auth_user_id,name').in('auth_user_id', missing);
      if (res.error || !res.data) return;
      setNames((prev) => {
        const next = new Map(prev);
        res.data!.forEach((p: { auth_user_id: string; name: unknown }) => {
          if (typeof p.name === 'string' && p.name.trim()) next.set(p.auth_user_id, p.name.trim());
        });
        return next;
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return names;
}

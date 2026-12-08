// VEYNS Admin, Logs: the shared loader for the long lists (Step L2).
// Loads one numbered page at a time, so a long history never loads in one go.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type PageResult<T> = { rows: T[]; total: number; error: string };

// One page at a time, with page numbers. The database is asked for exactly the rows of the page being looked at (and the total, for the page bar).
// A new search, filter, date range or page size starts again from page one; an answer from an older request is ignored.
export function usePagedList<T extends { id: string }>(fetchPage: (offset: number, limit: number) => Promise<PageResult<T>>, resetKey: string, pageSize: number) {
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef(0);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const lastReset = useRef(resetKey + '|' + pageSize);

  // Anything that changes what the list is (not the page number) goes back to page one.
  const resetNow = resetKey + '|' + pageSize;
  const effectivePage = lastReset.current === resetNow ? page : 1;

  useEffect(() => {
    if (lastReset.current !== resetNow) {
      lastReset.current = resetNow;
      setPage(1);
    }
    const id = ++request.current;
    setLoading(true);
    setError('');
    void (async () => {
      const r = await fetchRef.current((effectivePage - 1) * pageSize, pageSize);
      if (id !== request.current) return;
      setLoading(false);
      if (r.error) {
        setError(r.error);
        setRows([]);
        setTotal(0);
        return;
      }
      setRows(r.rows);
      setTotal(r.total);
      // The list got shorter while the person was on a later page: step back to the last real page.
      const last = Math.max(1, Math.ceil(r.total / pageSize));
      if (effectivePage > last) setPage(last);
    })();
  }, [resetNow, effectivePage, pageSize]);

  return { rows, total, loading, error, page: effectivePage, setPage };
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

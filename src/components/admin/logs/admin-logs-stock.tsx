// VEYNS Admin, Logs: Stock movements (Step L2). Every inventory movement (restock, usage, waste, adjust), newest first,
// with the stock before and after (movements from Step I1-1 on), the recipe it was cooked for and who did it. Read-only. One panel of the Logs page.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Boxes } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AdminLogsFilters } from './admin-logs-filters';
import { AdminLogsPager } from './admin-logs-pager';
import { AdminLogsPanel } from './admin-logs-panel';
import { dateRangeError, fmtManila, manilaDayStartIso, manilaNextDayStartIso, orFilter, searchTerm, stockTrailText, toLogStockRow } from './admin-logs-calc';
import type { LogStockRow } from './admin-logs-calc';
import { useDebounced, usePagedList, useStaffNames } from './admin-logs-paging';
import { useFitRows } from './use-fit-rows';
import type { PageResult } from './admin-logs-paging';

const COLUMNS = 'id,at,action,item_name,qty_label,ingredient_id,dish_id,created_by,stock_before,stock_after';
const HEAD_PX = 32; // table head
const ROW_PX = 62; // one movement: date, action and name, and who
const CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'Restock', label: 'Restock' },
  { id: 'Usage', label: 'Usage' },
  { id: 'Waste', label: 'Waste' },
  { id: 'Adjust', label: 'Adjust' },
];
const ACTION_CLS: Record<string, string> = {
  Restock: 'text-lime-300',
  Usage: 'text-sky-300',
  Waste: 'text-red-300',
  Adjust: 'text-amber-300',
};

export function AdminLogsStock() {
  const [chip, setChip] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const search = useDebounced(searchInput, 300);
  const term = searchTerm(search);

  // Units and recipe names, loaded once, so a row can say "1,000 → 1,500 ml" and "for sisig". Without them the rows still show.
  const [units, setUnits] = useState<Map<string, string>>(new Map());
  const [dishNames, setDishNames] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    void (async () => {
      const [items, dishes] = await Promise.all([supabase.from('inventory_items').select('id,unit'), supabase.from('inventory_dishes').select('id,name')]);
      if (!items.error && items.data) setUnits(new Map(items.data.map((i: { id: string; unit: string }) => [i.id, i.unit])));
      if (!dishes.error && dishes.data) setDishNames(new Map(dishes.data.map((d: { id: string; name: string }) => [d.id, d.name])));
    })();
  }, []);

  const fetchPage = useCallback(
    async (offset: number, limit: number): Promise<PageResult<LogStockRow>> => {
      const bad = dateRangeError(from, to);
      if (bad) return { rows: [], total: 0, error: bad };
      let q = supabase.from('inventory_movements').select(COLUMNS, { count: 'exact' }).order('at', { ascending: false }).order('id', { ascending: true });
      if (chip !== 'all') q = q.eq('action', chip);
      const start = from ? manilaDayStartIso(from) : null;
      const end = to ? manilaNextDayStartIso(to) : null;
      if (start) q = q.gte('at', start);
      if (end) q = q.lt('at', end);
      if (term) q = q.or(orFilter(['item_name', 'qty_label'], term));
      const { data, error, count } = await q.range(offset, offset + limit - 1);
      if (error) return { rows: [], total: 0, error: error.message || 'Could not load the stock movements.' };
      return { rows: (data ?? []).map((r: Record<string, unknown>) => toLogStockRow(r)), total: count ?? (data ?? []).length, error: '' };
    },
    [chip, term, from, to],
  );
  const { ref, size } = useFitRows(HEAD_PX, ROW_PX);
  const { rows, total, loading, error, page, setPage } = usePagedList(fetchPage, JSON.stringify([chip, term, from, to]), size);
  const names = useStaffNames(useMemo(() => [...new Set(rows.map((r) => r.createdBy).filter((id): id is string => !!id))], [rows]));

  return (
    <AdminLogsPanel
      index={2}
      title="Stock movements"
      hint="Every inventory movement, with the stock before and after."
      icon={<Boxes className="h-4 w-4" />}
      filters={
        <>
          <AdminLogsFilters chips={CHIPS} chip={chip} onChip={setChip} search={searchInput} onSearch={setSearchInput} searchPlaceholder="Search ingredient or quantity..." from={from} to={to} onFrom={setFrom} onTo={setTo} />
          {error && <p className="mb-2 rounded-xl bg-red-400/10 px-3 py-2 text-xs text-red-300">{error}</p>}
        </>
      }
      bodyRef={ref}
      pager={<AdminLogsPager page={page} total={total} pageSize={size} onPage={setPage} />}
    >
      <table className="w-full min-w-[520px] text-left text-xs text-zinc-200">
        <thead className="sticky top-0 z-10 bg-[#171c1a] text-[10px] uppercase tracking-wider text-zinc-400">
          <tr>
            <th className="p-2">Movement</th>
            <th className="p-2">Quantity</th>
            <th className="p-2">Stock before → after</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05]">
          {loading ? (
            <tr><td colSpan={3} className="py-8 text-center text-zinc-400">Loading...</td></tr>
          ) : rows.length === 0 ? (
            <tr><td colSpan={3} className="py-8 text-center text-zinc-400">{error ? 'Nothing to show.' : 'No stock movements match.'}</td></tr>
          ) : (
            rows.map((r) => {
              const dish = r.ingredientId && r.dishId ? dishNames.get(r.dishId) : undefined;
              const by = r.createdBy ? names.get(r.createdBy) : undefined;
              const details = [dish ? `for ${dish}` : '', by ? `by ${by}` : ''].filter(Boolean).join(' · ');
              return (
                <tr key={r.id}>
                  <td className="max-w-[260px] p-2">
                    <span className="block text-[10px] text-zinc-400">{fmtManila(r.at)}</span>
                    <span className="block truncate font-bold text-white" title={r.item}>
                      <span className={`mr-1.5 ${ACTION_CLS[r.action] ?? 'text-zinc-300'}`}>{r.action}</span>
                      {r.item}
                    </span>
                    {details && <span className="block truncate text-[10px] text-zinc-400">{details}</span>}
                  </td>
                  <td className="whitespace-nowrap p-2">{r.qtyLabel}</td>
                  <td className="whitespace-nowrap p-2 text-zinc-300">{stockTrailText(r.stockBefore, r.stockAfter, r.ingredientId ? units.get(r.ingredientId) ?? '' : '') || <span className="text-zinc-600">not recorded</span>}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </AdminLogsPanel>
  );
}

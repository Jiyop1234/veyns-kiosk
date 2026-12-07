// VEYNS Admin, Logs: Stock movements (Step L2). Every inventory movement (restock, usage, waste, adjust), newest first,
// with the stock before and after (movements from Step I1-1 on), the recipe it was cooked for and who did it. Read-only.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { AdminLogsFilters, LoadMore } from './admin-logs-filters';
import { LOG_PAGE_SIZE, dateRangeError, fmtManila, manilaDayStartIso, manilaNextDayStartIso, orFilter, searchTerm, stockTrailText, toLogStockRow } from './admin-logs-calc';
import type { LogStockRow } from './admin-logs-calc';
import { useDebounced, usePagedLog, useStaffNames } from './admin-logs-paging';
import type { PageResult } from './admin-logs-paging';

const COLUMNS = 'id,at,action,item_name,qty_label,ingredient_id,dish_id,created_by,stock_before,stock_after';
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
    async (offset: number): Promise<PageResult<LogStockRow>> => {
      const bad = dateRangeError(from, to);
      if (bad) return { rows: [], error: bad };
      let q = supabase.from('inventory_movements').select(COLUMNS).order('at', { ascending: false }).order('id', { ascending: true });
      if (chip !== 'all') q = q.eq('action', chip);
      const start = from ? manilaDayStartIso(from) : null;
      const end = to ? manilaNextDayStartIso(to) : null;
      if (start) q = q.gte('at', start);
      if (end) q = q.lt('at', end);
      if (term) q = q.or(orFilter(['item_name', 'qty_label'], term));
      const { data, error } = await q.range(offset, offset + LOG_PAGE_SIZE - 1);
      if (error) return { rows: [], error: error.message || 'Could not load the stock movements.' };
      return { rows: (data ?? []).map((r: Record<string, unknown>) => toLogStockRow(r)), error: '' };
    },
    [chip, term, from, to],
  );
  const { rows, loading, loadingMore, error, hasMore, more } = usePagedLog(fetchPage, JSON.stringify([chip, term, from, to]), LOG_PAGE_SIZE);
  const names = useStaffNames(useMemo(() => [...new Set(rows.map((r) => r.createdBy).filter((id): id is string => !!id))], [rows]));

  return (
    <section>
      <AdminLogsFilters chips={CHIPS} chip={chip} onChip={setChip} search={searchInput} onSearch={setSearchInput} searchPlaceholder="Search ingredient or quantity..." from={from} to={to} onFrom={setFrom} onTo={setTo} />
      {error && <p className="mb-2 rounded-xl bg-red-400/10 px-3 py-2 text-xs text-red-300">{error}</p>}
      <div className="overflow-x-auto rounded-2xl bg-white/[0.04]">
        <table className="w-full min-w-[760px] text-left text-xs text-zinc-200">
          <thead className="bg-[#171c1a] text-[10px] uppercase tracking-wider text-zinc-400">
            <tr>
              <th className="p-2.5">When</th>
              <th className="p-2.5">Action</th>
              <th className="p-2.5">Ingredient</th>
              <th className="p-2.5">Quantity</th>
              <th className="p-2.5">Stock before → after</th>
              <th className="p-2.5">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {loading ? (
              <tr><td colSpan={6} className="py-8 text-center text-zinc-400">Loading...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-zinc-400">{error ? 'Nothing to show.' : 'No stock movements match.'}</td></tr>
            ) : (
              rows.map((r) => {
                const dish = r.ingredientId && r.dishId ? dishNames.get(r.dishId) : undefined;
                const by = r.createdBy ? names.get(r.createdBy) : undefined;
                const details = [dish ? `for ${dish}` : '', by ? `by ${by}` : ''].filter(Boolean).join(' · ');
                return (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap p-2.5 text-zinc-300">{fmtManila(r.at)}</td>
                    <td className={`p-2.5 font-bold ${ACTION_CLS[r.action] ?? 'text-zinc-300'}`}>{r.action}</td>
                    <td className="max-w-[240px] truncate p-2.5 font-bold text-white" title={r.item}>{r.item}</td>
                    <td className="whitespace-nowrap p-2.5">{r.qtyLabel}</td>
                    <td className="whitespace-nowrap p-2.5 text-zinc-300">{stockTrailText(r.stockBefore, r.stockAfter, r.ingredientId ? units.get(r.ingredientId) ?? '' : '') || <span className="text-zinc-600">not recorded</span>}</td>
                    <td className="p-2.5 text-[10px] text-zinc-400">{details || '–'}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {!loading && rows.length > 0 && <LoadMore hasMore={hasMore} loadingMore={loadingMore} shown={rows.length} onMore={() => void more()} />}
    </section>
  );
}

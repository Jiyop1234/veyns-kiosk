// VEYNS Admin, Logs: Ledger history (Step L2). Every ledger entry, newest first: what was added, what was deducted,
// and the entries that were voided (kept here for the record; the Ledger screen hides them). Read-only. One panel of the Logs page.
import { useCallback, useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { LEDGER_CATEGORY_CLASS, LEDGER_FALLBACK_CATEGORY_CLASS } from '@/components/admin/ledger/admin-ledger-types';
import { AdminLogsFilters } from './admin-logs-filters';
import { AdminLogsPager } from './admin-logs-pager';
import { AdminLogsPanel } from './admin-logs-panel';
import { dateRangeError, fmtManila, ledgerActorIds, ledgerKindLabel, ledgerSign, ledgerStatus, manilaDayStartIso, manilaNextDayStartIso, orFilter, pesoFromCentavos, searchTerm, toLogLedgerRow } from './admin-logs-calc';
import type { LogLedgerRow } from './admin-logs-calc';
import { useDebounced, usePagedList, useStaffNames } from './admin-logs-paging';
import { useFitRows } from './use-fit-rows';
import type { PageResult } from './admin-logs-paging';

const COLUMNS = 'id,kind,occurred_at,description,category,amount_centavos,notes,created_by,created_at,updated_by,updated_at,voided_by,voided_at';
const HEAD_PX = 32; // table head
const ROW_PX = 78; // one entry: date, description, chips, and sometimes a note
const CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'income', label: 'Added' },
  { id: 'expense', label: 'Deducted' },
  { id: 'voided', label: 'Voided' },
];

export function AdminLogsLedger() {
  const [chip, setChip] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const search = useDebounced(searchInput, 300);
  const term = searchTerm(search);

  const fetchPage = useCallback(
    async (offset: number, limit: number): Promise<PageResult<LogLedgerRow>> => {
      const bad = dateRangeError(from, to);
      if (bad) return { rows: [], total: 0, error: bad };
      let q = supabase.from('ledger_entries').select(COLUMNS, { count: 'exact' }).order('occurred_at', { ascending: false }).order('id', { ascending: true });
      if (chip === 'income' || chip === 'expense') q = q.eq('kind', chip);
      if (chip === 'voided') q = q.not('voided_at', 'is', null);
      const start = from ? manilaDayStartIso(from) : null;
      const end = to ? manilaNextDayStartIso(to) : null;
      if (start) q = q.gte('occurred_at', start);
      if (end) q = q.lt('occurred_at', end);
      if (term) q = q.or(orFilter(['description', 'category', 'notes'], term));
      const { data, error, count } = await q.range(offset, offset + limit - 1);
      if (error) return { rows: [], total: 0, error: error.message || 'Could not load the ledger history.' };
      return { rows: (data ?? []).map((r: Record<string, unknown>) => toLogLedgerRow(r)), total: count ?? (data ?? []).length, error: '' };
    },
    [chip, term, from, to],
  );
  const { ref, size } = useFitRows(HEAD_PX, ROW_PX);
  const { rows, total, loading, error, page, setPage } = usePagedList(fetchPage, JSON.stringify([chip, term, from, to]), size);
  const names = useStaffNames(useMemo(() => ledgerActorIds(rows), [rows]));
  const who = (id: string | null): string => (id ? names.get(id) || 'staff' : 'unknown');

  return (
    <AdminLogsPanel
      index={0}
      title="Ledger history"
      hint="What was added, what was deducted, and what was voided."
      icon={<BookOpen className="h-4 w-4" />}
      filters={
        <>
          <AdminLogsFilters chips={CHIPS} chip={chip} onChip={setChip} search={searchInput} onSearch={setSearchInput} searchPlaceholder="Search description, category, notes..." from={from} to={to} onFrom={setFrom} onTo={setTo} />
          {error && <p className="mb-2 rounded-xl bg-red-400/10 px-3 py-2 text-xs text-red-300">{error}</p>}
        </>
      }
      bodyRef={ref}
      pager={<AdminLogsPager page={page} total={total} pageSize={size} onPage={setPage} />}
    >
      <table className="w-full min-w-[520px] text-left text-xs text-zinc-200">
        <thead className="sticky top-0 z-10 bg-[#171c1a] text-[10px] uppercase tracking-wider text-zinc-400">
          <tr>
            <th className="p-2">Entry</th>
            <th className="p-2 text-right">Amount</th>
            <th className="p-2">History</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05]">
          {loading ? (
            <tr><td colSpan={3} className="py-8 text-center text-zinc-400">Loading...</td></tr>
          ) : rows.length === 0 ? (
            <tr><td colSpan={3} className="py-8 text-center text-zinc-400">{error ? 'Nothing to show.' : 'No ledger entries match.'}</td></tr>
          ) : (
            rows.map((r) => {
              const status = ledgerStatus(r);
              const added = r.kind === 'income';
              return (
                <tr key={r.id} className={status === 'voided' ? 'opacity-60' : ''}>
                  <td className="max-w-[260px] p-2">
                    <span className="block text-[10px] text-zinc-400">{fmtManila(r.occurredAt)}</span>
                    <span className={`block truncate font-bold text-white ${status === 'voided' ? 'line-through' : ''}`} title={r.description}>{r.description}</span>
                    <span className="mt-0.5 block">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${added ? 'bg-lime-400/15 text-lime-300' : 'bg-red-400/15 text-red-300'}`}>{ledgerKindLabel(r.kind)}</span>
                      <span className={`ml-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${LEDGER_CATEGORY_CLASS[r.category] ?? LEDGER_FALLBACK_CATEGORY_CLASS}`}>{r.category}</span>
                    </span>
                    {r.notes && <span className="block truncate text-[10px] text-zinc-500" title={r.notes}>{r.notes}</span>}
                  </td>
                  <td className={`whitespace-nowrap p-2 text-right font-extrabold ${added ? 'text-lime-300' : 'text-red-300'} ${status === 'voided' ? 'line-through' : ''}`}>
                    {ledgerSign(r.kind)}{pesoFromCentavos(r.amountCentavos)}
                  </td>
                  <td className="p-2 text-[10px] text-zinc-400">
                    <span className="block">Added by {who(r.createdBy)} · {fmtManila(r.createdAt)}</span>
                    {status === 'edited' && <span className="block text-amber-300">Edited by {who(r.updatedBy)} · {fmtManila(r.updatedAt)}</span>}
                    {status === 'voided' && <span className="block text-red-300">Voided by {who(r.voidedBy)} · {fmtManila(r.voidedAt)}</span>}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </AdminLogsPanel>
  );
}

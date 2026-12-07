// VEYNS Admin, Logs: Order transactions (Step L2b). A compact view of the SAME orders the Sales Analytics log and Orders & POS use
// (the dashboard already holds them, so there is nothing new to load). Newest first; History opens the same "what changed" window. Read-only.
import { useMemo, useState } from 'react';
import { History, Receipt, Search } from 'lucide-react';
import { formatPeso } from '@/lib/menu-data';
import { STATUS_LABEL } from '@/components/admin/admin-order-status';
import { AdminLogsPanel } from './admin-logs-panel';
import { fmtManila, orderLogMatches, orderLogSort, orderLogTime, orderLogTotal, searchTerm } from './admin-logs-calc';

const SHOW_STEP = 50;
const CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];
const TONE: Record<string, string> = {
  pending: 'bg-amber-400/15 text-amber-300',
  completed: 'bg-lime-400/15 text-lime-300',
  cancelled: 'bg-red-400/15 text-red-300',
  rescheduled: 'bg-sky-400/15 text-sky-300',
};

type Props = { orders: Record<string, unknown>[]; onHistory: (order: Record<string, unknown>) => void };

export function AdminLogsOrders({ orders, onHistory }: Props) {
  const [chip, setChip] = useState('all');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(SHOW_STEP);
  const term = searchTerm(search);

  const sorted = useMemo(() => orderLogSort(orders), [orders]);
  const matches = useMemo(() => sorted.filter((o) => orderLogMatches(o, chip, term)), [sorted, chip, term]);
  const visible = matches.slice(0, shown);

  const filters = (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      {CHIPS.map((c) => (
        <button key={c.id} type="button" aria-pressed={chip === c.id} onClick={() => { setChip(c.id); setShown(SHOW_STEP); }} className={`rounded-full px-3 py-1 text-[11px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 ${chip === c.id ? 'bg-lime-400 text-black' : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'}`}>{c.label}</button>
      ))}
      <div className="relative min-w-[9rem] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
        <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setShown(SHOW_STEP); }} placeholder="Search order #, name, phone..." aria-label="Search orders" className="h-8 w-full rounded-lg bg-white/[0.06] pl-8 pr-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400" />
      </div>
    </div>
  );

  return (
    <AdminLogsPanel index={1} title="Order transactions" hint="The same orders as Sales Analytics and Orders & POS." icon={<Receipt className="h-4 w-4" />} filters={filters}>
      <table className="w-full min-w-[520px] text-left text-xs text-zinc-200">
        <thead className="sticky top-0 z-10 bg-[#171c1a] text-[10px] uppercase tracking-wider text-zinc-400">
          <tr>
            <th className="p-2">Order</th>
            <th className="p-2">Total</th>
            <th className="p-2">Status</th>
            <th className="p-2 text-right">History</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05]">
          {orders.length === 0 ? (
            <tr><td colSpan={4} className="py-8 text-center text-zinc-400">No orders recorded yet.</td></tr>
          ) : visible.length === 0 ? (
            <tr><td colSpan={4} className="py-8 text-center text-zinc-400">No orders match.</td></tr>
          ) : (
            visible.map((o, idx) => {
              const status = String(o.status ?? '');
              const when = orderLogTime(o);
              const count = Array.isArray(o.items) ? o.items.length : 0;
              return (
                <tr key={String(o.id ?? idx)} className="hover:bg-white/[0.04]">
                  <td className="max-w-[240px] p-2">
                    <span className="block text-[10px] text-zinc-400">{when === null ? 'No date' : fmtManila(when)}</span>
                    <span className="block truncate font-bold text-white">
                      <span className="mr-1.5 font-extrabold text-lime-400">{String(o.orderNumber ?? '')}</span>
                      {String(o.name || o.accountNickname || 'Customer')}
                    </span>
                    <span className="block truncate text-[10px] capitalize text-zinc-400">{String(o.fulfillment ?? '')}{count ? ` · ${count} ${count === 1 ? 'item' : 'items'}` : ''}</span>
                  </td>
                  <td className="whitespace-nowrap p-2 font-extrabold text-lime-300">{formatPeso(orderLogTotal(o))}</td>
                  <td className="p-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${TONE[status] ?? 'bg-white/10 text-zinc-300'}`}>{(STATUS_LABEL as Record<string, string>)[status] ?? status}</span>
                  </td>
                  <td className="p-2 text-right">
                    <button type="button" aria-label={`See history of ${String(o.orderNumber ?? 'order')}`} title="See what changed" onClick={() => onHistory(o)} className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      {visible.length > 0 && (
        <div className="flex items-center justify-between px-2 pb-2 pt-1 text-[11px] text-zinc-500">
          <span>{visible.length} of {matches.length} shown</span>
          {matches.length > visible.length && <button type="button" onClick={() => setShown((n) => n + SHOW_STEP)} className="rounded-lg bg-white/[0.08] px-3 py-1.5 text-xs font-bold text-zinc-100 hover:bg-white/[0.16] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">Show more</button>}
        </div>
      )}
    </AdminLogsPanel>
  );
}

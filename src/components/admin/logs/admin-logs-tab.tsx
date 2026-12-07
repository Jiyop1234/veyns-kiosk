// VEYNS Admin, Logs: the Logs page (Step L2). Admin only (the dashboard only shows it to an administrator).
// One page with tabs: Ledger history, Order transactions, Stock movements. Every tab is read-only.
// The Orders tab is the SAME order log the Sales Analytics screen shows: the dashboard displays it right under these tabs
// (so there is one list, not two); this file only draws the tab bar and the Ledger / Stock lists.
import { ClipboardList } from 'lucide-react';
import { AdminLogsLedger } from './admin-logs-ledger';
import { AdminLogsStock } from './admin-logs-stock';

export type LogsSub = 'ledger' | 'orders' | 'stock';

const TABS: { id: LogsSub; label: string; hint: string }[] = [
  { id: 'ledger', label: 'Ledger', hint: 'Every ledger entry: what was added, what was deducted, and what was voided.' },
  { id: 'orders', label: 'Orders', hint: 'Every order transaction, the same list as in Sales Analytics. Use History on a row to see what changed.' },
  { id: 'stock', label: 'Stock movements', hint: 'Every inventory movement with the stock before and after.' },
];

export function AdminLogsTab({ active, sub, onSub }: { active: boolean; sub: LogsSub; onSub: (s: LogsSub) => void }) {
  if (!active) return null;
  const current = TABS.find((t) => t.id === sub) ?? TABS[0];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ClipboardList className="h-5 w-5 text-lime-400" aria-hidden="true" />
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={sub === t.id} onClick={() => onSub(t.id)} className={`rounded-xl px-4 py-2 text-xs font-extrabold focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 ${sub === t.id ? 'bg-lime-400 text-black' : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-zinc-400">{current.hint}</p>
      {sub === 'ledger' && <AdminLogsLedger />}
      {sub === 'stock' && <AdminLogsStock />}
    </div>
  );
}

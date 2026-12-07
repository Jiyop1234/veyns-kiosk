// VEYNS Admin, Logs: the filter bar shared by the Ledger and Stock movements lists (Step L2):
// chips, a search box and a from / to date (Manila days). It only collects what was typed; the lists do the asking.
import { Search, X } from 'lucide-react';

type Chip = { id: string; label: string };

type Props = {
  chips: Chip[];
  chip: string;
  onChip: (id: string) => void;
  search: string;
  onSearch: (v: string) => void;
  searchPlaceholder: string;
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
};

const field = 'h-8 rounded-lg bg-white/[0.06] px-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 [color-scheme:dark]';

export function AdminLogsFilters({ chips, chip, onChip, search, onSearch, searchPlaceholder, from, to, onFrom, onTo }: Props) {
  const filtered = !!(from || to || search);
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <button key={c.id} type="button" aria-pressed={chip === c.id} onClick={() => onChip(c.id)} className={`rounded-full px-3 py-1 text-[11px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 ${chip === c.id ? 'bg-lime-400 text-black' : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'}`}>
          {c.label}
        </button>
      ))}
      <div className="relative min-w-[9rem] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
        <input type="text" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} className={`${field} w-full pl-8`} />
      </div>
      <label className="flex items-center gap-1 text-[11px] text-zinc-400">
        From
        <input type="date" value={from} onChange={(e) => onFrom(e.target.value)} aria-label="From date" className={field} />
      </label>
      <label className="flex items-center gap-1 text-[11px] text-zinc-400">
        To
        <input type="date" value={to} onChange={(e) => onTo(e.target.value)} aria-label="To date" className={field} />
      </label>
      {filtered && (
        <button type="button" onClick={() => { onSearch(''); onFrom(''); onTo(''); }} className="flex h-8 items-center gap-1 rounded-lg bg-white/[0.08] px-2.5 text-[11px] font-bold text-zinc-200 hover:bg-white/[0.16] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">
          <X className="h-3 w-3" aria-hidden="true" />
          Clear
        </button>
      )}
    </div>
  );
}

export function LoadMore({ hasMore, loadingMore, shown, onMore }: { hasMore: boolean; loadingMore: boolean; shown: number; onMore: () => void }) {
  return (
    <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
      <span>{shown} shown{hasMore ? ' (more available)' : ''}</span>
      {hasMore && (
        <button type="button" disabled={loadingMore} onClick={onMore} className="rounded-lg bg-white/[0.08] px-3 py-1.5 text-xs font-bold text-zinc-100 hover:bg-white/[0.16] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:opacity-50">
          {loadingMore ? 'Loading...' : 'Load more'}
        </button>
      )}
    </div>
  );
}

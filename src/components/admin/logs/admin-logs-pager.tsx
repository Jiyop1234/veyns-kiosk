// VEYNS Admin, Logs: the page bar under each panel (Step L2c): "1-4 of 37", Previous, page numbers, Next.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { pageCount, pageWindow } from './admin-logs-calc';

type Props = { page: number; total: number; pageSize: number; onPage: (p: number) => void };

const btn = 'flex h-7 min-w-7 items-center justify-center rounded-lg px-2 text-[11px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:cursor-not-allowed disabled:opacity-40';

export function AdminLogsPager({ page, total, pageSize, onPage }: Props) {
  const pages = pageCount(total, pageSize);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Pages" className="mt-2 flex shrink-0 items-center justify-between gap-2 text-[11px] text-zinc-400">
      <span className="tabular-nums">{total === 0 ? 'No rows' : `${from}-${to} of ${total}`}</span>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${btn} bg-white/[0.08] text-zinc-100 hover:bg-white/[0.16]`}>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        {pageWindow(page, pages).map((n, i) =>
          n === '…' ? (
            <span key={`gap-${i}`} className="px-1 text-zinc-500" aria-hidden="true">…</span>
          ) : (
            <button key={n} type="button" aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)} className={`${btn} ${n === page ? 'bg-lime-400 text-black' : 'bg-white/[0.08] text-zinc-100 hover:bg-white/[0.16]'}`}>{n}</button>
          ),
        )}
        <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className={`${btn} bg-white/[0.08] text-zinc-100 hover:bg-white/[0.16]`}>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

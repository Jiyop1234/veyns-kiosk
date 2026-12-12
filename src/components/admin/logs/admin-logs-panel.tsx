// VEYNS Admin, Logs: the frame every Logs panel sits in (Step L2b).
// A card with a title, a one-line hint, a filter area, a body and a page bar. Nothing inside scrolls: each panel shows as many rows as fit
// and the page bar moves through the rest, so four panels fit on one screen.
// It comes in with the same fade-up as the Sales Analytics cards, one panel after the other (a clear pause between them).
import type { ReactNode, Ref } from 'react';

// Each panel waits this long after the one before it, so they arrive one by one.
export const PANEL_DELAY_MS = 220;

type Props = {
  title: string;
  hint: string;
  icon: ReactNode;
  index: number; // 0..3, sets the delay so the panels arrive one after the other
  badge?: ReactNode;
  filters?: ReactNode;
  pager?: ReactNode;
  bodyRef?: Ref<HTMLDivElement>;
  children: ReactNode;
};

export function AdminLogsPanel({ title, hint, icon, index, badge, filters, pager, bodyRef, children }: Props) {
  return (
    <section
      aria-label={title}
      className="animate-fade-up motion-reduce:animate-none flex h-[34rem] min-h-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 lg:h-auto"
      style={{ animationDelay: `${150 + index * PANEL_DELAY_MS}ms`, animationFillMode: 'both' }}
    >
      <header className="mb-2 flex shrink-0 items-start gap-2">
        <span className="mt-0.5 text-lime-400" aria-hidden="true">{icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-extrabold text-white">{title}</h2>
          <p className="text-[11px] text-zinc-400">{hint}</p>
        </div>
        {badge}
      </header>
      {filters && <div className="shrink-0">{filters}</div>}
      <div ref={bodyRef} className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden rounded-xl bg-white/[0.04]">{children}</div>
      {pager}
    </section>
  );
}

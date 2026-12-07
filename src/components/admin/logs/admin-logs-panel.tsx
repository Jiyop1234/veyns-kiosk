// VEYNS Admin, Logs: the frame every Logs panel sits in (Step L2b).
// A card with a title, a one-line hint, a filter area, and a body that scrolls on its own so four panels fit on one page.
// It comes in with the same fade-up as the Sales Analytics cards, one panel after the other, top to bottom.
import type { ReactNode } from 'react';

type Props = {
  title: string;
  hint: string;
  icon: ReactNode;
  index: number; // 0..3, sets the delay so the panels arrive one after the other
  badge?: ReactNode;
  filters?: ReactNode;
  children: ReactNode;
};

export function AdminLogsPanel({ title, hint, icon, index, badge, filters, children }: Props) {
  return (
    <section
      aria-label={title}
      className="animate-fade-up motion-reduce:animate-none flex h-[32rem] min-h-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 lg:h-[calc((100vh-12rem)/2)] lg:min-h-[24rem]"
      style={{ animationDelay: `${index * 80}ms`, animationFillMode: 'both' }}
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
      <div className="min-h-0 flex-1 overflow-auto rounded-xl bg-white/[0.04]">{children}</div>
    </section>
  );
}

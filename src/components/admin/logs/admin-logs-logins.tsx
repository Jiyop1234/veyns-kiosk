// VEYNS Admin, Logs: Login alerts (Step L2b). The panel is in place; the records arrive with Step L3
// (who signed in, who failed, sign-ups and password-reset requests). Until then it says so honestly instead of showing fake rows.
import { ShieldAlert } from 'lucide-react';
import { AdminLogsPanel } from './admin-logs-panel';

export function AdminLogsLogins() {
  return (
    <AdminLogsPanel index={3} title="Login alerts" hint="Who is signing in, and who is trying and failing." icon={<ShieldAlert className="h-4 w-4" />} badge={<span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-extrabold text-zinc-300">Coming next</span>}>
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <ShieldAlert className="h-9 w-9 text-zinc-600" aria-hidden="true" />
        <p className="max-w-xs text-xs font-bold text-zinc-200">Login records are not being collected yet.</p>
        <p className="max-w-xs text-[11px] leading-relaxed text-zinc-400">
          The next step starts recording every sign-in. Failed attempts will show in red, successful ones in green, with a count of failures in the last 24 hours.
        </p>
      </div>
    </AdminLogsPanel>
  );
}

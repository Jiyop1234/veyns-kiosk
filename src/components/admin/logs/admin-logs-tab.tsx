// VEYNS Admin, Logs: the Logs page (Steps L2 and L2b). Admin only (the dashboard only shows it to an administrator).
// Four panels on one screen: Ledger history, Order transactions, Stock movements, Login alerts. Each panel has its own filters and page numbers; nothing scrolls.
// Everything here is read-only. The Orders panel uses the orders the dashboard already holds, so it is the same list as Sales Analytics.
import { useState } from 'react';
import { AdminOrderHistoryDialog } from '@/components/admin/orders-pos/admin-order-history-dialog';
import { AdminLogsLedger } from './admin-logs-ledger';
import { AdminLogsLogins } from './admin-logs-logins';
import { AdminLogsOrders } from './admin-logs-orders';
import { AdminLogsStock } from './admin-logs-stock';

type Props = { active: boolean; orders: Record<string, unknown>[] };

export function AdminLogsTab({ active, orders }: Props) {
  const [historyOrder, setHistoryOrder] = useState<Record<string, unknown> | null>(null);
  if (!active) return null;
  return (
    <div className="lg:min-h-0 lg:flex-1">
      <div className="grid gap-4 lg:h-full lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
        <AdminLogsLedger />
        <AdminLogsOrders orders={orders} onHistory={setHistoryOrder} />
        <AdminLogsStock />
        <AdminLogsLogins />
      </div>
      {/* The window sits outside the panels, so their entrance animation can never trap it. */}
      <AdminOrderHistoryDialog order={historyOrder} onClose={() => setHistoryOrder(null)} />
    </div>
  );
}

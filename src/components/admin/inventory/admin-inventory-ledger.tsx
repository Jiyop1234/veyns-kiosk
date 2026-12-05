// VEYNS Admin, Inventory: a short panel with the latest stock movements (Step B12b), newest first, times in Manila.
import { Clock } from 'lucide-react';
import { byIdMap, ledgerTrail } from './admin-inventory-calc';
import type { Dish, Ingredient, InventoryLedgerEntry, LedgerAction } from './admin-inventory-types';

const ACTION_CLS: Record<LedgerAction, string> = {
  Restock: 'text-lime-300',
  Usage: 'text-sky-300',
  Waste: 'text-red-300',
  Adjust: 'text-amber-300',
};

const fmtDate = (ms: number): string =>
  new Date(ms).toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function AdminInventoryLedger({ entries, fill, ingredients, dishes }: { entries: InventoryLedgerEntry[]; fill: boolean; ingredients: Ingredient[]; dishes: Dish[] }) {
  const ingById = byIdMap(ingredients);
  const dishNames = new Map(dishes.map((d) => [d.id, d.name]));
  return (
    <section className={`rounded-2xl bg-white/[0.04] px-4 py-3 ${fill ? 'flex h-full min-h-0 flex-col' : ''}`}>
      <h3 className="mb-1 flex shrink-0 items-center gap-2 text-sm font-semibold text-white">
        <Clock className="h-4 w-4 text-lime-400" aria-hidden="true" />
        Recent stock movements
      </h3>
      <ul className={`text-[11px] text-zinc-300 ${fill ? 'min-h-0 flex-1 overflow-y-auto' : 'max-h-40 overflow-y-auto'}`}>
        {entries.length === 0 ? (
          <li className="py-2 text-zinc-500">No stock movements yet.</li>
        ) : (
          entries.map((e) => {
            // Second line: the stock before and after, the recipe it was cooked for, and who did it (each only when known).
            const detail = [
              ledgerTrail(e, e.ingredientId ? ingById.get(e.ingredientId) : undefined),
              e.ingredientId && e.dishId && dishNames.get(e.dishId) ? `for ${dishNames.get(e.dishId)}` : '',
              e.by ? `by ${e.by}` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <li key={e.id} className="py-0.5">
                <div className="flex items-baseline gap-2">
                  <span className="w-24 shrink-0 text-zinc-500">{fmtDate(e.at)}</span>
                  <span className={`w-14 shrink-0 font-bold ${ACTION_CLS[e.action]}`}>{e.action}</span>
                  <span className="min-w-0 flex-1 truncate font-bold text-white">{e.item}</span>
                  <span className="shrink-0">{e.qtyLabel}</span>
                </div>
                {detail && <div className="truncate pl-[10.5rem] text-[10px] text-zinc-500">{detail}</div>}
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}

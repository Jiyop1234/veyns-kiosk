// @ts-nocheck
// CartPage (Step 16D): the cart as its own page (phones: the Orders tab goes here instead of sliding a drawer in from the right).
// Same cart as the drawer (same CartProvider); Checkout opens the existing checkout dialog. Tablet and desktop still use the drawer.
import React from 'react';
import { Plus, Minus, Trash2, ShoppingCart } from 'lucide-react';
import { useCart } from '@/lib/cart';
import { formatPeso } from '@/lib/menu-data';

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400';

export function CartPage({ onCheckout, onBrowseMenu }: { onCheckout: () => void; onBrowseMenu: () => void }) {
  const { lines, setLineQty, remove, clear, count, total } = useCart();

  const handleClear = () => {
    if (window.confirm('Remove everything from your cart?')) clear();
  };

  return (
    // Step 16K: the big bottom space (room for the fixed Checkout bar) is only added when there are items, so an empty cart does not scroll.
    <section aria-label="Your cart" className={`mx-auto w-full max-w-2xl px-4 pt-4 sm:px-6 ${lines.length > 0 ? 'pb-72 md:pb-12' : 'pb-4'}`}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white">Your cart</h1>
          <p className="text-xs text-emerald-100/60">{count > 0 ? `${count} ${count === 1 ? 'item' : 'items'}` : 'Nothing here yet'}</p>
        </div>
        {lines.length > 0 && (
          <button type="button" onClick={handleClear} className={`rounded-full px-3 py-2 text-xs font-semibold text-emerald-100/70 transition-colors hover:text-red-300 cursor-pointer ${FOCUS}`}>Clear</button>
        )}
      </div>

      {lines.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 px-8 py-20 text-center">
          <div className="flex size-20 items-center justify-center rounded-full bg-[#0d2e26] text-lime-400"><ShoppingCart className="size-9" /></div>
          <h2 className="font-display text-xl font-extrabold text-white">Your cart is empty</h2>
          <p className="max-w-[16rem] text-sm text-emerald-100/60">Pick something good from the menu and it will show up here.</p>
          <button type="button" onClick={onBrowseMenu} className={`mt-2 rounded-full bg-lime-400 px-6 py-3 text-sm font-extrabold text-black transition-colors hover:bg-lime-300 cursor-pointer ${FOCUS}`}>Browse the menu</button>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {lines.map((line) => {
              const lineKey = line.lineId || line.id || line.item.id;
              const unit = line.unitPrice ?? line.item.price;
              return (
                <li key={lineKey} className="flex gap-3 rounded-3xl border border-white/10 bg-white/[0.03] p-3">
                  {line.item.image && (
                    <img src={line.item.image} alt="" className="size-20 shrink-0 rounded-2xl object-cover" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-white">{line.item.name}</h3>
                      <button type="button" onClick={() => remove(lineKey)} aria-label={`Remove ${line.item.name}`} className={`-mr-1 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-full text-emerald-100/50 transition-colors hover:bg-red-950/50 hover:text-red-300 cursor-pointer ${FOCUS}`}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    {line.customizationsSummary && <p className="mt-0.5 text-[11px] leading-snug text-lime-300/90">{line.customizationsSummary}</p>}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-0.5">
                        <button
                          type="button"
                          onClick={() => (line.qty <= 1 ? remove(lineKey) : setLineQty(lineKey, line.qty - 1))}
                          aria-label={line.qty <= 1 ? `Remove ${line.item.name}` : 'Decrease quantity'}
                          className={`flex size-8 items-center justify-center rounded-full text-emerald-100 transition-colors hover:bg-[#0d2e26] hover:text-lime-400 cursor-pointer ${FOCUS}`}
                        ><Minus className="size-3.5" /></button>
                        <span className="w-6 text-center text-sm font-bold tabular-nums text-white" aria-live="polite">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => setLineQty(lineKey, line.qty + 1)}
                          aria-label="Increase quantity"
                          className={`flex size-8 items-center justify-center rounded-full text-emerald-100 transition-colors hover:bg-[#0d2e26] hover:text-lime-400 cursor-pointer ${FOCUS}`}
                        ><Plus className="size-3.5" /></button>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-lime-400">{formatPeso(unit * line.qty)}</p>
                        {line.qty > 1 && <p className="text-[10px] text-emerald-100/50">{formatPeso(unit)} each</p>}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* On phones the total and Checkout stay fixed just above the bottom bar; from tablet width up they sit under the list. */}
          <div className="fixed inset-x-0 bottom-[5.75rem] z-20 px-3 md:static md:mt-6 md:px-0">
            <div className="space-y-3 rounded-3xl border border-emerald-900/70 bg-[#051813] p-4 shadow-2xl">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-emerald-100/80">Subtotal</span>
                <span className="font-display text-2xl font-extrabold text-white">{formatPeso(total)}</span>
              </div>
              <p className="text-[11px] text-emerald-100/50">Delivery fee and promo codes are added at checkout.</p>
              <button type="button" onClick={onCheckout} className={`w-full rounded-full bg-lime-400 py-3.5 text-sm font-extrabold text-black transition-colors hover:bg-lime-300 cursor-pointer ${FOCUS}`}>Checkout</button>
              <button type="button" onClick={onBrowseMenu} className={`w-full rounded-full py-1.5 text-xs font-semibold text-emerald-100/70 transition-colors hover:text-lime-400 cursor-pointer ${FOCUS}`}>Continue shopping</button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

// VEYNS Admin, Inventory: one dialog for the stock actions (Steps B12b, 6C-3): add stock, record waste, edit an ingredient, new ingredient.
// Amounts are typed freely: add only what you really added (half a pack is fine). No lists to choose from.
// The parent renders it only while it is open, so the fields always start from the chosen ingredient.
import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { InventoryWriteResult } from '@/lib/admin-inventory-api';
import { formatQty } from './admin-inventory-calc';
import type { Category, Ingredient, IngredientInput, Section } from './admin-inventory-types';

export type InventoryDialogState = { mode: 'restock' | 'waste' | 'edit'; id: string } | { mode: 'new' };

type Props = {
  state: InventoryDialogState;
  categories: Category[];
  ingredients: Ingredient[];
  onClose: () => void;
  onRestock: (id: string, amount: number, paid?: number) => Promise<InventoryWriteResult>;
  onWaste: (id: string, amount: number) => Promise<InventoryWriteResult>;
  onSave: (input: IngredientInput, id: string | null) => Promise<InventoryWriteResult>;
};

const num = (s: string): number => (s.trim() === '' ? NaN : Number(s));
const field = 'h-9 w-full rounded-lg bg-white/[0.08] px-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 [color-scheme:dark]';
const label = 'font-bold uppercase tracking-wider text-lime-400';

// The units the owner can pick. "Other..." lets her type her own (up to 20 characters).
export const UNIT_CHOICES = ['g', 'kg', 'ml', 'L', 'pcs', 'sachet', 'cloves', 'bag', 'pack', 'bottle', 'can', 'box'];
const OTHER = '__other__';
const digitsOnly = (s: string) => s.replace(/\D/g, '');

export function AdminInventoryDialog({ state, categories, ingredients, onClose, onRestock, onWaste, onSave }: Props) {
  const ing = state.mode === 'new' ? undefined : ingredients.find((i) => i.id === state.id);
  const [amount, setAmount] = useState('');
  const [paid, setPaid] = useState('');
  const [name, setName] = useState(ing?.name ?? '');
  const [category, setCategory] = useState<Section>(ing?.category ?? categories[0]?.name ?? '');
  const startUnit = ing?.unit ?? 'g';
  const [unitPick, setUnitPick] = useState(UNIT_CHOICES.includes(startUnit) ? startUnit : OTHER);
  const [customUnit, setCustomUnit] = useState(UNIT_CHOICES.includes(startUnit) ? '' : startUnit);
  const unit = unitPick === OTHER ? customUnit.trim() : unitPick;
  const [price, setPrice] = useState(ing ? String(ing.price) : '');
  const [packs, setPacks] = useState(ing ? String(ing.packs) : '1');
  const [bought, setBought] = useState(ing ? String(ing.amount) : '');
  const [stock, setStock] = useState('');
  const [par, setPar] = useState(ing && ing.par > 0 ? String(ing.par) : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const editing = state.mode === 'edit' || state.mode === 'new';
  const typed = num(amount);

  // Sends to the server and waits. The dialog closes only when the database accepted it; otherwise its message shows here.
  const finish = async (pending: Promise<InventoryWriteResult>) => {
    setSaving(true);
    setError('');
    const r = await pending;
    if (r.ok) onClose();
    else {
      setError(r.error);
      setSaving(false);
    }
  };

  const submit = () => {
    if (saving) return;
    if (state.mode === 'restock' || state.mode === 'waste') {
      if (!ing) return;
      if (!(typed > 0)) { setError('Type an amount greater than 0.'); return; }
      if (state.mode === 'restock') {
        const p = paid.trim() === '' ? undefined : num(paid);
        if (p !== undefined && !(p >= 0)) { setError('The amount paid must be 0 or more, or left empty.'); return; }
        void finish(onRestock(ing.id, typed, p));
      } else void finish(onWaste(ing.id, typed));
      return;
    }
    const p = num(price), k = num(packs), b = num(bought);
    // Stock now is optional: new + empty = the full amount bought; edit + empty = leave the stock as it is.
    const s = stock.trim() === '' ? (state.mode === 'new' ? b : ing?.stock ?? 0) : num(stock);
    const pr = par.trim() === '' ? 0 : num(par);
    if (!name.trim()) { setError('Type the ingredient name.'); return; }
    if (!category) { setError('Add a category first (use the Categories button), then choose it here.'); return; }
    if (!unit) { setError('Choose the unit (g, ml, pcs...) or type your own.'); return; }
    if (unit.length > 20) { setError('The unit can be up to 20 characters.'); return; }
    if (!(p >= 0)) { setError('Type the price of one pack (0 if not priced yet).'); return; }
    if (!(k > 0)) { setError('Type how many packs were bought.'); return; }
    if (!(b > 0) || !Number.isInteger(b)) { setError('Unit bought must be a whole number, like 500 or 1000.'); return; }
    if (!(s >= 0)) { setError('Type the stock on hand (0 or more).'); return; }
    if (!(pr >= 0)) { setError('The low-stock warning must be 0 or more.'); return; }
    void finish(onSave({ name, category, unit, stock: s, par: pr, price: p, packs: k, amount: b }, state.mode === 'edit' ? state.id : null));
  };

  const title = state.mode === 'new' ? 'New ingredient' : !ing ? 'Ingredient' : state.mode === 'restock' ? `Add stock: ${ing.name}` : state.mode === 'waste' ? `Record waste: ${ing.name}` : `Edit ${ing.name}`;

  return (
    <Dialog open onOpenChange={(open: boolean) => { if (!open) onClose(); }}>
      <DialogContent className={`w-full rounded-3xl bg-[#141817] p-5 text-white ${editing ? 'max-w-md' : 'max-w-sm'}`}>
        <DialogTitle className="font-display text-lg font-extrabold text-white">{title}</DialogTitle>
        <DialogDescription className="text-xs text-zinc-400">Saved to the inventory database.</DialogDescription>
        <div className="space-y-3 text-xs">
          {(state.mode === 'restock' || state.mode === 'waste') && ing && (
            <>
              <p className="rounded-lg bg-white/[0.06] px-3 py-2 text-zinc-300">
                Stock now: <strong className="text-white">{formatQty(ing.stock, ing.unit)}</strong>
                {typed > 0 && <> → <strong className="text-lime-300">{formatQty(state.mode === 'restock' ? ing.stock + typed : Math.max(0, ing.stock - typed), ing.unit)}</strong></>}
              </p>
              <label className="block space-y-1">
                <span className={label}>{state.mode === 'restock' ? 'Amount added' : 'Amount removed'} ({ing.unit})</span>
                <input type="number" min="0" step="any" autoFocus value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} placeholder={state.mode === 'restock' ? 'Only what you really added, e.g. half a pack' : ''} className={field} />
              </label>
              {state.mode === 'restock' && (
                <label className="block space-y-1">
                  <span className={label}>Total paid ₱ (optional)</span>
                  <input type="number" min="0" step="any" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="If typed, the cost per unit follows this purchase" className={field} />
                </label>
              )}
            </>
          )}
          {editing && (
            <>
              <label className="block space-y-1">
                <span className={label}>Ingredient</span>
                <input type="text" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="e.g. Pork Belly" autoFocus={state.mode === 'new'} className={field} />
              </label>
              <div className="space-y-1">
                <span className={label}>Category</span>
                <div className="flex flex-wrap gap-1.5">
                  {categories.length === 0 && <span className="text-amber-300">No categories yet. Close this and use the Categories button first.</span>}
                  {categories.map((c) => (
                    <button key={c.id} type="button" aria-pressed={category === c.name} onClick={() => setCategory(c.name)} className={`rounded-lg px-2.5 py-1 text-[11px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 ${category === c.name ? 'bg-lime-400 text-black' : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'}`}>{c.name}</button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className={label}>Price per pack ₱</span>
                  <input type="number" min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)} className={field} />
                </label>
                <label className="block space-y-1">
                  <span className={label}>Qty bought (packs)</span>
                  <input type="number" min="0" step="any" value={packs} onChange={(e) => setPacks(e.target.value)} className={field} />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className={label}>Unit bought</span>
                  <input type="text" inputMode="numeric" pattern="[0-9]*" value={bought} onChange={(e) => { setBought(digitsOnly(e.target.value)); setError(''); }} placeholder="Whole number, e.g. 1000" className={field} />
                </label>
                <label className="block space-y-1">
                  <span className={label}>Unit</span>
                  <select value={unitPick} onChange={(e) => setUnitPick(e.target.value)} className={field}>
                    {UNIT_CHOICES.map((u) => <option key={u} value={u}>{u}</option>)}
                    <option value={OTHER}>Other...</option>
                  </select>
                </label>
              </div>
              {unitPick === OTHER && (
                <input type="text" maxLength={20} value={customUnit} onChange={(e) => setCustomUnit(e.target.value)} placeholder="Type your unit, e.g. tray" aria-label="Your own unit" className={field} />
              )}
              <p className="text-zinc-500">Unit bought = the total amount in all the packs you bought, in the unit on the right (for example 2 packs of 500 g = 1000 g).</p>
              <label className="block space-y-1">
                <span className={label}>Stock now (optional)</span>
                <input type="number" min="0" step="any" value={stock} onChange={(e) => setStock(e.target.value)} placeholder={state.mode === 'new' ? 'Leave empty = everything you bought' : ing ? `Leave empty = keep ${formatQty(ing.stock, ing.unit)}` : ''} className={field} />
              </label>
              <label className="block space-y-1">
                <span className={label}>Warn me when low (optional)</span>
                <input type="number" min="0" step="any" value={par} onChange={(e) => setPar(e.target.value)} placeholder="e.g. 500" className={field} />
                <span className="block text-zinc-500">Type 500 and the ingredient shows LOW when 500 {unit || 'units'} or less is left. Leave empty for no warning.</span>
              </label>
            </>
          )}
          {error && <p className="rounded-lg bg-red-400/10 px-3 py-2 text-red-300">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-white/[0.08] py-2 text-xs font-bold text-zinc-200 hover:bg-white/[0.14] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">Cancel</button>
            <button type="button" onClick={submit} disabled={saving} className="flex-1 rounded-xl bg-lime-400 py-2 text-xs font-extrabold text-black hover:bg-lime-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

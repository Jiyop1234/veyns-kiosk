// VEYNS Admin, Inventory: the Categories manager (Step I5-1). Add, rename, delete and reorder the categories that group the
// ingredients (Marinade, Garnish, Sauce...). The database enforces the rules (unique names, no delete while ingredients use it);
// its readable message is shown here when it refuses. The list on screen is the saved one, refreshed after each change.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, Trash2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { InventoryWriteResult } from '@/lib/admin-inventory-api';
import type { Category, Ingredient } from './admin-inventory-types';

type Props = {
  categories: Category[];
  ingredients: Ingredient[];
  onClose: () => void;
  onSave: (id: string | null, name: string) => Promise<InventoryWriteResult>;
  onDelete: (id: string) => Promise<InventoryWriteResult>;
  onMove: (id: string, direction: 'up' | 'down') => Promise<InventoryWriteResult>;
};

const field = 'h-8 min-w-0 flex-1 rounded-lg bg-white/[0.08] px-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400';
const iconBtn = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:cursor-not-allowed disabled:opacity-30';

export function AdminInventoryCategories({ categories, ingredients, onClose, onSave, onDelete, onMove }: Props) {
  const [newName, setNewName] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const countOf = (name: string) => ingredients.filter((i) => i.category === name).length;

  // One change at a time. Returns true when the database accepted it.
  const run = async (pending: Promise<InventoryWriteResult>): Promise<boolean> => {
    setBusy(true);
    setError('');
    const r = await pending;
    setBusy(false);
    if (!r.ok) setError(r.error);
    return r.ok;
  };

  const add = async () => {
    if (busy || !newName.trim()) return;
    if (await run(onSave(null, newName))) setNewName('');
  };
  const rename = async (id: string) => {
    if (busy) return;
    if (await run(onSave(id, editName))) setEditId(null);
  };
  const remove = async (id: string) => {
    if (busy) return;
    await run(onDelete(id));
    setConfirmId(null);
  };

  return (
    <Dialog open onOpenChange={(open: boolean) => { if (!open) onClose(); }}>
      <DialogContent className="w-full max-w-md rounded-3xl bg-[#141817] p-5 text-white">
        <DialogTitle className="font-display text-lg font-extrabold text-white">Categories</DialogTitle>
        <DialogDescription className="text-xs text-zinc-400">
          Groups for your ingredients, like Marinade or Sauce. A category can only be deleted when no ingredient uses it.
        </DialogDescription>
        <div className="space-y-3 text-xs">
          <div className="flex gap-2">
            <input type="text" value={newName} maxLength={30} onChange={(e) => { setNewName(e.target.value); setError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') void add(); }} placeholder="New category, e.g. Drinks" aria-label="New category name" className={field} />
            <button type="button" disabled={busy || !newName.trim()} onClick={() => void add()} className="rounded-lg bg-lime-400 px-3 text-xs font-extrabold text-black hover:bg-lime-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:opacity-40">Add</button>
          </div>
          {error && <p className="rounded-lg bg-red-400/10 px-3 py-2 text-red-300">{error}</p>}
          <ul className="max-h-72 space-y-1.5 overflow-auto">
            {categories.length === 0 && <li className="py-4 text-center text-zinc-400">No categories yet. Add your first one above.</li>}
            {categories.map((c, idx) => {
              const n = countOf(c.name);
              return (
                <li key={c.id} className="rounded-lg bg-white/[0.05] px-2 py-1.5">
                  {editId === c.id ? (
                    <span className="flex items-center gap-1.5">
                      <input type="text" value={editName} maxLength={30} autoFocus onChange={(e) => { setEditName(e.target.value); setError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') void rename(c.id); }} aria-label={`New name for ${c.name}`} className={field} />
                      <button type="button" aria-label="Save the new name" disabled={busy} onClick={() => void rename(c.id)} className={iconBtn}><Check className="h-3.5 w-3.5" /></button>
                      <button type="button" aria-label="Cancel renaming" onClick={() => { setEditId(null); setError(''); }} className={iconBtn}><X className="h-3.5 w-3.5" /></button>
                    </span>
                  ) : confirmId === c.id ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1 text-zinc-200">Delete <strong className="text-white">{c.name}</strong>?</span>
                      <button type="button" disabled={busy} onClick={() => void remove(c.id)} className="rounded-md bg-red-500 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-red-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:opacity-50">Yes, delete</button>
                      <button type="button" onClick={() => setConfirmId(null)} className="rounded-md bg-white/[0.08] px-3 py-1 text-[11px] font-bold text-zinc-200 hover:bg-white/[0.14]">Keep it</button>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <span className="min-w-0 flex-1 truncate font-bold text-white">{c.name}</span>
                      <span className="shrink-0 text-[10px] text-zinc-500">{n} {n === 1 ? 'ingredient' : 'ingredients'}</span>
                      <button type="button" aria-label={`Move ${c.name} up`} disabled={busy || idx === 0} onClick={() => void run(onMove(c.id, 'up'))} className={iconBtn}><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" aria-label={`Move ${c.name} down`} disabled={busy || idx === categories.length - 1} onClick={() => void run(onMove(c.id, 'down'))} className={iconBtn}><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button type="button" aria-label={`Rename ${c.name}`} title="Rename" disabled={busy} onClick={() => { setEditId(c.id); setEditName(c.name); setConfirmId(null); setError(''); }} className={iconBtn}><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" aria-label={`Delete ${c.name}`} title="Delete" disabled={busy} onClick={() => { setConfirmId(c.id); setEditId(null); setError(''); }} className={iconBtn}><Trash2 className="h-3.5 w-3.5" /></button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={onClose} className="w-full rounded-xl bg-white/[0.08] py-2 text-xs font-bold text-zinc-200 hover:bg-white/[0.14] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">Done</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// @ts-nocheck
// VEYNS Admin: the "Manage categories" box of the Menu Manager (Step M-CAT-1).
// Add, rename, delete and reorder the menu categories. The list is the one the customer menu bar shows (same order).
// All writes go through the gateway (src/lib/admin-menu-api.ts); the database holds the rules:
//   - a new category goes just before Apparel; "Extras" and "All items" are built-in names;
//   - renaming changes the category on every menu item that uses it;
//   - a category that still has menu items cannot be deleted (the message says how many).
// This component only shows the list and calls the handlers it is given; the Menu Manager tab owns the data.
import React, { useEffect, useState } from 'react';
import { Pencil, Trash2, ChevronUp, ChevronDown, Check, X, Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { saveMenuCategory, deleteMenuCategory, moveMenuCategory } from '@/lib/admin-menu-api';

const inp = 'w-full rounded-xl bg-black/30 px-3 py-2 text-xs font-semibold text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400';
const iconBtn = 'flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/[0.08] text-zinc-300 hover:text-lime-400 disabled:cursor-not-allowed disabled:opacity-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400';

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

export function AdminMenuCategoryManager({ open, onOpenChange, categories, fromDatabase, menuItems, onChanged, onCreated, onRenamed, onDeleted }: any) {
  const [newName, setNewName] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Every time the box opens it starts clean.
  useEffect(() => {
    if (open) { setNewName(''); setEditId(null); setEditName(''); setError(''); }
  }, [open]);

  const list: any[] = categories || [];
  const countOf = (name: string) => (menuItems || []).filter((m: any) => !m.isExtra && m.category === name).length;
  const locked = busy || !fromDatabase;

  // Runs one change: shows the server's message if it is refused, otherwise refreshes the lists.
  const run = async (action: () => Promise<any>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError('');
    const r = await action();
    if (!r.ok) {
      setBusy(false);
      setError(r.error || 'Something went wrong. Nothing was changed.');
      return false;
    }
    try { if (onChanged) await onChanged(); } catch { /* the lists refresh by themselves too */ }
    setBusy(false);
    return true;
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = clean(newName);
    if (!name) return;
    const ok = await run(() => saveMenuCategory(null, name));
    if (ok) {
      setNewName('');
      if (onCreated) onCreated(name);
    }
  };

  const startEdit = (c: any) => { setError(''); setEditId(c.id); setEditName(c.name); };
  const cancelEdit = () => { setEditId(null); setEditName(''); };

  const handleRename = async (c: any) => {
    const name = clean(editName);
    if (!name) return;
    if (name === c.name) { cancelEdit(); return; }
    const ok = await run(() => saveMenuCategory(c.id, name));
    if (ok) {
      cancelEdit();
      if (onRenamed) onRenamed(c.name, name);
    }
  };

  const handleDelete = async (c: any) => {
    const n = countOf(c.name);
    if (n > 0) { setError(`${n} menu item${n === 1 ? '' : 's'} still use "${c.name}". Move or delete ${n === 1 ? 'it' : 'them'} first.`); return; }
    if (!confirm(`Delete the category "${c.name}"? Customers will no longer see it on the menu.`)) return;
    const ok = await run(() => deleteMenuCategory(c.id));
    if (ok && onDeleted) onDeleted(c.name);
  };

  const handleMove = (c: any, direction: 'up' | 'down') => { void run(() => moveMenuCategory(c.id, direction)); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#141817] p-5 text-white shadow-2xl">
        <div className="space-y-1 pb-1">
          <DialogTitle className="font-display text-lg font-extrabold text-white">Manage categories</DialogTitle>
          <DialogDescription className="text-[11px] text-zinc-400">These are the categories on the menu form and on the customer menu bar, in this order.</DialogDescription>
        </div>

        {!fromDatabase && (
          <p className="rounded-xl bg-amber-400/10 px-3 py-2 text-[11px] font-semibold text-amber-300">
            Categories are not set up in the database yet, so they cannot be changed. Run the Step M-CAT-1 SQL in Supabase first.
          </p>
        )}

        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={newName}
            maxLength={30}
            disabled={locked}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New category, e.g. Coffee"
            aria-label="New category name"
            className={inp}
          />
          <button type="submit" disabled={locked || !clean(newName)} className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-lime-400 px-3 py-2 text-xs font-extrabold text-black hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>

        {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[11px] font-semibold text-red-300">{error}</p>}

        <ul className="space-y-1.5">
          {list.length === 0 && <li className="rounded-xl bg-white/[0.04] px-3 py-4 text-center text-[11px] text-zinc-400">No categories yet. Add the first one above.</li>}
          {list.map((c: any, i: number) => {
            const editing = editId === c.id && c.id;
            const n = countOf(c.name);
            return (
              <li key={c.id || c.name} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-2.5 py-2">
                {editing ? (
                  <>
                    <input
                      type="text"
                      autoFocus
                      value={editName}
                      maxLength={30}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void handleRename(c); } if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); } }}
                      aria-label={`Rename ${c.name}`}
                      className={inp}
                    />
                    <button type="button" title="Save" aria-label="Save name" disabled={busy || !clean(editName)} onClick={() => handleRename(c)} className={iconBtn + ' !bg-lime-400 !text-black'}><Check className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Cancel" aria-label="Cancel" disabled={busy} onClick={cancelEdit} className={iconBtn}><X className="h-3.5 w-3.5" /></button>
                  </>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-white" title={c.name}>{c.name}</p>
                      <p className="text-[10px] font-semibold text-zinc-400">{n} item{n === 1 ? '' : 's'}</p>
                    </div>
                    <button type="button" title="Move up" aria-label={`Move ${c.name} up`} disabled={locked || i === 0} onClick={() => handleMove(c, 'up')} className={iconBtn}><ChevronUp className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Move down" aria-label={`Move ${c.name} down`} disabled={locked || i === list.length - 1} onClick={() => handleMove(c, 'down')} className={iconBtn}><ChevronDown className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Rename" aria-label={`Rename ${c.name}`} disabled={locked} onClick={() => startEdit(c)} className={iconBtn}><Pencil className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Delete" aria-label={`Delete ${c.name}`} disabled={locked} onClick={() => handleDelete(c)} className={iconBtn + ' !text-red-300 hover:!bg-red-500 hover:!text-black'}><Trash2 className="h-3.5 w-3.5" /></button>
                  </>
                )}
              </li>
            );
          })}
        </ul>

        <p className="text-[10px] text-zinc-500">"Extras" is built in and always available, so it is not listed here. A category with menu items cannot be deleted: move or delete its items first.</p>

        <div className="flex justify-end pt-1">
          <button type="button" onClick={() => onOpenChange(false)} className="cursor-pointer rounded-xl bg-white/[0.08] px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-white/[0.16] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">Done</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

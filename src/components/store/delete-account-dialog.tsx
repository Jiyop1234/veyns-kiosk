// @ts-nocheck
// DeleteAccountDialog (Step 30D): the confirm box for "Delete account".
// The customer must type DELETE before the red button works. It calls deleteMyAccount() (the gateway does the real work).
// On success it calls onDeleted(), which signs the customer out. Nothing is deleted until the customer confirms here.
// Step 19 B5: the sentence below now also names the customer's favorite dishes. They are removed with the login (public.favorites.user_id is ON DELETE CASCADE), so no database change was needed.
import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { deleteMyAccount } from '@/lib/delete-my-account';

// What happens to past orders. Change this one line if the rule changes (it must match what Step 30B really does).
const ORDERS_NOTE = 'Your past orders stay in VEYNS\u2019s sales records, but without your name, phone number or address.';

export function DeleteAccountDialog({ open, onClose, onDeleted }: { open: boolean; onClose: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Every time the box opens it starts clean.
  useEffect(() => {
    if (open) {
      setTyped('');
      setBusy(false);
      setError('');
    }
  }, [open]);

  const canDelete = typed.trim() === 'DELETE' && !busy;

  const handleDelete = async () => {
    if (!canDelete) return;
    setBusy(true);
    setError('');
    try {
      await deleteMyAccount();
      onDeleted();
    } catch (e: any) {
      setError(e?.message || 'Your account could not be deleted.');
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen && !busy) onClose(); }}>
      <DialogContent className="w-full max-w-md rounded-3xl border border-emerald-900/80 bg-[#03120d] p-6 text-white shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-950/50 text-red-400">
            <Trash2 className="size-5" />
          </span>
          <DialogTitle className="font-display text-xl font-extrabold text-white">Delete your account?</DialogTitle>
        </div>
        <DialogDescription className="space-y-2 text-sm leading-relaxed text-emerald-100/70">
          <span className="block">This permanently deletes your VEYNS account, your profile, your loyalty stamps and vouchers, your favorite dishes, and the feedback you posted. It cannot be undone.</span>
          <span className="block">{ORDERS_NOTE}</span>
        </DialogDescription>

        <label className="mt-2 block text-xs font-bold uppercase tracking-wider text-emerald-100/50" htmlFor="delete-account-confirm">
          Type DELETE to confirm
        </label>
        <input
          id="delete-account-confirm"
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={busy}
          className="w-full rounded-xl border border-emerald-800/70 bg-[#051813] px-4 py-3 text-sm font-semibold text-white outline-none focus:border-red-400"
        />

        {error && <p role="alert" className="text-xs font-semibold text-red-400">{error}</p>}

        <div className="mt-2 flex gap-3">
          <Button type="button" onClick={onClose} disabled={busy} className="flex-1 rounded-xl border border-emerald-800/70 bg-transparent py-2.5 text-xs font-extrabold text-white hover:bg-[#082d22]">
            Cancel
          </Button>
          <Button type="button" onClick={handleDelete} disabled={!canDelete} className="flex-1 rounded-xl bg-red-500 py-2.5 text-xs font-extrabold text-white hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-40">
            {busy ? 'Deleting...' : 'Delete account'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

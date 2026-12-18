// @ts-nocheck
// AccountPage (Step 16E): the Profile tab on phones opens this page instead of a dropdown list.
// It only calls the same openers the old dropdown used (order history, account settings, sign up, log out); nothing about accounts changes.
// Step 30D: signed-in customers (not staff) also get a red 'Delete account' row under Log Out; it opens a confirm box (delete-account-dialog.tsx) and signs the customer out once the account is gone.
import React, { useState } from 'react';
import { User, UserPlus, History, Edit3, KeyRound, LogOut, ChevronRight, Trash2 } from 'lucide-react';
import { DeleteAccountDialog } from '@/components/store/delete-account-dialog';

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400';
const ROW = `flex w-full items-center gap-3 rounded-2xl border border-emerald-900/70 bg-[#051813] px-4 py-3.5 text-left text-sm font-semibold text-white transition-colors hover:border-lime-400/60 cursor-pointer ${FOCUS}`;

function Row({ icon, label, onClick, danger = false }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`${ROW} ${danger ? 'text-red-400 hover:border-red-400/60' : ''}`}>
      <span className={`flex size-9 items-center justify-center rounded-full ${danger ? 'bg-red-950/50 text-red-400' : 'bg-[#0d2e26] text-lime-400'}`}>{icon}</span>
      <span className="flex-1">{label}</span>
      <ChevronRight className="size-4 text-emerald-100/40" />
    </button>
  );
}

export function AccountPage({
  currentUser,
  onOpenOrders,
  onOpenAccountSettings,
  onOpenSignUp,
  onLogout
}: {
  currentUser?: any;
  onOpenOrders: () => void;
  onOpenAccountSettings: (tab?: 'update' | 'password' | 'nickname') => void;
  onOpenSignUp: () => void;
  onLogout: () => void;
}) {
  const isGuest = !currentUser || currentUser?.type === 'guest';
  // Staff accounts are never deleted from the customer screen (the server refuses them too).
  const isStaff = currentUser?.role === 'employee' || currentUser?.role === 'admin';
  const [showDelete, setShowDelete] = useState(false);
  const name = isGuest ? 'Guest' : currentUser?.nickname || currentUser?.name || currentUser?.username || currentUser?.email || 'Your account';
  const email = !isGuest && currentUser?.email && currentUser.email !== name ? currentUser.email : '';

  return (
    <section aria-label="Profile" className="mx-auto w-full max-w-xl px-4 pb-8 pt-4 sm:px-6">
      <h1 className="mb-4 font-display text-3xl font-extrabold text-white">Profile</h1>

      <div className="mb-6 flex items-center gap-4 rounded-3xl border border-emerald-900/70 bg-[#051813] p-4">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-lime-400 text-[#03120d]">
          <User className="size-7" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-extrabold text-white">{name}</p>
          <p className="truncate text-xs text-emerald-100/60">{isGuest ? 'You are browsing as a guest' : email || 'Signed in'}</p>
        </div>
      </div>

      {isGuest ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={onOpenSignUp}
            className={`flex w-full items-center justify-center gap-2 rounded-full bg-lime-400 py-3.5 text-sm font-extrabold text-black transition-colors hover:bg-lime-300 cursor-pointer ${FOCUS}`}
          >
            <UserPlus className="size-4" /> Create an Account
          </button>
          <p className="px-2 text-center text-xs text-emerald-100/60">Create an account to unlock loyalty stamps and rewards.</p>
          <div className="pt-2">
            <Row icon={<LogOut className="size-4" />} label="Exit" onClick={onLogout} danger />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-2">
            <Row icon={<History className="size-4" />} label="Order History" onClick={onOpenOrders} />
          </div>

          <div className="space-y-2">
            <p className="px-1 text-xs font-bold uppercase tracking-wider text-emerald-100/50">My Account</p>
            <Row icon={<User className="size-4" />} label="Edit Nickname" onClick={() => onOpenAccountSettings('nickname')} />
            <Row icon={<Edit3 className="size-4" />} label="Update Email" onClick={() => onOpenAccountSettings('update')} />
            <Row icon={<KeyRound className="size-4" />} label="Reset Password" onClick={() => onOpenAccountSettings('password')} />
          </div>

          <Row icon={<LogOut className="size-4" />} label="Log Out" onClick={onLogout} danger />

          {!isStaff && <Row icon={<Trash2 className="size-4" />} label="Delete account" onClick={() => setShowDelete(true)} danger />}
        </div>
      )}

      <DeleteAccountDialog open={showDelete} onClose={() => setShowDelete(false)} onDeleted={() => { setShowDelete(false); onLogout(); }} />
    </section>
  );
}

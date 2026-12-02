// VEYNS Admin, Users: browser helper for the Users gateway routes (Step 6G-3).
// Same style as admin-promo-api.ts: the staff member's session token goes in the Authorization header;
// the server takes the user id from the token, never from the body.

import { supabase } from '@/lib/supabase';

export type UsersWriteResult = { ok: true; result?: any } | { ok: false; error: string };

async function callUsersRoute(path: string, payload: Record<string, unknown>): Promise<UsersWriteResult> {
  try {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess?.session?.access_token;
    if (!token) return { ok: false, error: 'Your session expired. Please sign in again.' };
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => null);
    if (!body) return { ok: false, error: res.status === 404 ? `The Users service (${path}) is not deployed.` : 'Unexpected response from the Users service.' };
    if (!res.ok || !body.ok) return { ok: false, error: body.error || 'Request failed.' };
    return { ok: true, result: body.result };
  } catch {
    return { ok: false, error: 'Network error. Please try again.' };
  }
}

export const renameCustomer = (profileId: string, name: string) => callUsersRoute('/api/admin-customer-rename', { profileId, name });
export const adjustStamps = (userId: string, delta: number, reason: string | null = null) => callUsersRoute('/api/admin-loyalty-adjust-stamps', { userId, delta, reason });
export const removeStampTo = (userId: string, newCum: number, reason: string | null = null) => callUsersRoute('/api/admin-loyalty-remove-stamp', { userId, newCum, reason });
export const setLoyaltyState = (userId: string, action: string, reason: string) => callUsersRoute('/api/admin-loyalty-set-state', { userId, action, reason });

// VEYNS Admin, Menu Manager: browser helper for the menu gateway routes (Step 6H-3).
// Same style as admin-promo-api.ts: the staff member's session token goes in the Authorization header;
// the server takes the user id from the token, never from the body. Photos are NOT handled here (still uploaded by the screen; planned as 6H-S).

import { supabase } from '@/lib/supabase';

export type MenuWriteResult = { ok: true; id?: string; changed?: number } | { ok: false; error: string };

export type MenuItemSaveInput = {
  create: boolean;
  id?: string; // required on an edit
  name: string;
  category: string;
  description: string;
  price: number;
  discountPercent: number;
  isAvailable: boolean;
  bestSeller: boolean;
  imageUrl: string | null; // null / empty on an edit = keep the saved photo
  optionGroups: any[];
  isExtra: boolean;
  offerInPopup: boolean;
};

async function callMenuRoute(path: string, payload: Record<string, unknown>): Promise<MenuWriteResult> {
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
    if (!body) return { ok: false, error: res.status === 404 ? `The menu service (${path}) is not deployed.` : 'Unexpected response from the menu service.' };
    if (!res.ok || !body.ok) return { ok: false, error: body.error || 'Request failed.' };
    return { ok: true, id: body.id, changed: body.changed };
  } catch {
    return { ok: false, error: 'Network error. Please try again.' };
  }
}

export const saveMenuItem = (input: MenuItemSaveInput) => callMenuRoute('/api/admin-menu-item-save', input);
export const setMenuAvailability = (ids: string[], available: boolean) => callMenuRoute('/api/admin-menu-item-availability', { ids, available });
export const deleteMenuItem = (id: string) => callMenuRoute('/api/admin-menu-item-delete', { id });

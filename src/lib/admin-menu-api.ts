// VEYNS Admin, Menu Manager: browser helper for the menu gateway routes (Step 6H-3, photos added in 6H-S, categories added in M-CAT-1).
// Same style as admin-promo-api.ts: the staff member's session token goes in the Authorization header;
// the server takes the user id from the token, never from the body.
// Photos (6H-S): the gateway gives a one-time upload slip (it chooses the file name) and the browser sends the shrunk photo with it;
// removing an old photo is done by the gateway, which checks that no menu item still uses it.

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

const MENU_BUCKET = 'menu-images';

// Sends one request and gives back the answer body, or an error text.
async function callRoute(path: string, payload: Record<string, unknown>): Promise<{ ok: true; body: any } | { ok: false; error: string }> {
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
    return { ok: true, body };
  } catch {
    return { ok: false, error: 'Network error. Please try again.' };
  }
}

async function callMenuRoute(path: string, payload: Record<string, unknown>): Promise<MenuWriteResult> {
  const r = await callRoute(path, payload);
  if (!r.ok) return r;
  return { ok: true, id: r.body.id, changed: r.body.changed };
}

export const saveMenuItem = (input: MenuItemSaveInput) => callMenuRoute('/api/admin-menu-item-save', input);
export const setMenuAvailability = (ids: string[], available: boolean) => callMenuRoute('/api/admin-menu-item-availability', { ids, available });
export const deleteMenuItem = (id: string) => callMenuRoute('/api/admin-menu-item-delete', { id });

// Step M-CAT-1: menu categories. id = null adds a new category; an id renames that category (its menu items follow the new name).
export const saveMenuCategory = (id: string | null, name: string) => callMenuRoute('/api/admin-menu-category-save', { id, name });
export const deleteMenuCategory = (id: string) => callMenuRoute('/api/admin-menu-category-delete', { id });
export const moveMenuCategory = (id: string, direction: 'up' | 'down') => callMenuRoute('/api/admin-menu-category-move', { id, direction });

// Uploads an already shrunk menu photo. The gateway picks the file name and gives a one-time slip; the photo goes straight to storage with it.
export async function uploadMenuPhoto(blob: Blob, ext: 'webp' | 'jpg'): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const slip = await callRoute('/api/admin-menu-photo-upload-slip', { ext });
  if (!slip.ok) return slip;
  const { path, token, url } = slip.body;
  if (typeof path !== 'string' || typeof token !== 'string' || typeof url !== 'string') return { ok: false, error: 'Unexpected response from the menu service.' };
  // Every upload gets a new file name, so the browser may keep the picture for a year (less repeat downloads).
  const { error } = await supabase.storage.from(MENU_BUCKET).uploadToSignedUrl(path, token, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) return { ok: false, error: error.message || 'The photo could not be uploaded.' };
  return { ok: true, url };
}

// Asks the gateway to remove an old photo. The gateway only removes one of our files that no menu item still uses.
// It never throws and never blocks the caller: a failed clean-up only leaves one unused picture in the bucket.
export async function removeMenuPhotoIfUnused(url: unknown): Promise<void> {
  try {
    if (typeof url !== 'string' || !url) return;
    const r = await callRoute('/api/admin-menu-photo-remove', { url });
    if (!r.ok) console.warn('Could not remove the old menu photo:', r.error);
  } catch (e) {
    console.warn('Could not remove the old menu photo:', e);
  }
}

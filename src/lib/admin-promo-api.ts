// VEYNS Admin, Vouchers: browser helper for the three Vouchers gateway routes (Step 6E-3).
// Same style as admin-slot-capacity-api.ts: the staff member's session token goes in the Authorization header;
// the server takes the user id from the token, never from the body.

import { supabase } from '@/lib/supabase';

export type PromoWriteResult = { ok: true; id?: string } | { ok: false; error: string };

export type PromoSaveInput = {
  code: string;
  create: boolean;
  type: 'percentage' | 'peso';
  discountValue: number;
  targetType: 'subtotal' | 'delivery';
  visibility: 'public' | 'hidden';
  usageLimit: number | null;
  perPersonLimit: number | null;
  name: string | null;
  description: string | null;
  minPurchase: number;
  expiresAt: string | null;
  startDate: string | null;
  expiryDurationMs: number | null; // null on an edit = keep the saved expiry
};

async function callPromoRoute(path: string, payload: Record<string, unknown>): Promise<PromoWriteResult> {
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
    if (!body) return { ok: false, error: res.status === 404 ? `The Vouchers service (${path}) is not deployed.` : 'Unexpected response from the Vouchers service.' };
    if (!res.ok || !body.ok) return { ok: false, error: body.error || 'Request failed.' };
    return { ok: true, id: body.id };
  } catch {
    return { ok: false, error: 'Network error. Please try again.' };
  }
}

export const savePromo = (input: PromoSaveInput) => callPromoRoute('/api/admin-promo-save', input);
export const setPromoEnabled = (code: string, enabled: boolean) => callPromoRoute('/api/admin-promo-set-enabled', { code, enabled });
export const deletePromo = (code: string) => callPromoRoute('/api/admin-promo-delete', { code });

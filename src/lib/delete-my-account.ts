// Browser helper for POST /api/delete-my-account (Step 30C).
// Asks the gateway to delete the signed-in customer's own account. The gateway checks the login token and the typed word;
// the account is chosen by the token, never by this call. Resolves when the account is gone; throws an Error with a
// readable message if it fails (nothing is changed in that case, or the message says what is left).
import { supabase } from '@/lib/supabase';

export async function deleteMyAccount(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Please sign in again to delete your account.');

  let res: Response;
  try {
    res = await fetch('/api/delete-my-account', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
  } catch {
    throw new Error('Could not reach the server. Please check your connection and try again.');
  }

  let json: any = null;
  try { json = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || !json?.ok) {
    throw new Error(String(json?.error || 'Your account could not be deleted.'));
  }
}

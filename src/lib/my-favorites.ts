// Browser helpers for Favorites (Step 19, B4).
//   fetchMyFavoriteIds()           reads the signed-in customer's own favorites straight from the favorites table
//                                  (the database row rule lets a customer see only their own rows).
//   setFavorite(menuItemId, on)    hearts / un-hearts a dish through POST /api/favorite. The customer is chosen by the
//                                  login token, never by this call.
// Both throw an Error with a readable message if something fails. A guest (not signed in) has no favorites:
// fetchMyFavoriteIds() returns an empty list, and setFavorite() throws "Please sign in...".
import { supabase } from '@/lib/supabase';

// The favorites table is new, so the generated database types may not know it yet: the cast keeps the build happy.
const db: any = supabase;

export async function fetchMyFavoriteIds(): Promise<string[]> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session?.access_token) return [];

  const { data, error } = await db.from('favorites').select('menu_item_id').limit(100);
  if (error) throw new Error('Your favorites could not be loaded.');
  return (data ?? [])
    .map((row: any) => row?.menu_item_id)
    .filter((id: unknown): id is string => typeof id === 'string');
}

export async function setFavorite(menuItemId: string, favorite: boolean): Promise<{ favorite: boolean; count: number }> {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Please sign in to save favorites.');

  let res: Response;
  try {
    res = await fetch('/api/favorite', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ menuItemId, favorite }),
    });
  } catch {
    throw new Error('Could not reach the server. Please check your connection and try again.');
  }

  let json: any = null;
  try { json = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || !json?.ok) {
    throw new Error(String(json?.error || 'Your favorite could not be saved.'));
  }
  return { favorite: Boolean(json.favorite), count: Number(json.count) || 0 };
}

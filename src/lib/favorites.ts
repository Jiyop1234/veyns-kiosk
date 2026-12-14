// Step 18: the customer's favorite dishes.
// Saved in this browser, separately for each signed-in account (key: veyns_favorites_<account id>), so it survives refreshes and logins on the same device.
// Guests (no account id) keep their hearts only until they leave the page; nothing is saved for them.
// Syncing across devices needs a database table (a later step); this hook is the only place that would change.
import { useCallback, useEffect, useState } from 'react';

const storageKey = (userId: string) => `veyns_favorites_${userId}`;

const readFavorites = (userId: string | null): string[] => {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(storageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};

export function useFavorites(userId: string | null) {
  const [ids, setIds] = useState<string[]>(() => readFavorites(userId));

  // A different account signed in (or out): load that account's hearts.
  useEffect(() => {
    setIds(readFavorites(userId));
  }, [userId]);

  const isFavorite = useCallback((itemId: string | number) => ids.includes(String(itemId)), [ids]);

  const toggleFavorite = useCallback(
    (itemId: string | number) => {
      const key = String(itemId);
      const next = ids.includes(key) ? ids.filter((x) => x !== key) : [...ids, key];
      setIds(next);
      if (userId) {
        try { localStorage.setItem(storageKey(userId), JSON.stringify(next)); } catch { /* storage full or blocked: the heart still works for this visit */ }
      }
    },
    [ids, userId]
  );

  return { isFavorite, toggleFavorite, count: ids.length };
}

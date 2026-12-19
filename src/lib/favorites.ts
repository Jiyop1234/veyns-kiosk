// Step 19 / B4b: the customer's favorite dishes, now saved in the database so the hearts follow the account from phone to computer.
// Same hook as Step 18 and the SAME answer: useFavorites(userId) returns { isFavorite, toggleFavorite, count }, so the hearts on the menu cards
// and on the dish page (menu-page.tsx) do not change at all.
//   Signed in: the list is loaded from the favorites table (own rows only) and every tap goes through POST /api/favorite (lib/my-favorites.ts).
//              The heart changes at once; if the server refuses (for example the 100-favorite limit or no connection) it goes back and says why.
//   Guest:     hearts work only until the customer leaves the page; nothing is saved (as before).
// One-time move of old hearts: hearts saved in this browser by Step 18 (key veyns_favorites_<account id>) are copied into the account the first time
// the customer opens the menu after this step (at most 25 per visit, the rest on the next visit). The old browser copy is NOT deleted.
// If the connection or the sign-in fails during the move, nothing is marked as done, so it simply tries again next time.
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMyFavoriteIds, setFavorite } from '@/lib/my-favorites';

const legacyKey = (userId: string) => `veyns_favorites_${userId}`;
const migratedKey = (userId: string) => `veyns_favorites_moved_${userId}`;
const MAX_MOVE_PER_VISIT = 25;                       // the server allows 30 taps a minute per visitor; stay well under it
const STOP_MOVING = /could not reach|please sign in/i; // a connection or sign-in problem: stop and try again next visit

const readLegacy = (userId: string | null): string[] => {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(legacyKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};

const wasMoved = (userId: string): boolean => {
  try { return localStorage.getItem(migratedKey(userId)) === '1'; } catch { return false; }
};
const markMoved = (userId: string) => {
  try { localStorage.setItem(migratedKey(userId), '1'); } catch { /* storage blocked: it will just try again next time */ }
};

export function useFavorites(userId: string | null) {
  const [ids, setIds] = useState<string[]>(() => readLegacy(userId));
  const idsRef = useRef<string[]>(ids);
  const apply = useCallback((next: string[]) => {
    idsRef.current = next;
    setIds(next);
  }, []);

  // A different account signed in (or out): load that account's hearts.
  useEffect(() => {
    let alive = true;
    if (!userId) { apply([]); return; }

    const legacy = readLegacy(userId);
    apply(legacy); // show something at once; the database list replaces it below

    (async () => {
      let server: string[];
      try {
        server = await fetchMyFavoriteIds();
      } catch (e) {
        console.warn('Favorites could not be loaded:', e);
        return; // keep what is on screen
      }
      if (!alive) return;

      const pending = wasMoved(userId) ? [] : legacy.filter((id) => !server.includes(id));
      apply([...server, ...pending]); // nothing disappears while the old hearts are being moved
      if (pending.length === 0) {
        if (!wasMoved(userId)) markMoved(userId);
        return;
      }

      let stopped = false;
      for (const id of pending.slice(0, MAX_MOVE_PER_VISIT)) {
        if (!alive) { stopped = true; break; }
        try {
          await setFavorite(id, true);
        } catch (e: any) {
          // a dish that no longer exists is simply skipped; a connection or sign-in problem stops the move
          if (STOP_MOVING.test(String(e?.message || ''))) { stopped = true; break; }
        }
      }
      if (stopped) return;
      if (pending.length <= MAX_MOVE_PER_VISIT) markMoved(userId);

      try {
        const fresh = await fetchMyFavoriteIds();
        if (alive) apply(fresh);
      } catch { /* keep what is on screen */ }
    })();

    return () => { alive = false; };
  }, [userId, apply]);

  const isFavorite = useCallback((itemId: string | number) => ids.includes(String(itemId)), [ids]);

  const toggleFavorite = useCallback(
    (itemId: string | number) => {
      const key = String(itemId);
      const before = idsRef.current;
      const turningOn = !before.includes(key);
      apply(turningOn ? [...before, key] : before.filter((x) => x !== key));
      if (!userId) return; // guest: the heart lasts for this visit only

      setFavorite(key, turningOn).catch((e: any) => {
        // put back only this dish (the customer may have tapped other hearts meanwhile) and say why
        const now = idsRef.current;
        apply(turningOn ? now.filter((x) => x !== key) : now.includes(key) ? now : [...now, key]);
        window.alert(String(e?.message || 'Your favorite could not be saved.'));
      });
    },
    [userId, apply]
  );

  return { isFavorite, toggleFavorite, count: ids.length };
}

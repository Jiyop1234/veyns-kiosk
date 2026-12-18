// VEYNS: the menu category list (Step M-CAT-1).
// One list, read from the database table menu_categories, shared by the Menu Manager (form, filter, "Manage categories")
// and the customer menu (category bar). It refreshes by itself when a category is added, renamed, deleted or moved (Supabase Realtime).
// If the table cannot be read (for example the Step M-CAT-1 SQL has not been run yet), the old fixed list is used, so nothing breaks.

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { menuCategories } from '@/lib/menu-data';

export type MenuCategory = { id: string | null; name: string; sortOrder: number };

// The old fixed list, used only when the database list cannot be read. They have no id, so they cannot be edited.
const FALLBACK: MenuCategory[] = menuCategories
  .filter((name: string) => name !== 'All items')
  .map((name: string, i: number) => ({ id: null, name, sortOrder: i + 1 }));

// Remembered between screens, so the second screen that asks does not start empty.
let cached: MenuCategory[] | null = null;

export function useMenuCategories() {
  const [categories, setCategories] = useState<MenuCategory[]>(cached || FALLBACK);
  const [loaded, setLoaded] = useState<boolean>(cached !== null);
  const [fromDatabase, setFromDatabase] = useState<boolean>(cached !== null);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('menu_categories')
        .select('id, name, sort_order')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      if (error || !data) throw error || new Error('no category data');
      const list: MenuCategory[] = data.map((r: any) => ({ id: String(r.id), name: String(r.name), sortOrder: Number(r.sort_order || 0) }));
      cached = list;
      if (!alive.current) return;
      setCategories(list);
      setFromDatabase(true);
    } catch (e) {
      console.error('Could not load the menu categories (using the built-in list):', e);
      if (!alive.current) return;
      setCategories(cached || FALLBACK);
      setFromDatabase(cached !== null);
    }
    if (alive.current) setLoaded(true);
  }, []);

  useEffect(() => {
    alive.current = true;
    void reload();
    const channel = supabase
      .channel('public_menu_categories_' + Math.random())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_categories' }, () => { void reload(); });
    channel.subscribe();
    return () => {
      alive.current = false;
      supabase.removeChannel(channel);
    };
  }, [reload]);

  return { categories, loaded, fromDatabase, reload };
}

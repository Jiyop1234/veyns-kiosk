// @ts-nocheck
// Step M-CAT-1: the category bar comes from the database (menu_categories, same list and order as the Menu Manager) instead of a fixed list, so a category added by staff appears here by itself.
// MenuPage — the menu screen: search, category tabs, item cards, the customization modal and the upsell popup.
// Moved out of ordering-counter.tsx (Step 4). Look and behavior are unchanged.
// Desktop dish page polish (1024px and wider ONLY, every change is an lg: class): one-screen height with no page scroll, 8/16/24 spacing, tighter big title, small spaced labels, concentric radii, and Quantity / Add to Cart / heart all the same 56px height. The option list scrolls inside itself only when it does not fit. Phones (below 768px) and tablets (768-1023px) are untouched.
// Step 24D/24E: phone dish page WITH option choices: the photo is a bit shorter (9:4, was 16:9) so the whole bowl still shows and the first choice title peeks out above the fixed Add to Cart bar; the gap under the photo is 16 instead of 24 (-mb-2). Dishes without options and tablets/desktop are unchanged.
// Step 26B (removed in 26D): the middle-of-the-screen card used to light up by itself while scrolling. It no longer does.
// Step 26C/26D: on phones the card lights up (neon outline, shadow) and its photo pops ONLY while a finger is holding it anywhere on the card (the panel, not only the photo). Nothing lights up while scrolling. Uses our own press state instead of the iPhone's unreliable hover.
// Step 26: the menu card hover effects (photo zoom, lime outline, shadow) only run on devices with a real mouse or trackpad. On a phone, holding or tapping a card used to count as 'hover', so the photo zoomed and the outline stayed lit.
// Step 25: optional checkbox groups with a free first option named 'No ...' (Ramen Bowl 'No Egg') start with that option checked; see noneOptionId.
// Step 22: option descriptions are removed on ALL screens (the text stays in the menu data). Phone dish page with options: the empty room at the end of the page is now as tall as the fixed Add to Cart bar + bottom nav (11rem + safe area, was 5rem), so the last options can be scrolled fully into view instead of hiding behind them.
// Desktop fonts + menu list (1024px and wider ONLY, lg: classes): New York (font-serif) for the big dish title and "Coming Soon", SF Compact (font-compact) for small uppercase labels, SF Mono (font-mono, tabular numbers) for prices and quantity, SF Pro (default) for everything else. The font stacks and Inter fallback already live in index.css / tailwind.config.js (Step 20). Menu list: 24 between cards, 8 inside a card, search box as tall as the category bar.
// It loads the menu itself (Supabase only, kept live by Realtime) and talks to the cart through useCart().
// OrderingCounter only passes the account/loyalty/checkout hooks listed in the props below.
// Step 13: new layout. Heading, a pill category bar with a sliding neon highlight (category-tabs.tsx) next to the search,
// and a 4-column grid whose cards are revealed with a mask wipe (menu-page.css). Cart, customization and upsell logic are unchanged.
// Step 15: clicking a dish opens its details (photo on the left; name, stars, description, price, options, quantity, Add to cart and a favorites button on the right).
// Step 15B: those details are now a WHOLE-SCREEN page (the header stays), not a pop-up. The menu list stays mounted but hidden underneath,
// so going back (the "Menu" link, Escape, the header's Menu link) returns to the same category, search and scroll position.
// Step 14D: the "Exceptional flavors" heading and its subtitle were removed (the Menu page starts with the category bar).
// Step 17H: the skeleton now also covers the category bar and the search box, and the cards appear at once when it ends (the top-to-bottom reveal only plays when the customer changes category).
// Step 17G: while the Feedback page is open over the menu (covered), the phone category strip is hidden so it no longer shows on top of Feedback.
// Step 18: working hearts. Tapping a heart (menu card on phones, dish page everywhere) turns it red and fills it; both places share the same list (lib/favorites.ts).
// Step 17F: phone spacing under the header is now 12 (store-data.tsx), the dish page adds 4 to make its own 16 top gap, so its one-screen height is 100svh - 13rem.
// Step 17D: on a phone, a dish WITHOUT options fits the screen (photo takes the free height, no scrolling); a dish WITH options still scrolls.
// Step 21: the menu cards are the simple phone cards on desktop too (no description, plain price, cart icon, heart at the top right). Only the card list changed; the dish page is untouched.
// Step 18B: the phone dish page's back arrow and heart were hidden under the fixed header (the page was pulled up by -mt-10). The pull-up is removed and the one-screen height is reduced by the same 2.5rem, so the bottom of the page stays where it was.
// Step 18C: on phones the back arrow and heart now sit in the (empty) header strip at the top, like the category bar does on the menu list, so the photo starts right under the header and is taller. That row is fixed, so the one-screen grid has two rows (photo, details).
// Step 18D: dish page options redesigned: no panels, group title in the Quantity label style with the description under it, each option a box button, price plain and bold (no peso sign, no .00, no plus sign).
// Step 18E: on phones, for a dish with options, the Total Price + Add to Cart row is fixed just above the bottom bar so it stays in place while scrolling the options (fixed, because sticky did not work).
// Step 18F: on phones, a dish WITH options has a shorter (16:9) photo so the first options are already visible above the fixed Add to Cart bar; tablet/desktop keep the square photo.
// Step 17B: the dish page on phones follows the same rules (8/16/24 spacing, one clear hierarchy), and quantity, Add to Cart and the heart sit on ONE line.
// Step 17: simple mobile menu cards (phones only, below the sm breakpoint; tablet and desktop are unchanged): no description, plain price (99),
// a cart icon instead of the Add button, a heart at the top right (favorites are saved in the next step), a skeleton while the menu loads.
// Step 13A: Accessories tab always shown; the highlight stretches (front edge first); Extras is a normal category (no separate page);
// an empty category (Apparel, Accessories) shows a shining "Coming Soon" instead of a blank gap.
// Dish page on phones (below 768px) re-ordered like the new reference: back arrow top left, plain heart top right, photo, category label, NAME + price on one line,
// description, Quantity (left) and Ratings (right), then a bottom row with Total Price and Add to Cart. Tablet/desktop keep the old layout (the old pieces are only hidden on phones).
import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, ChevronLeft, Check, Heart, Minus, Plus, Search, ShoppingCart, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { formatPeso } from '@/lib/menu-data';
import { useMenuCategories } from '@/lib/menu-categories';
import { menuImages } from '@/lib/menu-images';
import { useCart } from '@/lib/cart';
import { supabase } from '@/lib/supabase';
import { loadDishRatings, dishKey } from '@/lib/dish-ratings';
import { CategoryTabs } from '@/components/store/category-tabs';
import { useFavorites } from '@/lib/favorites';
import './menu-page.css';

// Step 25: the 'none' choice of an optional checkbox group: the FIRST option, named 'No ...' and free (for example 'No Egg'). It is pre-selected when the dish opens, picking a real option unchecks it, and unchecking the last real option puts it back.
const noneOptionId = (group: any) => {
  if (!group || group.type === 'single' || group.required) return null;
  const first = (group.options || [])[0];
  return first && /^no\s/i.test(String(first.name || '').trim()) && !Number(first.price || 0) ? first.id : null;
};

// SECTION 2: Shared menu-image component with a branded fallback when no image is available.
function Photo({ id, dbImage, alt, className }: { id: string; dbImage?: string; alt: string; className: string }) {
  const src = dbImage || menuImages[id];
  if (!src) {
    return (
      <div className={`${className} flex items-center justify-center bg-[#0d2e26] font-display text-sm font-bold text-[#d4af37]`}>
        VEYNS
      </div>
    );
  }
  return <img src={src} alt={alt} width={512} height={512} className={className} />;
}

// Step 15C: price shown as a plain number (no peso sign): 99, or 99.50 when it has cents.
const plainPrice = (n: any) => {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

// Step 16F: Add to Cart only adds to the cart. The "A little something extra?" popup (and its "Review my order" shortcut to checkout)
// is switched off; all ordering and checkout now happens from Orders. Set this to true to bring the popup back.
const SHOW_EXTRAS_POPUP = false;

export function MenuPage({
  resetKey,
  isGuest,
  loyaltyStatus,
  onOpenRegister,
  onOpenLoyalty,
  onOpenExtras,
  onReviewOrder,
  closeDetailTick = 0,
  favoritesUserId = null,
  covered = false
}: {
  resetKey?: number;
  isGuest: boolean;
  loyaltyStatus?: any;
  onOpenRegister?: () => void;
  onOpenLoyalty: () => void;
  onOpenExtras?: () => void;
  onReviewOrder: () => void;
  closeDetailTick?: number;
  favoritesUserId?: string | null;
  covered?: boolean;
}) {
  const { add, lines, setLineQty, remove } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites(favoritesUserId);
  const [category, setCategory] = useState('All items');
  const [search, setSearch] = useState('');
  // Step M-CAT-1: the categories staff manage in the Menu Manager (live). If the viewed category is deleted meanwhile, go back to All items.
  const { categories: menuCats, loaded: menuCatsLoaded } = useMenuCategories();
  useEffect(() => {
    if (!menuCatsLoaded) return;
    if (category === 'All items' || category === 'Extras' || category === 'Accessories') return;
    if (!menuCats.some((c: any) => c.name === category)) setCategory('All items');
  }, [menuCats, menuCatsLoaded]);
  const [currentMenuGrid, setCurrentMenuGrid] = useState<any[]>([]);
  const [menuLoadFailed, setMenuLoadFailed] = useState(false);
  // Step 17: true once the menu has loaded at least once (drives the skeleton).
  const [menuLoaded, setMenuLoaded] = useState(false);
  // Step 15: star average and review count per dish (by name), shown in the pop-out.
  const [ratings, setRatings] = useState<any>({});
  useEffect(() => {
    let alive = true;
    loadDishRatings().then((r) => { if (alive) setRatings(r || {}); });
    return () => { alive = false; };
  }, []);

  // Item customization and upsell state
  const [selected, setSelected] = useState(null);
  const [qty, setQty] = useState(1);
  // Dynamic Option Selections State for Customers
  const [selectedOptions, setSelectedOptions] = useState<{ [groupId: string]: string[] }>({});
  const [validationError, setValidationError] = useState('');
  const [showUpsell, setShowUpsell] = useState(false);
  const [addedItemName, setAddedItemName] = useState('');
  // Step 16F: small confirmation after Add to Cart (hides itself).
  const [showAddedToast, setShowAddedToast] = useState(false);
  useEffect(() => {
    if (!showAddedToast) return;
    const timer = setTimeout(() => setShowAddedToast(false), 2200);
    return () => clearTimeout(timer);
  }, [showAddedToast]);

  // Step 15C: these effects used to sit ABOVE the state they read (selected, showUpsell), which crashed the page. They now sit below it.
  // Step 15B: the details page replaces the list on screen. Remember where the list was scrolled, show the page from its top, and go back to the same spot.
  const savedScroll = useRef(0);
  useEffect(() => {
    if (selected) window.scrollTo({ top: 0, behavior: 'auto' });
    else window.scrollTo({ top: savedScroll.current, behavior: 'auto' });
  }, [!!selected]);
  // Escape goes back to the menu (not while the "A little something extra?" popup is open).
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !showUpsell) setSelected(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [!!selected, showUpsell]);
  // The header's Menu link (StorePage bumps this) also goes back from a dish to the list.
  useEffect(() => {
    if (closeDetailTick > 0) setSelected(null);
  }, [closeDetailTick]);
  // Step 17D: a dish with no options fits the phone screen, so the page itself must not scroll. Only on phones tall enough for the whole dish page (740px);
  // on shorter phones the page keeps scrolling so the buttons are never out of reach. Dishes with options always scroll.
  const lockDishScroll = !!selected && !covered && !(Array.isArray(selected.optionGroups) && selected.optionGroups.length > 0);
  useEffect(() => {
    if (!lockDishScroll) return;
    if (!window.matchMedia('(max-width: 767px) and (min-height: 740px)').matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [lockDishScroll]);

  // Step 15C: the phone's / browser's Back button closes the dish page and returns to the menu (instead of leaving the site).
  // Opening a dish adds one history entry; closing it any other way (breadcrumb, Escape, header, Add to cart) removes that entry again.
  useEffect(() => {
    if (selected) {
      window.history.pushState({ veynsDish: true }, '');
    } else if (window.history.state && window.history.state.veynsDish) {
      window.history.back();
    }
  }, [!!selected]);
  useEffect(() => {
    const onPop = () => setSelected(null);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Step 13: the card reveal replays whenever the category changes, and starts once the menu has scrolled into view.
  const [revealTick, setRevealTick] = useState(0);
  // Step 17H: false until the customer changes category, so the first cards after the skeleton appear immediately.
  const [revealOn, setRevealOn] = useState(false);
  const [seen, setSeen] = useState(false);
  const headRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = headRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const handleSelectCategory = (key: string) => {
    if (key === category) return;
    setCategory(key);
    setRevealOn(true);
    setRevealTick((t) => t + 1);
  };


  // Initial menu load, live updates from Supabase Realtime, and storage-triggered refresh.
  useEffect(() => {
    loadMenuFromCloud();

    const menuChannel = supabase
      .channel('public_menu_items_counter_' + Math.random())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, () => {
        loadMenuFromCloud();
      });
    menuChannel.subscribe();

    const handleStorageChange = () => {
      loadMenuFromCloud();
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      supabase.removeChannel(menuChannel);
    };
  }, []);

  // "Reset menu" (logo click in the header) returns the menu to its starting state.
  useEffect(() => {
    if (resetKey !== undefined) {
      setCategory('All items');
      setSearch('');
      setSelected(null);
      setShowUpsell(false);
    }
  }, [resetKey]);


  // SECTION 7: Load the menu from Supabase and sort it. The database is the only source of the menu and its prices.
  // If it can't be reached, keep whatever is already on screen (never swap in an old copy with old prices);
  // when there is nothing on screen yet, a "Try again" message is shown instead.
  const loadMenuFromCloud = async () => {
    try {
      const { data: cloudMenu, error } = await supabase.from('menu_items').select('*');
      if (error || !cloudMenu) throw error || new Error('empty menu response');
      const mergedMenu = cloudMenu.map((m: any) => ({
        id: m.id,
        name: m.name,
        category: m.category,
        description: m.description,
        price: Number(m.price),
        discountPercent: Number(m.discount_percent || 0),
        isAvailable: m.is_available,
        bestSeller: m.best_seller,
        isExtra: !!m.is_extra,
        offerInPopup: !!m.offer_in_popup,
        sortOrder: Number(m.sort_order || 100),
        isCustomizable: m.is_customizable,
        hasBrothEggOption: m.has_broth_egg_option,
        image: m.image_url,
        optionGroups: m.option_groups || []
      }));
      mergedMenu.sort((a, b) => {
        if (a.category === 'Apparel' && b.category !== 'Apparel') return 1;
        if (a.category !== 'Apparel' && b.category === 'Apparel') return -1;
        if (a.bestSeller && !b.bestSeller) return -1;
        if (!a.bestSeller && b.bestSeller) return 1;
        return (a.sortOrder || 100) - (b.sortOrder || 100);
      });
      setCurrentMenuGrid(mergedMenu);
      setMenuLoadFailed(false);
      setMenuLoaded(true);
    } catch (e) {
      console.error('Error fetching cloud menu:', e);
      setMenuLoadFailed(true);
    }
  };
  const showMenuError = menuLoadFailed && currentMenuGrid.length === 0;
  // Step 17: show the skeleton until the first load finishes (or fails, then the error message shows instead).
  const showSkeleton = (!menuLoaded && !menuLoadFailed) || !menuCatsLoaded; // Step M-CAT-1: also wait for the category list, so the bar does not change after it shows

  // SECTION 16: Filter visible menu items by availability, category, and search text.
  const filtered = currentMenuGrid.filter((item) => {
    if (item.isAvailable === false) return false;
    // Step 13A: 'Extras' is a normal category now and shows the extra items; every other view still hides them.
    if (category === 'Extras') { if (!item.isExtra) return false; }
    else if (item.isExtra) return false;
    const matchCategory = category === 'All items' || category === 'Extras' || item.category === category;
    const matchSearch =
      !search ||
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      (item.description || '').toLowerCase().includes(search.toLowerCase());
    return matchCategory && matchSearch;
  });

  // Items offered in "A little something extra?": extras + regular items flagged "offer in popup" (e.g. Fries)
  const popupItems = currentMenuGrid
    .filter((i) => i.isAvailable !== false && (i.isExtra || i.offerInPopup))
    .sort((a, b) => (a.sortOrder || 100) - (b.sortOrder || 100));

  // Step 13: the category bar (labels follow the new design). Step 13A: 'Extras' is a normal category that shows the extra items
  // (no separate page), and 'Accessories' is always in the bar, after Apparel. A category with no items shows "Coming Soon".
  const CATEGORY_LABELS: { [key: string]: string } = { 'All items': 'All Items', 'Rice Bowls': 'Rice Meals', 'Noodle Bowls': 'Noodles' };
  const tabs: any[] = [];
  // Step M-CAT-1: the bar is All items + the categories of the list. Extras sits just before Apparel (at the end if there is no Apparel).
  const catNames: string[] = ['All items', ...menuCats.map((c: any) => c.name)];
  const extrasAt = catNames.indexOf('Apparel');
  catNames.forEach((cat: string, i: number) => {
    if (i === extrasAt) tabs.push({ key: 'Extras', label: 'Extras' });
    tabs.push({ key: cat, label: CATEGORY_LABELS[cat] || cat });
  });
  if (extrasAt === -1) tabs.push({ key: 'Extras', label: 'Extras' });
  if (!catNames.includes('Accessories')) tabs.push({ key: 'Accessories', label: 'Accessories' });

  // Step 13A: how many items the chosen category has at all (ignoring the search), to tell "Coming Soon" from "no search match".
  const categoryItemCount = currentMenuGrid.filter(
    (i) => i.isAvailable !== false && (category === 'Extras' ? !!i.isExtra : !i.isExtra && i.category === category)
  ).length;
  const comingSoon = currentMenuGrid.length > 0 && category !== 'All items' && categoryItemCount === 0;
  const noMatches = !comingSoon && currentMenuGrid.length > 0 && filtered.length === 0;

  // Step 26C: pressId = the card a finger is holding right now (touch/pen only). It is set after a short moment, so a quick scroll swipe does not flash the card, and cleared only when the finger lifts. Touch events (not pointer events) are used on purpose: the browser cancels pointer events as soon as scrolling starts, which switched the glow off, while touch events keep going until the finger really lifts.
  const [pressId, setPressId] = useState('');
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStart = (id: any) => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => setPressId(String(id)), 120);
  };
  const pressEnd = () => {
    if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null; }
    setPressId('');
  };

  // SECTION 17: Menu customization logic, conditional option groups, pricing, and cart insertion.
  const handleOpenModal = (item) => {
    savedScroll.current = window.scrollY;
    setSelected(item);
    setQty(1);
    setValidationError('');

    const initialSelections: { [groupId: string]: string[] } = {};
    if (item.optionGroups && Array.isArray(item.optionGroups)) {
      item.optionGroups.forEach((group: any) => {
        // Pre-select default option if specified, or first option if single-select required
        const defaultOpt = (group.options || []).find((o: any) => o.is_default || o.isDefault);
        if (defaultOpt) {
          initialSelections[group.id] = [defaultOpt.id];
        } else if (group.type === 'single' && group.required && group.options && group.options.length > 0) {
          initialSelections[group.id] = [group.options[0].id];
        } else {
          const noneId = noneOptionId(group);
          initialSelections[group.id] = noneId ? [noneId] : [];
        }
      });
    }
    setSelectedOptions(initialSelections);
  };

  const getEffectiveItemPrice = (item) => {
    const base = item.price || 0;
    const discountPct = item.discountPercent || 0;
    if (discountPct > 0) {
      return base * (1 - discountPct / 100);
    }
    return base;
  };

  // Step 27: the cart icon on a menu card ALWAYS adds the dish to the cart now. A dish with options is added with the same options the dish page pre-selects (the default option, the first option of a required pick-one group, or the free 'No ...' choice), and the toast lists them.
  // Only when the dish has a required choice with no default (so the page could not be added without the customer picking) does the cart icon still open the dish page, because there is nothing safe to add.
  const quickAddWithDefaults = (item: any): boolean => {
    const groups: any[] = Array.isArray(item.optionGroups) ? item.optionGroups : [];
    const sel: { [groupId: string]: string[] } = {};
    groups.forEach((group: any) => {
      const opts = group.options || [];
      const defaultOpt = opts.find((o: any) => o.is_default || o.isDefault);
      if (defaultOpt) {
        sel[group.id] = [defaultOpt.id];
      } else if (group.type === 'single' && group.required && opts.length > 0) {
        sel[group.id] = [opts[0].id];
      } else {
        const noneId = noneOptionId(group);
        sel[group.id] = noneId ? [noneId] : [];
      }
    });
    const snapshots: any[] = [];
    const summaryParts: string[] = [];
    let extraCharge = 0;
    for (const group of groups) {
      if (group.parentOptionIds && group.parentOptionIds.length > 0) {
        const isTriggered = group.parentOptionIds.some((parentId: string) =>
          Object.values(sel).some((list) => list.includes(parentId))
        );
        if (!isTriggered) continue;
      }
      const picked = sel[group.id] || [];
      const maxAllowed = group.type === 'single' ? 1 : (group.maxSelections || Infinity);
      const minReq = Math.min(group.required ? Math.max(1, group.minSelections || 0) : (group.minSelections || 0), maxAllowed);
      if (picked.length < minReq) return false;
      if (group.maxSelections && picked.length > group.maxSelections) return false;
      (group.options || []).filter((opt: any) => picked.includes(opt.id)).forEach((opt: any) => {
        const optPrice = Number(opt.price || 0);
        extraCharge += optPrice;
        snapshots.push({ groupId: group.id, groupName: group.name, optionId: opt.id, optionName: opt.name, additionalPrice: optPrice });
        summaryParts.push(optPrice > 0 ? `${opt.name} (+₱${optPrice})` : opt.name);
      });
    }
    const summary = summaryParts.join(', ');
    add(item, 1, snapshots, extraCharge, summary);
    setAddedItemName(`1 × ${item.name}${summary ? ` (${summary})` : ''}`);
    setShowAddedToast(true);
    return true;
  };

  // Step 17: the cart icon on a menu card (phones). A plain item goes straight into the cart.
  // Step 27: a dish with options is added with its default options too (see quickAddWithDefaults); it opens its page only when a required choice has no default.
  const handleCardCartTap = (item: any) => {
    const needsOptions = !!item.isCustomizable || (Array.isArray(item.optionGroups) && item.optionGroups.length > 0);
    if (needsOptions) { if (!quickAddWithDefaults(item)) handleOpenModal(item); return; }
    add(item, 1, [], 0, '');
    setAddedItemName(`1 × ${item.name}`);
    setShowAddedToast(true);
  };

  // Dynamic Customization Calculation & Dependency Rules Engine
  const calculateCustomizationTotal = () => {
    if (!selected || !selected.optionGroups) return 0;
    let totalAddons = 0;

    selected.optionGroups.forEach((group: any) => {
      // Conditional Visibility Check: group is visible ONLY if no parent required OR parent is currently selected
      if (group.parentOptionIds && group.parentOptionIds.length > 0) {
        const isTriggered = group.parentOptionIds.some((parentId: string) =>
          Object.values(selectedOptions).some((selectedList) => selectedList.includes(parentId))
        );
        if (!isTriggered) return; // Skip hidden group
      }

      const groupSelections = selectedOptions[group.id] || [];
      (group.options || []).forEach((opt: any) => {
        if (groupSelections.includes(opt.id)) {
          totalAddons += Number(opt.price || 0);
        }
      });
    });

    return totalAddons;
  };

  const calculateUnitPrice = () => {
    if (!selected) return 0;
    return getEffectiveItemPrice(selected) + calculateCustomizationTotal();
  };

  const buildCustomizationPayload = () => {
    if (!selected || !selected.optionGroups) return { snapshots: [], summary: '', extraCharge: 0 };
    const snapshots: any[] = [];
    const summaryParts: string[] = [];
    let extraCharge = 0;

    selected.optionGroups.forEach((group: any) => {
      // Evaluate visibility
      if (group.parentOptionIds && group.parentOptionIds.length > 0) {
        const isTriggered = group.parentOptionIds.some((parentId: string) =>
          Object.values(selectedOptions).some((selectedList) => selectedList.includes(parentId))
        );
        if (!isTriggered) return;
      }

      const groupSelections = selectedOptions[group.id] || [];
      const selectedOpts = (group.options || []).filter((opt: any) => groupSelections.includes(opt.id));

      if (selectedOpts.length > 0) {
        selectedOpts.forEach((opt: any) => {
          const optPrice = Number(opt.price || 0);
          extraCharge += optPrice;
          snapshots.push({
            groupId: group.id,
            groupName: group.name,
            optionId: opt.id,
            optionName: opt.name,
            additionalPrice: optPrice
          });
          summaryParts.push(optPrice > 0 ? `${opt.name} (+₱${optPrice})` : opt.name);
        });
      }
    });

    return {
      snapshots,
      summary: summaryParts.join(', '),
      extraCharge
    };
  };

  const handleAddCustomToCart = () => {
    if (!selected) return;
    setValidationError('');

    // Validate visible option groups against requirement & selection limits
    if (selected.optionGroups && selected.optionGroups.length > 0) {
      for (const group of selected.optionGroups) {
        if (group.parentOptionIds && group.parentOptionIds.length > 0) {
          const isTriggered = group.parentOptionIds.some((parentId: string) =>
            Object.values(selectedOptions).some((selectedList) => selectedList.includes(parentId))
          );
          if (!isTriggered) continue; // Skip hidden group validation
        }

        const selections = selectedOptions[group.id] || [];
        // never demand more picks than the group allows (a bad min > max setting must not block the order)
        const maxAllowed = group.type === 'single' ? 1 : (group.maxSelections || Infinity);
        const minReq = Math.min(group.required ? Math.max(1, group.minSelections || 0) : (group.minSelections || 0), maxAllowed);
        
        if (selections.length < minReq) {
          setValidationError(`Please make a selection for required group: "${group.name}".`);
          return;
        }

        if (group.maxSelections && selections.length > group.maxSelections) {
          setValidationError(`You can choose at most ${group.maxSelections} options for "${group.name}".`);
          return;
        }
      }
    }

    const { snapshots, summary, extraCharge } = buildCustomizationPayload();

    // Add to cart with full immutable customization snapshots and extra charges
    add(selected, qty, snapshots, extraCharge, summary);

    setAddedItemName(`${qty} × ${selected.name}${summary ? ` (${summary})` : ''}`);
    setSelected(null);
    // Step 13A: no "A little something extra?" popup after adding an extra itself.
    setShowUpsell(SHOW_EXTRAS_POPUP && popupItems.length > 0 && !selected.isExtra);
    setShowAddedToast(true);
  };

  // SECTION 18: Upsell quantity helpers and cart quantity updates.
  const getUpsellQty = (itemId) => {
    const line = Array.isArray(lines) ? lines.find((l: any) => l.item.id === itemId) : null;
    return line ? line.qty : 0;
  };

  const handleUpsellChange = (upsellItem, newQty) => {
    if (newQty <= 0) {
      remove(upsellItem.id);
    } else {
      const currentQty = getUpsellQty(upsellItem.id);
      if (currentQty === 0) {
        add(upsellItem, newQty);
      } else {
        setLineQty(upsellItem.id, newQty);
      }
    }
  };

  return (
    <>
      {/* Step 15B: the menu list stays mounted but hidden while a dish page is open, so nothing reloads or replays when going back. */}
      <div className={selected ? 'hidden' : undefined}>
      {/* SECTION 23: Menu search and category navigation (the account / loyalty buttons that used to sit here are now the Loyalty Card section on the landing page). */}
      {/* Step 14D: the "Exceptional flavors" heading is gone. headRef moved here: it is what starts the card reveal once this bar is on screen. */}
      <div ref={headRef} className="mb-6 flex flex-col gap-3 md:mb-8 lg:mb-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Step 16C: on phones the category bar sits in the (empty) header strip at the top and stays there while scrolling; from tablet width up it is unchanged (md:contents removes this wrapper). */}
        <div className={`fixed inset-x-0 top-0 z-[41] ${covered ? 'hidden' : 'flex'} h-16 items-center bg-[#03120d] px-3 md:contents`}>
          {showSkeleton ? (
            <div aria-hidden="true" className="flex h-11 w-full animate-pulse items-center gap-3 rounded-full border border-emerald-900/50 bg-[#071F19] px-3 motion-reduce:animate-none md:w-fit">
              <div className="h-7 w-20 shrink-0 rounded-full bg-[#0a2a21]" />
              <div className="h-4 w-16 shrink-0 rounded-full bg-[#0a2a21]" />
              <div className="h-4 w-16 shrink-0 rounded-full bg-[#0a2a21]" />
              <div className="h-4 w-12 shrink-0 rounded-full bg-[#0a2a21]" />
              <div className="h-4 w-12 shrink-0 rounded-full bg-[#0a2a21]" />
            </div>
          ) : (
            <CategoryTabs
              tabs={tabs}
              active={category}
              onSelect={handleSelectCategory}
            />
          )}
        </div>

        {showSkeleton ? (
          <div aria-hidden="true" className="flex h-11 w-full animate-pulse items-center gap-3 rounded-full border border-emerald-900/50 bg-[#071F19] px-4 motion-reduce:animate-none sm:h-10 lg:max-w-xs">
            <div className="size-4 shrink-0 rounded-full bg-[#0a2a21]" />
            <div className="h-3 w-32 rounded-full bg-[#0a2a21]" />
          </div>
        ) : (
          <div className="relative w-full lg:max-w-xs">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-300/70" />
            <input
              type="text"
              placeholder="Search menu items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-11 w-full rounded-full border border-emerald-900/50 bg-[#071F19] pl-11 pr-4 text-base text-white placeholder:text-emerald-400/50 focus:outline-none focus:ring-2 focus:ring-lime-400 sm:h-auto sm:py-2.5 sm:text-sm lg:h-[46px] lg:py-0"
            />
          </div>
        )}
      </div>

      {/* SECTION 24: Menu item cards and add-to-cart entry points. */}
      {/* Step 17: skeleton cards (same shape as the real cards) while the menu loads. */}
      {showSkeleton ? (
        <div aria-busy="true" aria-label="Loading menu" className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex animate-pulse flex-col rounded-3xl border border-emerald-800/30 bg-[#051813] p-2 motion-reduce:animate-none">
              <div className="aspect-square w-full rounded-2xl bg-[#0a2a21]" />
              <div className="mt-2 h-4 w-3/4 rounded-full bg-[#0a2a21]" />
              <div className="mt-2 flex items-center justify-between">
                <div className="h-5 w-12 rounded-full bg-[#0a2a21]" />
                <div className="size-11 rounded-full bg-[#0a2a21]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
      <div data-inview={seen ? 'true' : 'false'} className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
        {filtered.map((item, index) => {
          const effectivePrice = getEffectiveItemPrice(item);
          const hasDiscount = (item.discountPercent || 0) > 0;
          const fav = isFavorite(item.id);
          const spot = pressId === String(item.id);

          return (
            <div
              key={`${revealTick}-${item.id}`}
              data-menu-card={item.id}
              onClick={() => handleOpenModal(item)}
              onTouchStart={() => pressStart(item.id)}
              onTouchEnd={pressEnd}
              onTouchCancel={pressEnd}
              style={revealOn ? { animationDelay: `${Math.min(index, 11) * 55}ms` } : undefined}
              onAnimationEnd={(e) => { if (e.target === e.currentTarget) e.currentTarget.dataset.done = '1'; }}
              className={`${revealOn ? 'veyns-reveal ' : ''}group flex cursor-pointer select-none flex-col justify-between rounded-3xl border [-webkit-touch-callout:none] ${spot ? 'border-lime-400/60 shadow-xl' : 'border-emerald-800/40'} bg-[#051813] p-2 transition-all duration-200 [@media(hover:hover)]:hover:border-lime-400/60 [@media(hover:hover)]:hover:shadow-xl`}
            >
              <div>
                {/* Card radius 24, padding 8, so the photo radius is 16 (concentric). */}
                <div className="relative mb-2 flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl bg-[#071F19]">
                  <Photo id={item.id} dbImage={item.image} alt={item.name} className={`h-full w-full object-cover transition-transform duration-300 [@media(hover:hover)]:group-hover:scale-150 ${spot ? 'scale-150 motion-reduce:scale-100' : ''}`} />

                  {/* Badges: stacked at the top left (the heart takes the top right). */}
                  <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
                    {item.bestSeller && (
                      <span className="flex items-center gap-1 rounded-full bg-lime-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.06em] text-black shadow-md lg:font-compact lg:text-[11px] lg:font-bold lg:tracking-[0.08em]">
                        <Star className="h-3 w-3 fill-black" /> BEST SELLER
                      </span>
                    )}
                    {hasDiscount && (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.06em] text-black shadow-md lg:font-compact lg:text-[11px] lg:font-bold lg:tracking-[0.08em]">
                        {item.discountPercent}% OFF
                      </span>
                    )}
                  </div>

                  {/* Favorites heart: tap to favorite (red, filled) or unfavorite; the tap does not open the dish. */}
                  <button
                    type="button"
                    aria-pressed={fav}
                    aria-label={fav ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
                    onClick={(e) => { e.stopPropagation(); toggleFavorite(item.id); }}
                    className="absolute right-0 top-0 flex size-11 cursor-pointer items-center justify-center transition-transform active:scale-90"
                  >
                    <span className="flex size-8 items-center justify-center rounded-full bg-[#03120d]/70 text-emerald-200 backdrop-blur-sm">
                      <Heart className={`h-4 w-4 transition-colors ${fav ? 'fill-red-500 text-red-500' : ''}`} />
                    </span>
                  </button>
                </div>

                <h3 className="line-clamp-2 font-display text-base font-semibold leading-[1.2] tracking-[-0.01em] text-white lg:text-lg">{item.name}</h3>
              </div>

              <div className="mt-2 flex items-center justify-between">
                {/* Plain price (99) on the left, cart icon on the right where the thumb lands. */}
                <div className="flex min-w-0 flex-col">
                  <span className="font-display text-lg font-bold leading-none tracking-tight text-lime-400 lg:font-mono lg:text-xl lg:tracking-normal lg:tabular-nums">{plainPrice(effectivePrice)}</span>
                  {hasDiscount && <span className="mt-1 text-xs leading-none text-emerald-400/60 line-through lg:font-mono lg:tabular-nums">{plainPrice(item.price)}</span>}
                </div>
                <button
                  type="button"
                  aria-label={`Add ${item.name} to cart`}
                  onClick={(e) => { e.stopPropagation(); handleCardCartTap(item); }}
                  className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-lime-400 text-black shadow-md transition-transform hover:bg-lime-300 active:scale-95"
                >
                  <ShoppingCart className="h-5 w-5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Step 13A: empty category (Apparel, Accessories): shining "Coming Soon", so the page never shows a blank gap. */}
      {comingSoon && (
        <div data-inview={seen ? 'true' : 'false'}>
          <div
            key={`soon-${revealTick}`}
            onAnimationEnd={(e) => { if (e.target === e.currentTarget) e.currentTarget.dataset.done = '1'; }}
            className="veyns-reveal flex min-h-[40vh] items-center justify-center px-4 text-center"
          >
            <p className="veyns-coming-soon font-display text-4xl font-bold uppercase tracking-tight sm:text-6xl lg:font-serif">Coming Soon</p>
          </div>
        </div>
      )}
      {showMenuError && (
        <div className="py-16 text-center">
          <p className="text-sm text-emerald-300/80">The menu could not be loaded. Please check your connection and try again.</p>
          <Button onClick={() => loadMenuFromCloud()} className="mt-4 rounded-full bg-lime-400 px-6 font-bold text-black hover:bg-lime-300">Try again</Button>
        </div>
      )}
      {noMatches && <p className="py-16 text-center text-sm text-emerald-300/70">No items match your search.</p>}
      </div>

      {/* Step 15B: the dish page (whole screen; the site header stays on top). */}
      {selected && (() => {
        const rating = ratings[dishKey(selected.name)];
        const avg = rating ? rating.average : 0;
        const reviewCount = rating ? rating.count : 0;
        const hasDiscount = (selected.discountPercent || 0) > 0;
        // Step 17D: no options = the dish page is one phone screen (photo gets the leftover height).
        const fitScreen = !(Array.isArray(selected.optionGroups) && selected.optionGroups.length > 0);
        const fav = isFavorite(selected.id);
        return (
          <section aria-label={selected.name} className={`mt-0 grid gap-6 sm:gap-8 md:mt-0 lg:h-[calc(100svh-10rem)] lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-12${fitScreen ? ' min-h-[calc(100svh-13rem)] grid-rows-[minmax(10rem,1fr)_auto] md:min-h-0 md:grid-rows-none' : ''}`}>
            {/* Phones only: back arrow (top left) and plain heart, no panel (top right). */}
            <div className={`fixed inset-x-0 top-0 z-[41] ${covered ? 'hidden' : 'flex'} h-16 items-center justify-between bg-[#03120d] px-4 md:hidden`}>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Back to menu"
                className="-ml-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-emerald-300 transition-colors hover:text-lime-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
              >
                <ChevronLeft className="h-7 w-7" strokeWidth={3} />
              </button>
              <button
                type="button"
                aria-pressed={fav}
                aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
                onClick={() => toggleFavorite(selected.id)}
                className="-mr-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-emerald-300/80 transition-transform hover:text-emerald-200 active:scale-95"
              >
                <Heart className={`h-6 w-6 transition-colors ${fav ? 'fill-red-500 text-red-500' : ''}`} />
              </button>
            </div>

            {/* Left: the photo */}
            <div className={`relative mx-auto w-full max-w-xl overflow-hidden rounded-3xl border border-emerald-800/40 bg-[#061e17] lg:max-w-none lg:aspect-auto lg:h-full lg:self-stretch ${fitScreen ? 'min-h-0 md:aspect-square md:self-start' : 'aspect-[9/4] -mb-2 self-start md:mb-0 md:aspect-square'}`}>
              <Photo id={selected.id} dbImage={selected.image} alt={selected.name} className={`h-full w-full object-cover ${fitScreen ? 'absolute inset-0 md:static' : ''}`} />
              {hasDiscount && (
                <span className="absolute top-4 left-4 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-black shadow-md lg:font-compact">
                  {selected.discountPercent}% OFF
                </span>
              )}
              {selected.bestSeller && (
                <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-lime-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-black md:hidden">
                  <Star className="h-3 w-3 fill-black" /> Best seller
                </span>
              )}
            </div>

            {/* Right: details */}
            <div className="flex min-w-0 flex-col lg:h-full lg:min-h-0">
              <div className="hidden items-start justify-between gap-3 md:flex">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    aria-label="Back to menu"
                    title="Back to menu"
                    className="-my-2 -ml-2 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-emerald-300 transition-colors hover:text-lime-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
                  >
                    <ChevronLeft className="h-7 w-7" strokeWidth={3} />
                  </button>
                  <nav aria-label="Breadcrumb" className="text-sm font-semibold text-emerald-300 sm:text-base">
                  <button type="button" onClick={() => setSelected(null)} className="cursor-pointer text-emerald-300 underline-offset-4 hover:text-lime-400 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400">Menu</button>
                  <span aria-hidden="true"> / </span>
                  <span className="text-white/90">{selected.name}</span>
                </nav>
                </div>
                {selected.bestSeller && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-lime-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-black lg:font-compact">
                    <Star className="h-3 w-3 fill-black" /> Best seller
                  </span>
                )}
              </div>

              <div className="mt-6 hidden items-center gap-2 text-sm text-emerald-100/80 sm:mt-4 lg:mt-6 md:flex" aria-label={`Rated ${avg.toFixed(1)} out of 5 from ${reviewCount} reviews`}>
                <span className="flex gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className={`h-5 w-5 ${n <= Math.round(avg) ? 'fill-[#d4af37] text-[#d4af37]' : 'text-emerald-700'}`} />
                  ))}
                </span>
                <span className="font-bold text-white">{avg.toFixed(1)}</span>
                <span>({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})</span>
              </div>

              <h1 className="mt-2 hidden font-display text-[2.5rem] font-extrabold leading-[1.05] tracking-[-0.02em] text-white sm:mt-3 sm:text-6xl sm:tracking-tight md:block lg:mt-2 lg:text-[clamp(2.25rem,6svh,3.5rem)] lg:font-serif lg:font-bold lg:leading-[1.02] lg:tracking-[-0.02em]">{selected.name}</h1>
              {/* Phones only: category label, then NAME on the left and price on the right. */}
              <div className="md:hidden">
                <p className="text-sm font-semibold text-emerald-300/80">{selected.isExtra ? 'Extras' : (CATEGORY_LABELS[selected.category] || selected.category)}</p>
                <div className="mt-1 flex items-baseline justify-between gap-3">
                  <h1 className="min-w-0 font-display text-2xl font-extrabold uppercase leading-tight tracking-tight text-white">{selected.name}</h1>
                  <div className="flex shrink-0 items-baseline gap-2">
                    <span className="font-display text-2xl font-extrabold text-lime-400">{plainPrice(getEffectiveItemPrice(selected))}</span>
                    {hasDiscount && <span className="text-sm text-emerald-400/60 line-through">{plainPrice(selected.price)}</span>}
                  </div>
                </div>
              </div>
              <p className="mt-2 max-w-xl text-base leading-relaxed text-emerald-100/80 sm:mt-4 lg:mt-2 lg:max-w-[52ch] lg:text-emerald-100/70">{selected.description}</p>

              {/* Phones only: Quantity on the left, Ratings (stars below) on the right. */}
              <div className="mt-5 flex items-start justify-between gap-4 md:hidden">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300/70">Quantity</p>
                  <div className="mt-2 flex items-center gap-1 rounded-2xl border border-emerald-800/60 bg-[#07241c] p-1">
                    <button
                      type="button"
                      onClick={() => setQty(Math.max(1, qty - 1))}
                      disabled={qty <= 1}
                      aria-label="Less"
                      className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-emerald-300 hover:text-white disabled:cursor-default disabled:opacity-40"
                    >
                      <Minus className="h-5 w-5" />
                    </button>
                    <span className="w-6 text-center text-base font-bold text-white lg:font-mono lg:tabular-nums" aria-live="polite">{qty}</span>
                    <button type="button" onClick={() => setQty(qty + 1)} aria-label="More" className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-emerald-300 hover:text-white">
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-col items-end" aria-label={`Rated ${avg.toFixed(1)} out of 5 from ${reviewCount} reviews`}>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300/70">Ratings</p>
                  <span className="mt-2 flex h-12 items-center gap-1.5 text-base font-bold text-white">
                    <Star className={`h-5 w-5 ${reviewCount > 0 ? 'fill-[#d4af37] text-[#d4af37]' : 'text-emerald-700'}`} aria-hidden="true" />
                    {avg.toFixed(1)}
                  </span>
                </div>
              </div>

              <div className="mt-6 hidden items-baseline gap-2 sm:mt-5 sm:gap-3 lg:mt-6 md:flex">
                <span className="font-display text-3xl font-extrabold tracking-tight text-lime-400 sm:text-6xl lg:text-[clamp(2rem,5svh,3rem)] lg:font-mono lg:leading-none lg:tracking-normal lg:tabular-nums">{plainPrice(getEffectiveItemPrice(selected))}</span>
                {hasDiscount && <span className="text-base text-emerald-400/60 line-through">{plainPrice(selected.price)}</span>}
              </div>

              {/* Dynamic Option Groups Rendering. Step 18D: no panels; the group title looks like the "Quantity" label, the description sits under it, and each option is a box button (round/square marker on top, name, then the bold plain price). */}
              {selected.optionGroups && selected.optionGroups.length > 0 && (
                <div className="mt-6 space-y-6 sm:my-2 sm:space-y-5 lg:-mx-2 lg:mb-0 lg:mt-5 lg:min-h-0 lg:flex-1 lg:space-y-6 lg:overflow-y-auto lg:px-2 lg:pb-1 lg:pt-1 lg:[scrollbar-color:rgba(52,211,153,0.4)_transparent] lg:[scrollbar-width:thin]">
                  {selected.optionGroups.map((group: any) => {
                    // Evaluate conditional dependency trigger rules
                    if (group.parentOptionIds && group.parentOptionIds.length > 0) {
                      const isTriggered = group.parentOptionIds.some((parentId: string) =>
                        Object.values(selectedOptions).some((selectedList) => selectedList.includes(parentId))
                      );
                      if (!isTriggered) return null; // Conditionally hide dependent group
                    }

                    const currentSelections = selectedOptions[group.id] || [];
                    const optionList = group.options || [];

                    return (
                      <div key={group.id}>
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300/70 lg:font-compact lg:tracking-[0.08em] lg:text-emerald-300/80">
                            {group.name} {group.required && <span className="text-red-400">*</span>}
                          </p>
                          <span className="shrink-0 text-[11px] font-semibold text-emerald-300/60 lg:font-compact lg:text-xs">
                            {group.type === 'single' ? 'Pick 1' : group.maxSelections ? `Up to ${group.maxSelections}` : 'Multi-select'}
                          </span>
                        </div>

                        <div className={`mt-3 grid gap-3 lg:mt-2 lg:gap-2 ${optionList.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                          {optionList.map((opt: any) => {
                            const isSelected = currentSelections.includes(opt.id);
                            const addPrice = Number(opt.price || 0);

                            return (
                              <button
                                type="button"
                                key={opt.id}
                                aria-pressed={isSelected}
                                onClick={() => {
                                  if (group.type === 'single') {
                                    setSelectedOptions((prev) => ({ ...prev, [group.id]: [opt.id] }));
                                  } else {
                                    const noneId = noneOptionId(group);
                                    const existing = (selectedOptions[group.id] || []).filter((id) => id !== noneId);
                                    if (opt.id === noneId) {
                                      setSelectedOptions((prev) => ({ ...prev, [group.id]: [noneId] }));
                                    } else if (isSelected) {
                                      const left = existing.filter((id) => id !== opt.id);
                                      setSelectedOptions((prev) => ({
                                        ...prev,
                                        [group.id]: left.length === 0 && noneId ? [noneId] : left
                                      }));
                                    } else {
                                      if (group.maxSelections && existing.length >= group.maxSelections) {
                                        alert(`Maximum ${group.maxSelections} options allowed for ${group.name}.`);
                                        return;
                                      }
                                      setSelectedOptions((prev) => ({
                                        ...prev,
                                        [group.id]: [...existing, opt.id]
                                      }));
                                    }
                                  }
                                }}
                                className={`flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-center transition-all lg:p-3 ${
                                  isSelected
                                    ? 'border-lime-400 bg-[#082d22] lg:shadow-md lg:shadow-black/40'
                                    : 'border-emerald-800/60 bg-[#07241c] hover:border-emerald-600'
                                }`}
                              >
                                <span className={`flex h-6 w-6 items-center justify-center border-2 ${group.type === 'single' ? 'rounded-full' : 'rounded-md'} ${isSelected ? 'border-lime-400 bg-lime-400 text-black' : 'border-emerald-700 bg-transparent'}`}>
                                  {isSelected && <Check className="h-3.5 w-3.5 stroke-[3.5]" />}
                                </span>
                                <span className={`text-sm font-semibold leading-tight ${isSelected ? 'text-white' : 'text-emerald-200'}`}>{opt.name}</span>
                                <span className={`font-display text-lg font-extrabold leading-none lg:font-mono lg:font-bold lg:tabular-nums ${isSelected ? 'text-lime-400' : 'text-white'}`}>{plainPrice(addPrice)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {validationError && (
                <p className="my-3 rounded-xl border border-red-800 bg-red-950/60 p-2 text-center text-xs font-bold text-red-400 lg:shrink-0">
                  ⚠️ {validationError}
                </p>
              )}

              {/* Quantity, Add to cart, favorites */}
              <div className="mt-auto hidden items-center gap-2 pt-6 sm:gap-3 sm:pt-8 lg:shrink-0 lg:gap-2 lg:pt-5 md:flex">
                <div className="flex shrink-0 items-center gap-1 rounded-2xl border border-emerald-800/60 bg-[#07241c] p-1 sm:gap-5 sm:px-5 sm:py-3.5 lg:h-14 lg:gap-1 lg:p-1">
                  <button
                    type="button"
                    onClick={() => setQty(Math.max(1, qty - 1))}
                    disabled={qty <= 1}
                    aria-label="Less"
                    className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-emerald-300 hover:text-white disabled:cursor-default disabled:opacity-40 sm:size-auto sm:rounded-none lg:size-11 lg:rounded-xl"
                  >
                    <Minus className="h-5 w-5" />
                  </button>
                  <span className="w-6 text-center text-base font-bold text-white lg:font-mono lg:tabular-nums" aria-live="polite">{qty}</span>
                  <button type="button" onClick={() => setQty(qty + 1)} aria-label="More" className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-emerald-300 hover:text-white sm:size-auto sm:rounded-none lg:size-11 lg:rounded-xl">
                    <Plus className="h-5 w-5" />
                  </button>
                </div>

                <Button
                  onClick={handleAddCustomToCart}
                  className="h-14 min-w-0 flex-1 cursor-pointer whitespace-nowrap rounded-2xl bg-lime-400 px-2 text-base font-extrabold text-black shadow-lg transition-all hover:bg-lime-300 sm:h-auto sm:min-w-[10rem] sm:px-6 sm:py-7 lg:h-14 lg:min-w-0 lg:py-0"
                >
                  Add to Cart
                </Button>

                {/* Favorites: tap to favorite (red, filled) or unfavorite; same list as the hearts on the menu cards. */}
                <button
                  type="button"
                  aria-pressed={fav}
                  aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
                  onClick={() => toggleFavorite(selected.id)}
                  className="flex size-14 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-emerald-800/60 bg-[#07241c] text-emerald-300/80 transition-transform hover:text-emerald-200 active:scale-95"
                >
                  <Heart className={`h-6 w-6 transition-colors ${fav ? 'fill-red-500 text-red-500' : ''}`} />
                </button>
              </div>

              {/* Phones only: Total Price (quantity and chosen options included) next to Add to Cart. Step 18E: on a dish with options this row is fixed above the bottom bar (it never moves while scrolling); its solid background runs down to the screen edge, behind the bottom bar, so nothing shows through. */}
              {/* Step 18E: empty room in the page so the fixed row never covers the last options. */}
              {!fitScreen && <div aria-hidden="true" className="h-[calc(11rem+env(safe-area-inset-bottom))] md:hidden" />}
              <div className={`flex items-center gap-4 md:hidden ${fitScreen ? 'mt-auto pt-6' : `fixed inset-x-0 bottom-0 z-30 ${covered ? 'hidden' : ''} border-t border-emerald-900/50 bg-[#03120d] px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-3`}`}>
                <div className="shrink-0 text-center">
                  <p className="font-display text-3xl font-extrabold leading-none tracking-tight text-lime-400">{plainPrice(calculateUnitPrice() * qty)}</p>
                  <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-emerald-300/70">Total Price</p>
                </div>
                <Button
                  onClick={handleAddCustomToCart}
                  className="h-14 min-w-0 flex-1 cursor-pointer whitespace-nowrap rounded-2xl bg-lime-400 px-2 text-base font-extrabold text-black shadow-lg transition-all hover:bg-lime-300"
                >
                  Add to Cart
                </Button>
              </div>
            </div>
          </section>
        );
      })()}

      {/* SECTION 28: Post-add-to-cart upsell suggestions. */}
      <Dialog open={showUpsell} onOpenChange={setShowUpsell}>
        <DialogContent className="max-w-lg w-full bg-[#03120d] text-white border border-emerald-900/80 shadow-2xl p-5 rounded-3xl max-h-[85vh] overflow-y-auto overflow-x-hidden">
          <div className="space-y-0.5 text-left border-b border-emerald-900/60 pb-3">
            <div className="flex items-center gap-1.5 text-lime-400 font-semibold text-[11px]">
              <Check className="h-3.5 w-3.5" />
              <span>{addedItemName} added</span>
            </div>
            <DialogTitle className="font-display text-xl font-extrabold text-white">
              A little something extra?
            </DialogTitle>
            <DialogDescription className="text-[11px] text-emerald-300/80">
              Add fries, extra rice, egg, katsu or sauce.
            </DialogDescription>
          </div>

          <div className="grid grid-cols-2 gap-2.5 my-4">
            {popupItems.map((item) => {
              const currentQty = getUpsellQty(item.id);

              return (
                <div
                  key={item.id}
                  className={`relative bg-[#061d16] border rounded-xl p-2.5 flex flex-col items-center justify-between text-center transition-all ${
                    currentQty > 0 ? 'border-lime-400/80 shadow-lg' : 'border-emerald-800/50 hover:border-lime-400/50'
                  }`}
                >
                  {currentQty > 0 && (
                    <span className="absolute top-2 right-2 bg-lime-400 text-black font-extrabold text-[10px] px-2 py-0.5 rounded-full shadow-md z-10">
                      {currentQty}x
                    </span>
                  )}

                  <div className="h-20 w-20 rounded-lg bg-[#08291f] overflow-hidden mb-2 flex items-center justify-center shrink-0">
                    <Photo id={item.id} dbImage={item.image} alt={item.name} className="h-full w-full object-cover" />
                  </div>
                  <div className="space-y-0.5 mb-2 w-full">
                    <h4 className="text-[11px] font-bold text-white line-clamp-1 leading-tight">{item.name}</h4>
                    <p className="text-[11px] font-extrabold text-lime-400">{formatPeso(item.price)}</p>
                  </div>

                  {currentQty === 0 ? (
                    <Button
                      onClick={() => handleUpsellChange(item, 1)}
                      size="sm"
                      className="w-full h-8 bg-[#082a20] hover:bg-lime-400 hover:text-black text-white border border-emerald-700/60 font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </Button>
                  ) : (
                    <div className="w-full h-8 bg-[#041913] text-white border border-emerald-600/80 rounded-xl font-bold text-xs flex items-center justify-between px-2 shadow-inner">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUpsellChange(item, currentQty - 1);
                        }}
                        className="p-1 text-emerald-300 hover:text-white hover:bg-emerald-800/40 rounded-md transition-colors cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-white font-extrabold text-xs">{currentQty}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUpsellChange(item, currentQty + 1);
                        }}
                        className="p-1 text-emerald-300 hover:text-white hover:bg-emerald-800/40 rounded-md transition-colors cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-2 pt-2 border-t border-emerald-900/60">
            <Button
              onClick={() => { setShowUpsell(false); onReviewOrder(); }}
              className="w-full bg-lime-400 hover:bg-lime-500 text-black font-extrabold py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs cursor-pointer"
            >
              Review my order <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => setShowUpsell(false)}
              className="w-full text-center text-xs font-bold text-lime-400 hover:underline transition-colors py-1 cursor-pointer"
            >
              Continue browsing
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Step 16F: confirmation after Add to Cart. */}
      {showAddedToast && (
        <div
          role="status"
          className="fixed left-1/2 z-[46] flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-800/80 bg-[#051813] px-4 py-2.5 text-xs font-semibold text-white shadow-2xl bottom-[7rem] md:bottom-6"
        >
          <Check className="h-4 w-4 shrink-0 text-lime-400" />
          <span className="truncate">{addedItemName} added to cart</span>
        </div>
      )}
    </>
  );
}

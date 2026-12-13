// @ts-nocheck
// SiteHeader — Step 8C redesign.
// No logo and no greeting. Home / Menu / Feedback in the center; cart, order history and profile icons on the right.
// On phones the three links move into a menu button on the left. Same color as the page (#03120d).
// Step 8F: the header is fixed to the top of the window (a spacer keeps its place in the page) and has no border.
// Step 8G: after the page scrolls, a soft fade (no hard line) blends the header into the content under it.
// Step B8: the cart icon always opens the cart drawer (even when empty); the small "cart is empty" note is gone.
// Step 8H: that fade is only added to the page while scrolled (no permanent invisible layer under the header at the top).
// Step 16A: on phones the burger menu is gone. A floating bottom bar (Home, Menu, Orders, Favorites, Profile) replaces it;
// the top bar keeps only the cart icon there. Feedback moved into the phone Profile menu. Favorites is a placeholder ("coming soon").
// Step 14B: Home and Menu now switch pages (onOpenHome / onOpenMenu from StorePage); Menu no longer scrolls down the home page.
import React, { useState, useRef, useEffect } from 'react';
import { LogOut, ShoppingCart, History, User, UserPlus, Settings, Edit3, KeyRound, ChevronDown, Home as HomeIcon, UtensilsCrossed, ShoppingBag, Heart, MessageSquare } from 'lucide-react';
import { useCart } from '@/lib/cart';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth');

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400';
const LINK = `rounded-full px-4 py-2 text-sm font-semibold text-emerald-100/80 transition-colors hover:text-lime-400 cursor-pointer ${FOCUS}`;
const ICON_BTN = `relative flex size-10 items-center justify-center rounded-full text-white transition-colors hover:bg-[#0d2e26] hover:text-lime-400 cursor-pointer ${FOCUS}`;
const tabCls = (active: boolean) => `flex w-full min-w-0 cursor-pointer flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[10px] font-semibold leading-none transition-colors ${active ? 'bg-lime-400 text-[#03120d]' : 'text-emerald-100/70 hover:text-lime-400'} ${FOCUS}`;
const ITEM = 'w-full text-left px-3 py-2 rounded-xl text-white hover:bg-[#082d22] hover:text-lime-400 transition-colors flex items-center gap-2 font-semibold cursor-pointer';

export function SiteHeader({
  onOpenOrders,
  onResetMenu,
  currentUser,
  onLogout,
  onOpenAccountSettings,
  onOpenSignUp,
  onExitGuest,
  onOpenFeedback,
  onOpenCart,
  onCloseOverlays,
  onOpenHome,
  onOpenMenu,
  activeTab,
  ordersOpen
}: {
  onOpenOrders?: () => void;
  onResetMenu?: () => void;
  currentUser?: any;
  onLogout?: () => void;
  onOpenAccountSettings?: (tab?: 'update' | 'password' | 'nickname') => void;
  onOpenSignUp?: () => void;
  onExitGuest?: () => void;
  onOpenFeedback?: () => void;
  onOpenCart?: () => void;
  onCloseOverlays?: () => void;
  onOpenHome?: () => void;
  onOpenMenu?: () => void;
  // Step 16A: which page is showing (highlights the phone bottom bar) and whether the order history is open.
  activeTab?: 'home' | 'menu' | 'feedback';
  ordersOpen?: boolean;
  // Still passed by store-page but no longer used by the header (the old header did not use them either).
  onOpenLoyalty?: () => void;
  onOpenExtras?: () => void;
}) {
  const cart = useCart() || {};
  const count = cart.count || 0;
  const isGuest = !currentUser || currentUser?.type === 'guest';

  const [scrolled, setScrolled] = useState(false);
  const [favNote, setFavNote] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountSubmenuOpen, setAccountSubmenuOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const navProfileRef = useRef<HTMLDivElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);

  // A thin line appears under the header only once the page has scrolled.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close any open dropdown on an outside click or Escape.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      const inProfile =
        (profileRef.current && profileRef.current.contains(t)) ||
        (navProfileRef.current && navProfileRef.current.contains(t));
      if (!inProfile) {
        setProfileOpen(false);
        setAccountSubmenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setAccountSubmenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  // Step 16A: the "Favorites are coming soon" note on the phone bar hides itself after a moment.
  useEffect(() => {
    if (!favNote) return;
    const timer = setTimeout(() => setFavNote(false), 2200);
    return () => clearTimeout(timer);
  }, [favNote]);

  const closeAll = () => {
    setProfileOpen(false);
    setAccountSubmenuOpen(false);
  };

  // Home: close overlays and dialogs, reset the menu (what the old logo did), show the Home page, then scroll to the top.
  const goHome = () => {
    closeAll();
    if (onCloseOverlays) onCloseOverlays();
    if (onResetMenu) onResetMenu();
    if (onOpenHome) onOpenHome();
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  // Menu: show the Menu page (StorePage scrolls it to the top).
  const goMenu = () => {
    closeAll();
    if (onCloseOverlays) onCloseOverlays();
    if (onOpenMenu) onOpenMenu();
  };

  const openFeedback = () => {
    closeAll();
    if (onOpenFeedback) onOpenFeedback();
  };

  // Cart: opens the cart drawer (it shows its own empty state).
  const handleCart = () => {
    setProfileOpen(false);
    if (onOpenCart) onOpenCart();
  };

  const handleHistory = () => {
    closeAll();
    if (onOpenOrders) onOpenOrders();
  };

  // The profile menu items (shared by the desktop dropdown and the phone bottom bar).
  const profileMenuContent = () => (
    <>
    {isGuest ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        closeAll();
                        if (onOpenSignUp) onOpenSignUp();
                      }}
                      className={ITEM}
                    >
                      <UserPlus className="size-3.5 text-lime-400" /> Create an Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        closeAll();
                        if (onExitGuest) onExitGuest();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-red-400 hover:bg-red-950/40 transition-colors flex items-center gap-2 font-semibold cursor-pointer border-t border-emerald-900/60 mt-1 pt-2"
                    >
                      <LogOut className="size-3.5" /> Exit
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      <button
                        type="button"
                        onClick={() => setAccountSubmenuOpen(!accountSubmenuOpen)}
                        className="w-full text-left px-3 py-2 rounded-xl text-white hover:bg-[#082d22] hover:text-lime-400 transition-colors flex items-center justify-between font-semibold cursor-pointer"
                        aria-expanded={accountSubmenuOpen}
                      >
                        <span className="flex items-center gap-2">
                          <Settings className="size-3.5 text-lime-400" /> My Account
                        </span>
                        <ChevronDown className={`size-3 transition-transform ${accountSubmenuOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {accountSubmenuOpen && (
                        <div className="pl-4 py-1 space-y-1 border-l border-emerald-800/60 ml-3 my-1">
                          <button
                            type="button"
                            onClick={() => {
                              closeAll();
                              if (onOpenAccountSettings) onOpenAccountSettings('nickname');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-emerald-200 hover:bg-[#082d22] hover:text-lime-400 flex items-center gap-2 cursor-pointer font-medium"
                          >
                            <User className="size-3 text-lime-400" /> Edit Nickname
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              closeAll();
                              if (onOpenAccountSettings) onOpenAccountSettings('update');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-emerald-200 hover:bg-[#082d22] hover:text-lime-400 flex items-center gap-2 cursor-pointer font-medium"
                          >
                            <Edit3 className="size-3 text-lime-400" /> Update Email
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              closeAll();
                              if (onOpenAccountSettings) onOpenAccountSettings('password');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-emerald-200 hover:bg-[#082d22] hover:text-amber-400 flex items-center gap-2 cursor-pointer font-medium"
                          >
                            <KeyRound className="size-3 text-amber-400" /> Reset Password
                          </button>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        closeAll();
                        if (onLogout) onLogout();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-red-400 hover:bg-red-950/40 transition-colors flex items-center gap-2 font-semibold cursor-pointer border-t border-emerald-900/60 mt-1 pt-2"
                    >
                      <LogOut className="size-3.5" /> Log Out
                    </button>
                  </>
                )}
    </>
  );

  return (
    <>
    <div aria-hidden="true" className="h-16 sm:h-20" />
    <header className="fixed inset-x-0 top-0 z-40 bg-[#03120d]">
      <div className="relative mx-auto grid h-16 max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center px-3 sm:h-20 sm:px-8">
        {/* Left: empty (the phone navigation is the bottom bar now). */}
        <div className="col-start-1" />

        {/* Center: main links (tablet and desktop). */}
        <nav aria-label="Main" className="col-start-2 hidden items-center gap-1 md:flex">
          <button type="button" onClick={goHome} className={LINK}>Home</button>
          <button type="button" onClick={goMenu} className={LINK}>Menu</button>
          <button type="button" onClick={openFeedback} className={LINK}>Feedback</button>
        </nav>

        {/* Right: cart, order history, profile. */}
        <div className="col-start-3 flex items-center justify-end gap-1 sm:gap-2">
          <div className="relative" ref={cartRef}>
            <button
              type="button"
              onClick={handleCart}
              className={ICON_BTN}
              aria-label={count > 0 ? `Cart, ${count} item${count === 1 ? '' : 's'}` : 'Cart'}
              title="Cart"
            >
              <ShoppingCart className="size-5" />
              {count > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-lime-400 text-[11px] font-bold text-black">
                  {count}
                </span>
              )}
            </button>
          </div>

          <button type="button" onClick={handleHistory} className={`${ICON_BTN} hidden md:flex`} aria-label="Order history" title="Order history">
            <History className="size-5" />
          </button>

          <div className="relative hidden md:block" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen(!profileOpen);
                setAccountSubmenuOpen(false);
              }}
              className={ICON_BTN}
              aria-label="Profile"
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              title="Profile"
            >
              <User className="size-5" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-64 space-y-1 rounded-2xl border border-emerald-800/80 bg-[#051813] p-2 text-xs shadow-2xl z-50" role="menu">
                {profileMenuContent()}
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Soft fade under the header, only present after the page has scrolled (no hard line). */}
      {scrolled && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-full h-8"
          style={{ background: 'linear-gradient(to bottom, #03120d, rgba(3, 18, 13, 0))' }}
        />
      )}
    </header>
    {/* Step 16A: phone bottom bar (hidden from tablet width up). */}
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      {favNote && (
        <div role="status" className="mx-auto mb-2 w-fit rounded-full border border-emerald-800/80 bg-[#051813] px-4 py-2 text-xs font-semibold text-emerald-100 shadow-2xl">
          Favorites are coming soon
        </div>
      )}
      <div className="flex items-center gap-1 rounded-3xl border border-emerald-900/70 bg-[#051813]/95 px-2 py-2 shadow-2xl backdrop-blur">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={goHome} className={tabCls(activeTab === 'home')} aria-current={activeTab === 'home' ? 'page' : undefined}>
            <HomeIcon className="size-5" />
            Home
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={goMenu} className={tabCls(activeTab === 'menu')} aria-current={activeTab === 'menu' ? 'page' : undefined}>
            <UtensilsCrossed className="size-5" />
            Menu
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={handleHistory} className={tabCls(!!ordersOpen)}>
            <ShoppingBag className="size-5" />
            Orders
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              closeAll();
              setFavNote(true);
            }}
            className={tabCls(false)}
          >
            <Heart className="size-5" />
            Favorites
          </button>
        </div>
        <div className="relative min-w-0 flex-1" ref={navProfileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen(!profileOpen);
              setAccountSubmenuOpen(false);
              setFavNote(false);
            }}
            className={tabCls(profileOpen)}
            aria-haspopup="menu"
            aria-expanded={profileOpen}
          >
            <User className="size-5" />
            Profile
          </button>
          {profileOpen && (
            <div className="absolute bottom-full right-0 mb-3 w-64 space-y-1 rounded-2xl border border-emerald-800/80 bg-[#051813] p-2 text-xs shadow-2xl" role="menu">
              <button type="button" onClick={openFeedback} className={ITEM}>
                <MessageSquare className="size-3.5 text-lime-400" /> Feedback
              </button>
              <div className="my-1 border-t border-emerald-900/60" />
              {profileMenuContent()}
            </div>
          )}
        </div>
      </div>
    </nav>
    </>
  );
}

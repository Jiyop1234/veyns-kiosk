// @ts-nocheck
// SiteHeader — Step 8C redesign.
// No logo and no greeting. Home / Menu / Feedback in the center; cart, order history and profile icons on the right.
// On phones the three links move into a menu button on the left. Same color as the page (#03120d).
// Step 8F: the header is fixed to the top of the window (a spacer keeps its place in the page) and has no border.
// Step 8G: after the page scrolls, a soft fade (no hard line) blends the header into the content under it.
// Step B8: the cart icon always opens the cart drawer (even when empty); the small "cart is empty" note is gone.
// Step 8H: that fade is only added to the page while scrolled (no permanent invisible layer under the header at the top).
// Step 16G: the phone bar sits above the Feedback page (z-[41]) so it stays visible there.
// Step 16A/16B: on phones the burger menu is gone. A floating bottom bar (Home, Menu, Orders, Feedback, Profile) replaces it;
// the top bar has no icons there (the cart is the Orders tab). On the bar, Orders opens the cart page (Step 16D) and Profile opens a Profile page (Step 16E); Order history moved into the phone Profile menu.
// Step 28: on desktop the Feedback link is lime and underlined while the Feedback page is open (the Feedback page no longer has its own top bar).
// Step 17G: the lime highlight of the phone bottom bar is one shape that slides to the tapped tab and stretches on the way (front edge first, back edge follows), like the menu's category bar.
// Step 14B: Home and Menu now switch pages (onOpenHome / onOpenMenu from StorePage); Menu no longer scrolls down the home page.
// Step 30F: signed-in customers (not staff) also get a red 'Delete account' item under Log Out in the desktop profile dropdown; it opens the same confirm box as the phone Profile page (delete-account-dialog.tsx), drawn outside the header so the dropdown closing does not remove it.
// Step 20B: text follows the spacing / typography / design rules (8-16-24 spacing, one 16 margin, tight big headings, spaced small labels, three contrast levels); fonts come from index.css (SF Pro, SF Compact, New York, SF Mono).
import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { LogOut, ShoppingCart, History, User, UserPlus, Settings, Edit3, KeyRound, ChevronDown, Home as HomeIcon, UtensilsCrossed, ShoppingBag, MessageSquare, Trash2 } from 'lucide-react';
import { useCart } from '@/lib/cart';
import { DeleteAccountDialog } from '@/components/store/delete-account-dialog';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth');

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400';
const LINK = `rounded-full px-4 py-2 font-compact text-sm font-medium tracking-[0.01em] text-emerald-100/80 transition-colors hover:text-lime-400 cursor-pointer ${FOCUS}`;
const ICON_BTN = `relative flex size-10 items-center justify-center rounded-full text-white transition-colors hover:bg-[#0d2e26] hover:text-lime-400 cursor-pointer ${FOCUS}`;
const tabCls = (active: boolean) => `flex w-full min-w-0 cursor-pointer flex-col items-center gap-1 rounded-2xl px-1 py-2 font-compact text-[11px] font-medium leading-none tracking-[0.01em] transition-colors ${active ? 'text-[#03120d]' : 'text-emerald-100/70 hover:text-lime-400'} ${FOCUS}`;
// Step 17G: order of the phone bottom bar tabs (decides which way the highlight moves).
const TAB_KEYS = ['home', 'menu', 'cart', 'feedback', 'profile'];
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
  onOpenCartPage,
  onOpenProfilePage,
  activeTab,
  cartOpen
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
  // Step 16D: phones: the Orders tab opens the cart as its own page (no drawer).
  onOpenCartPage?: () => void;
  // Step 16E: phones: the Profile tab opens a Profile page (no dropdown).
  onOpenProfilePage?: () => void;
  // Step 16A: which page is showing (highlights the phone bottom bar) and whether the cart drawer is open.
  activeTab?: 'home' | 'menu' | 'cart' | 'profile' | 'feedback';
  cartOpen?: boolean;
  // Still passed by store-page but no longer used by the header (the old header did not use them either).
  onOpenLoyalty?: () => void;
  onOpenExtras?: () => void;
}) {
  const cart = useCart() || {};
  const count = cart.count || 0;
  const isGuest = !currentUser || currentUser?.type === 'guest';
  // Staff accounts are never deleted from the customer screen (the server refuses them too).
  const isStaff = currentUser?.role === 'employee' || currentUser?.role === 'admin';

  const [showDelete, setShowDelete] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountSubmenuOpen, setAccountSubmenuOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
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
      const inProfile = profileRef.current && profileRef.current.contains(t);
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

  // Step 17G: the sliding, stretching highlight of the phone bottom bar. It is measured from the tapped tab; the edge in the direction of travel moves first, the other edge follows 90ms later.
  const barRef = useRef<HTMLDivElement>(null);
  const tabWrapRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const prevTabIndex = useRef<number | null>(null);
  const [pill, setPill] = useState<any>(null);
  const barActive = activeTab === 'cart' || cartOpen ? 'cart' : activeTab;
  useLayoutEffect(() => {
    const measure = (animate: boolean) => {
      const bar = barRef.current;
      const el = barActive ? tabWrapRefs.current[barActive] : null;
      if (!bar || !el) { setPill(null); prevTabIndex.current = null; return; }
      const index = TAB_KEYS.indexOf(barActive);
      const previous = prevTabIndex.current;
      setPill({
        left: el.offsetLeft,
        right: bar.clientWidth - el.offsetLeft - el.offsetWidth,
        top: el.offsetTop,
        height: el.offsetHeight,
        movingRight: previous === null ? true : index >= previous,
        animate: animate && previous !== null && !reducedMotion(),
      });
      prevTabIndex.current = index;
    };
    measure(true);
    const onResize = () => measure(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [barActive]);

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

  // Step 16D: phone Orders tab: show the cart page.
  const openCartPage = () => {
    closeAll();
    if (onCloseOverlays) onCloseOverlays();
    if (onOpenCartPage) onOpenCartPage();
  };

  // Step 16E: phone Profile tab: show the Profile page.
  const openProfilePage = () => {
    closeAll();
    if (onCloseOverlays) onCloseOverlays();
    if (onOpenProfilePage) onOpenProfilePage();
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

                    {!isStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          closeAll();
                          setShowDelete(true);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-red-400 hover:bg-red-950/40 transition-colors flex items-center gap-2 font-semibold cursor-pointer"
                      >
                        <Trash2 className="size-3.5" /> Delete account
                      </button>
                    )}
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
          <button type="button" onClick={openFeedback} className={`${LINK}${activeTab === 'feedback' ? ' !text-lime-400 underline decoration-2 underline-offset-8' : ''}`} aria-current={activeTab === 'feedback' ? 'page' : undefined}>Feedback</button>
        </nav>

        {/* Right: cart, order history, profile. */}
        <div className="col-start-3 flex items-center justify-end gap-1 sm:gap-2">
          <div className="relative hidden md:block" ref={cartRef}>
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
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-[41] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      <div ref={barRef} className="relative flex items-center gap-1 rounded-3xl border border-emerald-900/70 bg-[#051813]/95 px-2 py-2 shadow-2xl backdrop-blur">
        {pill && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute rounded-2xl bg-lime-400"
            style={{
              left: pill.left,
              right: pill.right,
              top: pill.top,
              height: pill.height,
              transition: pill.animate
                ? `left 280ms cubic-bezier(0.3, 0.7, 0.2, 1) ${pill.movingRight ? 90 : 0}ms, right 280ms cubic-bezier(0.3, 0.7, 0.2, 1) ${pill.movingRight ? 0 : 90}ms`
                : 'none',
            }}
          />
        )}
        <div ref={(el) => { tabWrapRefs.current.home = el; }} className="relative z-10 min-w-0 flex-1">
          <button type="button" onClick={goHome} className={tabCls(activeTab === 'home')} aria-current={activeTab === 'home' ? 'page' : undefined}>
            <HomeIcon className="size-5" />
            Home
          </button>
        </div>
        <div ref={(el) => { tabWrapRefs.current.menu = el; }} className="relative z-10 min-w-0 flex-1">
          <button type="button" onClick={goMenu} className={tabCls(activeTab === 'menu')} aria-current={activeTab === 'menu' ? 'page' : undefined}>
            <UtensilsCrossed className="size-5" />
            Menu
          </button>
        </div>
        <div ref={(el) => { tabWrapRefs.current.cart = el; }} className="relative z-10 min-w-0 flex-1">
          <button type="button" onClick={openCartPage} className={tabCls(activeTab === 'cart' || !!cartOpen)} aria-current={activeTab === 'cart' ? 'page' : undefined}>
            <ShoppingBag className="size-5" />
            Orders
          </button>
        </div>
        <div ref={(el) => { tabWrapRefs.current.feedback = el; }} className="relative z-10 min-w-0 flex-1">
          <button type="button" onClick={openFeedback} className={tabCls(activeTab === 'feedback')} aria-current={activeTab === 'feedback' ? 'page' : undefined}>
            <MessageSquare className="size-5" />
            Feedback
          </button>
        </div>
        <div ref={(el) => { tabWrapRefs.current.profile = el; }} className="relative z-10 min-w-0 flex-1">
          <button type="button" onClick={openProfilePage} className={tabCls(activeTab === 'profile')} aria-current={activeTab === 'profile' ? 'page' : undefined}>
            <User className="size-5" />
            Profile
          </button>
        </div>
      </div>
    </nav>
    <DeleteAccountDialog open={showDelete} onClose={() => setShowDelete(false)} onDeleted={() => { setShowDelete(false); if (onLogout) onLogout(); }} />
    </>
  );
}

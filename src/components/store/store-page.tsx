// @ts-nocheck
// StorePage — the storefront shell (Step 3).
// Owns everything the store shows: header, menu (StoreData, formerly OrderingCounter),
// feedback/extras overlays, account settings, order history and the recovery dialog.
// App.tsx is only the auth gate and passes the auth-bridge props below.
// Step B8: the header's cart icon now opens a cart drawer (cart-drawer.tsx); its Checkout button opens the same checkout as before.
// Step 13B: the separate Extras page is gone. Extras is a category inside the menu now (menu-page.tsx).
// Step 5E-4: the order list is only kept in memory. The old copies in the browser's local and session storage are gone.
// Step 16J: the site footer is drawn on Home only.
// Step 16A: the header gets activeTab / ordersOpen (phone bottom bar highlight) and the page gets bottom padding on phones so the bar never covers content.
// Step 16H: a fifth page, 'checkout' (the Order Summary).
// Step 16E: a fourth page, 'profile' (phone Profile tab).
// Step 16D: a third page, 'cart' (phone Orders tab).
// Step 14: two pages, Home and Menu ('page' below). Home = HomePage (welcome, hero, loyalty card, ..., thank-you); Menu = the menu on its own.
// The thank-you screen moved into HomePage. StoreData stays mounted on both pages (checkout, loyalty and promos live there).
import React, { useState, useEffect } from 'react';
import { SiteHeader } from '@/components/store/site-header';
import { StoreData } from '@/components/store/store-data';
import { HomePage } from '@/components/store/home-page';
import { SiteFooter } from '@/components/store/site-footer';
import { CartProvider } from '@/lib/cart';
import { AccountSettingsDialog } from '@/components/store/account-settings-dialog';
import { FeedbackPage } from '@/components/store/feedback-page';
import { CartDrawer } from '@/components/store/cart-drawer';
import { CartPage } from '@/components/store/cart-page';
import { AccountPage } from '@/components/store/account-page';
import { FloatingSupportButton } from '@/components/floating-support-button';
import { ProfilePage } from '@/components/store/profile-page';
import { ResetPasswordDialog } from '@/components/login-page';

export function StorePage({
  currentUser,
  onLogout,
  onOpenSignUp,
  onNicknameSaved,
  loadUserStampsAndPenalties,
  passwordRecoveryTick = 0,
  onPasswordRecoveryHandled
}: {
  currentUser?: any;
  onLogout: () => void;
  onOpenSignUp: () => void;
  onNicknameSaved: (name: string) => void;
  loadUserStampsAndPenalties: (userObj: any) => Promise<void>;
  passwordRecoveryTick?: number;
  onPasswordRecoveryHandled?: () => void;
}) {
  // Step 14B: which page is shown.
  const [page, setPage] = useState<'home' | 'menu' | 'cart' | 'profile' | 'checkout'>('home');
  // Step 15B: bumped whenever the Menu is asked for, so an open dish page goes back to the menu list.
  const [menuTick, setMenuTick] = useState(0);
  const [showMyOrders, setShowMyOrders] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showCart, setShowCart] = useState(false);

  // Account Settings dialog: open flag + which section it should start on.
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [accountSettingsTab, setAccountSettingsTab] = useState<'nickname' | 'update' | 'password' | null>(null);

  const [orderHistory, setOrderHistory] = useState<any[]>([]);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);

  // A password-recovery (or account activation) link was opened: show ONE dialog, "Set New Password",
  // then tell App it was handled so it does not reopen after a later logout/login.
  // (Step REC-1: Account Settings used to open at the same time with a second password form; that is gone.
  // Account Settings still has its own Reset Password option in the profile menu.)
  useEffect(() => {
    if (passwordRecoveryTick > 0) {
      setIsResetPasswordOpen(true);
      if (onPasswordRecoveryHandled) onPasswordRecoveryHandled();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passwordRecoveryTick]);

  // Openers for the Account Settings dialog. The header only calls these;
  // the dialog itself owns every form and handler.
  const handleOpenLoyalty = () => {
    if (!currentUser || currentUser.type === 'guest') {
      alert('Guests cannot access account settings or loyalty stamps. Please create an account to unlock loyalty rewards!');
      return;
    }
    loadUserStampsAndPenalties(currentUser);
    setAccountSettingsTab(null);
    setShowAccountSettings(true);
  };

  const handleOpenAccountSettings = (tab?: 'update' | 'password' | 'nickname') => {
    if (!currentUser || currentUser.type === 'guest') {
      alert('Guests cannot access account settings. Please create an account to unlock this feature!');
      return;
    }
    loadUserStampsAndPenalties(currentUser);
    setAccountSettingsTab(tab ?? null);
    setShowAccountSettings(true);
  };

  const handleResetMenu = () => {
    setShowMyOrders(false);
    setShowAccountSettings(false);
    setResetTrigger((prev) => prev + 1);
  };

  // Home and Menu in the header close the Feedback page first.
  const closeOverlays = () => {
    setShowFeedback(false);
  };

  // Step 14B: opens the Menu page (used by the header, the cart drawer's "Browse menu" and the hero's Explore menu button).
  const goToMenu = () => {
    closeOverlays();
    setMenuTick((t) => t + 1);
    setPage('menu');
  };
  // Step 16D: the cart as a page (phone Orders tab). Tablet and desktop keep the cart drawer.
  const goToCart = () => {
    closeOverlays();
    setShowCart(false);
    setPage('cart');
  };
  // Step 16E: the Profile page (phone Profile tab). Desktop keeps the profile dropdown.
  const goToProfile = () => {
    closeOverlays();
    setShowCart(false);
    setPage('profile');
  };
  // Step 16H: the Order Summary (checkout) is its own page, opened from the cart on phone and desktop.
  const goToCheckout = () => {
    closeOverlays();
    setShowCart(false);
    setPage('checkout');
  };
  // Leaving the checkout without ordering goes back to the cart page.
  const closeCheckout = () => setPage((p) => (p === 'checkout' ? 'cart' : p));
  const goToHome = () => {
    closeOverlays();
    setPage('home');
  };
  // Every page change starts at the top of the new page.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [page]);

  const recordOrderForLoyalty = async () => {
    if (currentUser && currentUser.type !== 'guest') await loadUserStampsAndPenalties(currentUser);
  };

  // One place that updates the order list (used by checkout and My Order History).
  // Step 5E-4: it no longer copies the list into the browser's storage; the server is the record (GET /api/my-orders).
  // It takes a new list, or a function (previous list -> new list), like the setter of useState.
  const updateOrderHistory = (next: any) => {
    setOrderHistory(next);
  };

  return (
    <CartProvider>
      <div className="min-h-screen bg-[#03120d] text-white flex flex-col pb-24 md:pb-0">
        <SiteHeader
          onOpenOrders={() => setShowMyOrders(true)}
          onResetMenu={handleResetMenu}
          currentUser={currentUser}
          onOpenLoyalty={handleOpenLoyalty}
          onLogout={onLogout}
          onOpenAccountSettings={handleOpenAccountSettings}
          onOpenSignUp={onOpenSignUp}
          onExitGuest={onLogout}
          onOpenFeedback={() => setShowFeedback(true)}
          onOpenExtras={goToMenu}
          onOpenCart={() => setShowCart(true)}
          onCloseOverlays={closeOverlays}
          onOpenHome={goToHome}
          onOpenMenu={goToMenu}
          onOpenCartPage={goToCart}
          onOpenProfilePage={goToProfile}
          activeTab={showFeedback ? 'feedback' : page === 'checkout' ? 'cart' : page}
          cartOpen={showCart}
        />
        <main className="flex-1">
          {page === 'home' && (
            <HomePage currentUser={currentUser} orderHistory={orderHistory} onReviewOrder={goToCheckout} onOpenSignUp={onOpenSignUp} onOpenMenu={goToMenu} />
          )}
          {page === 'cart' && (
            <CartPage onCheckout={goToCheckout} onBrowseMenu={goToMenu} />
          )}
          {page === 'profile' && (
            <AccountPage
              currentUser={currentUser}
              onOpenOrders={() => setShowMyOrders(true)}
              onOpenAccountSettings={handleOpenAccountSettings}
              onOpenSignUp={onOpenSignUp}
              onLogout={onLogout}
            />
          )}
          {/* The menu is drawn only on the Menu page; StoreData itself stays mounted so checkout, loyalty and promos work from both pages. */}
          <StoreData
            showMenu={page === 'menu'}
            menuCovered={showFeedback}
            closeDetailTick={menuTick}
            orderHistory={orderHistory}
            setOrderHistory={updateOrderHistory}
            resetKey={resetTrigger}
            currentUser={currentUser}
            onOrderPlacedSuccess={recordOrderForLoyalty}
            onOpenRegister={onOpenSignUp}
            checkoutOpen={page === 'checkout'}
            onOpenCheckout={goToCheckout}
            onCloseCheckout={closeCheckout}
            onCheckoutFinished={goToMenu}
          />
        </main>
        {/* Step 11: the site footer (rights text, contact, hours); on Home it is the last snap stop after the thank-you screen. */}
        {/* Step 16J: the footer is only on Home. Menu, Cart, Profile and Checkout have none. */}
        {page === 'home' && (
          <div className="veyns-snap-end">
            <SiteFooter />
          </div>
        )}
        <CartDrawer
          open={showCart}
          onClose={() => setShowCart(false)}
          onCheckout={goToCheckout}
          onBrowseMenu={() => { setShowCart(false); setShowFeedback(false); goToMenu(); }}
        />
        {showFeedback && <FeedbackPage onBack={() => setShowFeedback(false)} currentUser={currentUser} />}
        <ProfilePage
          open={showMyOrders}
          onOpenChange={setShowMyOrders}
          currentUser={currentUser}
          orderHistory={orderHistory}
          setOrderHistory={updateOrderHistory}
        />
        {/* Step 17E: the floating support button is only on Home and Profile. It is hidden on Menu, Orders (cart and checkout) and Feedback. */}
        {(page === 'home' || page === 'profile') && !showFeedback && <FloatingSupportButton />}
        <AccountSettingsDialog
          open={showAccountSettings}
          onClose={() => setShowAccountSettings(false)}
          currentUser={currentUser}
          initialTab={accountSettingsTab}
          onNicknameSaved={onNicknameSaved}
        />
        {isResetPasswordOpen && <ResetPasswordDialog onFinished={() => setIsResetPasswordOpen(false)} />}
      </div>
    </CartProvider>
  );
}

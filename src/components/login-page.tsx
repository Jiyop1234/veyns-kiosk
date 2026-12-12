// @ts-nocheck
// Login page: everything about getting in (front door, one Login form for customers and staff, sign-up,
// forgot password, and the 'set new password' box that opens from the recovery email link).
// This file was split out of App.tsx without changing behavior. // @ts-nocheck is kept on purpose,
// because App.tsx had it; remove it later once the code is typed.
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { User, Mail, Lock, CheckCircle2, KeyRound, Eye, EyeOff, RefreshCw } from 'lucide-react';
import veynsSymbol from '@/assets/VEYNS SYMBOL.png';
import { supabase } from '@/lib/supabase';

export const validateEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
export const validatePasswordStrength = (pass: string) => pass.length >= 8 && /\d/.test(pass) && /[\W_]/.test(pass);

export function LoginPage({
  authMode, setAuthMode,
  setCurrentUser, setIsAdminDashboardOpen,
  isSignUp, setIsSignUp,
  loginError, setLoginError,
  loadUserStampsAndPenalties,
}) {
  const [authEmailInput, setAuthEmailInput] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [signUpSuccessMsg, setSignUpSuccessMsg] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const [forgotEmailInput, setForgotEmailInput] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState(false);

  const [nicknameError, setNicknameError] = useState('');
  const [identifierError, setIdentifierError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  // which customer login field(s) to outline in red: set only by the credential check below
  const [loginFieldError, setLoginFieldError] = useState({ email: false, password: false });
  useEffect(() => {
    if (!loginError) setLoginFieldError({ email: false, password: false }); // any reset of the message also resets the borders
  }, [loginError]);

  // Opening on the front screen (or coming back from the staff door) always shows the Sign In side first.
  useEffect(() => {
    if (authMode === 'select' || authMode === 'employee') setIsSignUp(false);
  }, [authMode]);

  // Computer-size screen (768px and wider) = the sliding two-half card. Phone-size screen = a stacked layout.
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Which form is drawn in the sliding half. It follows isSignUp half a slide later (when the logo panel
  // fully covers the form), so the form never visibly changes while it is moving.
  const [formIsSignUp, setFormIsSignUp] = useState(isSignUp);
  useEffect(() => {
    const t = setTimeout(() => setFormIsSignUp(isSignUp), 350);
    return () => clearTimeout(t);
  }, [isSignUp]);

  // Browser bars (iPhone status bar at the top, toolbar area at the bottom) take their color from the page behind the
  // login screen. While the login screen is showing, paint that page to match: on a phone it is the title color
  // down to where the green panel starts (30% of the screen), and the panel color below that; on a computer
  // (and on the forgot-password screen) it is the plain login color. The old colors are put back when the
  // login screen goes away.
  // Safari only reads a plain background-COLOR (not a gradient picture) when it tints its bars, so the page gets
  // the title color as its real color, and the gradient is painted on top of it. The bottom bar is tinted by the
  // two thin edge strips drawn inside renderMobile (see 'Safari bar tint strips' below).
  useEffect(() => {
    const top = '#03120d'; // login page color
    const panel = '#051813'; // phone panel color
    const phoneLogin = !isDesktop && authMode !== 'forgot';
    const html = document.documentElement;
    const body = document.body;
    const before = { html: html.style.background, body: body.style.background };
    html.style.background = phoneLogin ? `${top} linear-gradient(to bottom, ${top} 0, ${top} 30dvh, ${panel} 30dvh)` : top;
    body.style.background = phoneLogin ? 'transparent' : top;
    let meta = document.querySelector('meta[name="theme-color"]');
    const created = !meta;
    const metaBefore = meta ? meta.getAttribute('content') : null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', top);
    return () => {
      html.style.background = before.html;
      body.style.background = before.body;
      if (created) meta.remove();
      else if (metaBefore !== null) meta.setAttribute('content', metaBefore);
    };
  }, [isDesktop, authMode]);

  // Phones: let the login page extend under the iPhone's status bar and bottom toolbar (viewport-fit=cover), so those
  // bars show the login colors instead of Safari filling them with black. The old viewport setting is put back
  // when the login screen goes away.
  useEffect(() => {
    if (isDesktop) return;
    const vp = document.querySelector('meta[name="viewport"]');
    if (!vp) return;
    const before = vp.getAttribute('content') || '';
    const withoutFit = before.replace(/,?\s*viewport-fit\s*=\s*[^,]*/i, '').trim();
    vp.setAttribute('content', withoutFit + (withoutFit ? ', ' : '') + 'viewport-fit=cover');
    return () => { vp.setAttribute('content', before); };
  }, [isDesktop]);

  const handleResendVerification = async () => {
    const email = (registeredEmail || authEmailInput).trim().toLowerCase();
    if (!email) return;
    setIsResending(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email,
      options: { emailRedirectTo: window.location.origin }
    });
    setIsResending(false);
    if (error) {
      alert('Failed to resend email: ' + error.message);
    } else {
      alert(`A fresh verification link has been sent to ${email}.`);
    }
  };

  // Editing a login field removes that field's red border; the message goes once no border is left.
  // Double-submit lock, plus a short wait after a failed login (slows down password guessing).
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const clearLoginFeedback = (field: 'email' | 'password') => {
    if (loginFieldError.email || loginFieldError.password) {
      const next = { ...loginFieldError, [field]: false };
      setLoginFieldError(next);
      if (!next.email && !next.password) setLoginError('');
    } else if (loginError) {
      setLoginError('');
    }
  };

  const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setNicknameError('');
    setIdentifierError('');
    setPasswordError('');
    setLoginError('');
    setLoginFieldError({ email: false, password: false });
    const email = authEmailInput.trim().toLowerCase();
    if (!email || !validateEmail(email)) {
      setIdentifierError('Enter a valid email address.');
      return;
    }
    if (!authPassword || (isSignUp && !validatePasswordStrength(authPassword))) {
      setPasswordError('Use at least 8 characters, including a number and a symbol.');
      return;
    }
    if (isSignUp) {
      const nickname = authName.trim();
      if (!nickname) {
        setNicknameError('Choose a nickname.');
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password: authPassword,
        options: {
          data: { name: nickname },
          emailRedirectTo: window.location.origin
        }
      });
      if (error) {
        const rateLimited = (error as any)?.status === 429 || /rate limit/i.test(error.message || '');
        setIdentifierError(rateLimited ? 'Too many attempts. Please wait a minute and try again.' : 'Something went wrong. Please try again.');
        return;
      }
      if (!data.session) {
        setRegisteredEmail(email);
        setSignUpSuccessMsg(true);
        setIsSignUp(false);
        setAuthPassword('');
        setAuthName('');
        return;
      }
      const { data: profileData, error: profileError } = await supabase.rpc('claim_veyns_profile');
      const profile = Array.isArray(profileData) ? profileData[0] : profileData;
      if (profileError || !profile) {
        setIdentifierError('Something went wrong. Please try again.');
        return;
      }
      const userObj = {
        id: profile.id,
        authUserId: data.user.id,
        name: profile.name || nickname,
        identifier: profile.identifier || data.user.email,
        email: data.user.email,
        role: profile.role,
        type: 'regular'
      };
      setCurrentUser(userObj);
      const isStaff = ['employee', 'admin'].includes(profile.role);
      setAuthMode(isStaff ? 'employee' : 'regular');
      setIsAdminDashboardOpen(isStaff);
      loadUserStampsAndPenalties(userObj);
      return;
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: authPassword,
    });
    if (error) {
      const wrongCredentials = (error as any)?.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message || '');
      if (!wrongCredentials) {
        const notConfirmed = (error as any)?.code === 'email_not_confirmed' || /not confirmed/i.test(error.message || '');
        const rateLimited = (error as any)?.status === 429 || /rate limit/i.test(error.message || '');
        setLoginError(notConfirmed ? error.message : rateLimited ? 'Too many attempts. Please wait a minute and try again.' : 'Something went wrong. Please try again.');
        return;
      }
      // Same message for an unknown email and a wrong password, so nobody can tell which emails exist.
      setLoginFieldError({ email: true, password: true });
      setLoginError('Invalid email or password.');
      setCooldown(5);
      return;
    }
    if (data?.user) {
      // Use the secure RPC (not a direct table read) so login never hits a 403 on public.profiles.
      const { data: profile } = await supabase.rpc('claim_veyns_profile');
      const userRole = profile?.role || 'regular';
      // Build a COMPLETE user object so the header renders the correct nickname immediately
      // without waiting for restoreAuthUser to fire from the auth state listener.
      const userObj = {
        id: profile?.id,
        userId: data.user.id,
        authUserId: data.user.id,
        email: data.user.email,
        identifier: profile?.identifier || data.user.email,
        role: userRole,
        type: 'regular',
        name: profile?.name || data.user.user_metadata?.name || authName || data.user.email?.split('@')[0] || 'Valued Customer'
      };
      setCurrentUser(userObj);
      if (userRole === 'admin' || userRole === 'employee') {
        setAuthMode('employee');
        setIsAdminDashboardOpen(true);
      } else {
        setAuthMode('regular');
      }
      // Load loyalty data immediately so the stamp card is ready
      loadUserStampsAndPenalties(userObj);
    }
  };

  const handleRegularAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || cooldown > 0) return;
    setIsSubmitting(true);
    try {
      await submitAuth(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = forgotEmailInput.trim().toLowerCase();
    if (!validateEmail(email)) { alert('Enter a valid email address.'); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) { alert(error.message); return; }
    setForgotSuccess(true);
  };

  // Login & sign-up.
  // Computers/laptops (768px+): one card split in two halves. The form half and the logo panel swap sides when the
  // SIGN UP / SIGN IN button is pressed. The logo panel is on top, so the form slides across underneath it.
  // Phones: a different, stacked layout (logo on top, form, then a button to switch) with no sliding.
  if (authMode === 'select' || authMode === 'employee' || authMode === 'regular') {
    const switchMode = (toSignUp: boolean) => {
      setIsSignUp(toSignUp);
      setAuthEmailInput('');
      setAuthPassword('');
      setAuthName('');
      setSignUpSuccessMsg(false);
      setNicknameError('');
      setIdentifierError('');
      setPasswordError('');
      setLoginError('');
    };

    // The 'account created' box and the red login error box (same for both layouts).
    const renderFeedback = (su: boolean) => (
      <>
          {!su && signUpSuccessMsg && (
            <div className="bg-[#061d16] border border-lime-400/60 rounded-2xl p-4 text-center space-y-3">
              <CheckCircle2 className="h-6 w-6 text-lime-400 mx-auto" />
              <p className="font-bold text-lime-400 text-xs">Account successfully created!</p>
              <p className="text-xs text-emerald-200 leading-relaxed">
                We sent a confirmation email to <span className="font-bold text-white">{registeredEmail || authEmailInput.trim()}</span>. Please check your inbox and verify your email before logging in.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSignUpSuccessMsg(false);
                    setIsSignUp(false);
                    setAuthPassword('');
                  }}
                  className="w-full bg-lime-400 hover:bg-lime-500 text-black font-extrabold py-2.5 rounded-xl text-xs transition-all shadow cursor-pointer uppercase tracking-wider"
                >
                  Proceed to Login
                </button>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isResending}
                  className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-lime-400 hover:underline cursor-pointer disabled:opacity-50 mx-auto"
                >
                  <RefreshCw className={`size-3.5 ${isResending ? 'animate-spin' : ''}`} />
                  {isResending ? 'Sending email...' : "Didn't receive verification link? Resend"}
                </button>
              </div>
            </div>
          )}
          {loginError && !su && (
            <div className="bg-red-950/80 border border-red-500 rounded-xl p-3 text-center space-y-2">
              <p className="text-xs font-bold text-red-400">{loginError}</p>
              {loginError.toLowerCase().includes('verified') && (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="text-[11px] text-lime-400 hover:underline font-extrabold cursor-pointer block mx-auto"
                >
                  Click here to resend verification email
                </button>
              )}
            </div>
          )}
      </>
    );

    // The form content for one half. su = true -> the Sign Up form, su = false -> the Sign In form.
    const renderForm = (su: boolean) => {
      const emailHasError = !!(identifierError || loginFieldError.email || (loginError && !su && !loginFieldError.email && !loginFieldError.password));
      const passwordHasError = !!(passwordError || loginFieldError.password || (loginError && !su && !loginFieldError.email && !loginFieldError.password));
      return (
        <div className="w-full max-w-xs space-y-5">
          <div className="text-center space-y-1">
            <h2 className="font-display text-2xl font-extrabold text-white">
              {su ? 'Be part of us!' : "Look who's back."}
            </h2>
            <p className="text-xs text-emerald-300/80">
              {su ? 'Sign up with email to unlock Loyalty Stamps' : 'Access your order history and loyalty rewards'}
            </p>
          </div>
          {renderFeedback(su)}
          <form onSubmit={handleRegularAuth} className="space-y-3.5">
            {su && (
              <div className="space-y-1">
                <input
                  type="text"
                  required
                  aria-label="Nickname"
                  placeholder="Choose your unique nickname"
                  value={authName}
                  onChange={(e) => {
                    setAuthName(e.target.value);
                    if (nicknameError) setNicknameError('');
                  }}
                  className={`veyns-neu-input w-full rounded-xl px-4 py-3 text-xs ${nicknameError ? 'is-error' : ''}`}
                />
                {nicknameError && <p className="text-[10px] text-red-400 mt-1 font-semibold">{nicknameError}</p>}
              </div>
            )}
            <div className="space-y-1">
              <input
                type="email"
                required
                aria-label="Email"
                autoComplete="email"
                placeholder="Email"
                value={authEmailInput}
                onChange={(e) => {
                  setAuthEmailInput(e.target.value);
                  if (identifierError) setIdentifierError('');
                  clearLoginFeedback('email');
                }}
                className={`veyns-neu-input w-full rounded-xl px-4 py-3 text-xs ${emailHasError ? 'is-error' : ''}`}
              />
              {identifierError && <p className="text-[10px] text-red-400 mt-1 font-semibold">{identifierError}</p>}
            </div>
            <div className="space-y-1">
              {su && (
                <p className="text-[10px] text-emerald-300/80 mb-1">Minimum 8 characters, including numbers and symbols.</p>
              )}
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  aria-label="Password"
                  autoComplete={su ? 'new-password' : 'current-password'}
                  placeholder={su ? 'Create a strong password' : 'Password'}
                  value={authPassword}
                  onChange={(e) => {
                    setAuthPassword(e.target.value);
                    if (passwordError) setPasswordError('');
                    clearLoginFeedback('password');
                  }}
                  className={`veyns-neu-input w-full rounded-xl px-4 py-3 pr-11 text-xs ${passwordHasError ? 'is-error' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-400 hover:text-lime-400 transition-colors cursor-pointer focus:outline-none"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {passwordError && <p className="text-[10px] text-red-400 mt-1 font-semibold">{passwordError}</p>}
            </div>
            {!su && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => { setAuthMode('forgot'); }}
                  className="text-[11px] font-semibold text-emerald-300 hover:text-lime-400 underline underline-offset-4 cursor-pointer"
                >
                  Forgot your password?
                </button>
              </div>
            )}
            <div className="flex justify-center pt-2">
              <button
                type="submit"
                disabled={isSubmitting || cooldown > 0}
                className="veyns-neu-btn bg-lime-400 hover:bg-lime-500 text-black font-extrabold text-xs px-12 py-3.5 rounded-full uppercase tracking-widest transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Please wait...' : cooldown > 0 ? `Try again in ${cooldown}s` : (su ? 'Create an Account' : 'Sign In')}
              </button>
            </div>
          </form>
        </div>
      );
    };

    // Both pieces slide with the same evenly balanced curve (the same speed going out and coming in),
    // so exactly half-way through the slide (350 ms) they sit right on top of each other: the logo panel
    // fully covers the form. That is the moment the form changes (see formIsSignUp above).
    const slideStyle = { transition: 'transform 700ms cubic-bezier(0.45, 0, 0.55, 1)' };

    // Shared styles for both layouts.
    const styleTag = (
      <style>{`
          .veyns-neu-card { background:#051813; border:1px solid rgba(6,95,70,.35); box-shadow: 18px 18px 40px rgba(0,0,0,.65), -12px -12px 32px rgba(18,90,66,.14); }
          .veyns-neu-input { background:#051813; border:1px solid transparent; color:#fff; box-shadow: inset 4px 4px 9px rgba(0,0,0,.6), inset -4px -4px 9px rgba(20,100,72,.16); transition: border-color .2s; }
          .veyns-neu-input::placeholder { color:#34a07a; }
          .veyns-neu-input:focus { outline:none; border-color:#a3e635; }
          .veyns-neu-input.is-error, .veyns-neu-input.is-error:focus { border-color:#ef4444; }
          .veyns-neu-btn { box-shadow: 6px 6px 14px rgba(0,0,0,.6), -4px -4px 10px rgba(20,100,72,.18); }
          .veyns-neu-btn:active:not(:disabled) { box-shadow: inset 3px 3px 8px rgba(0,0,0,.35); }
          @keyframes veynsMobileFade { from { opacity:0; transform: translateY(6px); } to { opacity:1; transform:none; } }
          .veyns-mobile-fade { animation: veynsMobileFade .35s ease-out; }
          .veyns-neu-circle { background:#051813; border-radius:9999px; box-shadow: 12px 12px 26px rgba(0,0,0,.55), -10px -10px 24px rgba(20,100,72,.14); }
        `}</style>
    );

    // ---- Phone layout (screens narrower than 768px): full-screen, no card ----
    const renderMobile = () => {
      const su = isSignUp;
      const emailHasError = !!(identifierError || loginFieldError.email || (loginError && !su && !loginFieldError.email && !loginFieldError.password));
      const passwordHasError = !!(passwordError || loginFieldError.password || (loginError && !su && !loginFieldError.email && !loginFieldError.password));
      const fieldClass = (hasError: boolean) =>
        `veyns-neu-input w-full rounded-full py-4 pl-12 pr-12 text-base ${hasError ? 'is-error' : ''}`;
      return (
        <div
          className="min-h-[100dvh] w-full bg-[#03120d] text-white flex flex-col"
          style={{ paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
        >
          {styleTag}
          {/* Safari bar tint strips: Safari colors its top and bottom bars from fixed pieces touching the screen
              edges. Top strip = page title color, bottom strip = green panel color (same as what is under them,
              so nothing looks different on the page itself). They are never clickable. */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0"
            style={{ height: 'max(env(safe-area-inset-top), 12px)', background: '#03120d' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0"
            style={{ height: 'max(env(safe-area-inset-bottom), 12px)', background: '#051813' }}
          />
          <form
            onSubmit={handleRegularAuth}
            className="flex-1 flex flex-col"
          >
            {/* Title: sits 16px above the panel. Same size in both modes, so it never moves when you switch. */}
            <div className="flex-1 flex flex-col justify-end text-center px-5 pt-14 pb-4">
              <h1 className="font-display text-3xl font-extrabold leading-tight min-h-[4.75rem]">
                {su ? <>Hello,<br />Welcome to <span className="text-lime-400">VEYNS.</span></> : <>Hello,<br />Welcome Back!</>}
              </h1>
              <p className="mt-3 text-sm text-emerald-300/80 leading-relaxed min-h-[3rem]">
                {su ? 'Create your account to collect loyalty stamps and order faster.' : 'Please enter your email and password details to access your account.'}
              </p>
            </div>

            {/* Green panel (bottom ~70% of the screen): Sign Up | Login switch, fields, and the main button */}
            <div
              className="h-[70dvh] shrink-0 flex flex-col gap-4 rounded-t-[2rem] bg-[#051813] border-t border-[rgba(6,95,70,0.35)] shadow-[0_-10px_30px_rgba(0,0,0,0.5)] px-5 pt-5"
              style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
            >
              <div
                className="relative flex rounded-full bg-[#051813] p-1"
                style={{ boxShadow: 'inset 4px 4px 9px rgba(0,0,0,.6), inset -4px -4px 9px rgba(20,100,72,.16)' }}
              >
                <div
                  className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-lime-400"
                  style={{ transform: su ? 'translateX(0)' : 'translateX(100%)', transition: 'transform 300ms ease-in-out' }}
                />
                <button
                  type="button"
                  onClick={() => { if (!su) switchMode(true); }}
                  className={`relative z-10 flex-1 py-3 text-sm font-bold rounded-full transition-colors cursor-pointer ${su ? 'text-black' : 'text-emerald-300'}`}
                >
                  Sign Up
                </button>
                <button
                  type="button"
                  onClick={() => { if (su) switchMode(false); }}
                  className={`relative z-10 flex-1 py-3 text-sm font-bold rounded-full transition-colors cursor-pointer ${su ? 'text-emerald-300' : 'text-black'}`}
                >
                  Login
                </button>
              </div>

              <div key={String(su)} className="veyns-mobile-fade flex-1 min-h-0 overflow-y-auto space-y-4">
                {renderFeedback(su)}
                {su && (
                  <div className="space-y-1">
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#34a07a]" />
                      <input
                        type="text"
                        required
                        aria-label="Nickname"
                        placeholder="Choose your unique nickname"
                        value={authName}
                        onChange={(e) => {
                          setAuthName(e.target.value);
                          if (nicknameError) setNicknameError('');
                        }}
                        className={fieldClass(!!nicknameError)}
                      />
                    </div>
                    {nicknameError && <p className="text-[11px] text-red-400 pl-4 font-semibold">{nicknameError}</p>}
                  </div>
                )}
                <div className="space-y-1">
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#34a07a]" />
                    <input
                      type="email"
                      required
                      aria-label="Email Address"
                      autoComplete="email"
                      placeholder="Email Address"
                      value={authEmailInput}
                      onChange={(e) => {
                        setAuthEmailInput(e.target.value);
                        if (identifierError) setIdentifierError('');
                        clearLoginFeedback('email');
                      }}
                      className={fieldClass(emailHasError)}
                    />
                  </div>
                  {identifierError && <p className="text-[11px] text-red-400 pl-4 font-semibold">{identifierError}</p>}
                </div>
                <div className="space-y-1">
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#34a07a]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      aria-label="Password"
                      autoComplete={su ? 'new-password' : 'current-password'}
                      placeholder={su ? 'Create a strong password' : 'Password'}
                      value={authPassword}
                      onChange={(e) => {
                        setAuthPassword(e.target.value);
                        if (passwordError) setPasswordError('');
                        clearLoginFeedback('password');
                      }}
                      className={fieldClass(passwordHasError)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-emerald-400 hover:text-lime-400 transition-colors cursor-pointer focus:outline-none"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {passwordError && <p className="text-[11px] text-red-400 pl-4 font-semibold">{passwordError}</p>}
                  {su && <p className="text-[11px] text-emerald-300/80 pl-4">Minimum 8 characters, including numbers and symbols.</p>}
                </div>
                {!su && (
                  <div className="flex justify-end pr-1">
                    <button
                      type="button"
                      onClick={() => { setAuthMode('forgot'); }}
                      className="text-xs font-semibold text-emerald-300 hover:text-lime-400 underline underline-offset-4 cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting || cooldown > 0}
                  className="veyns-neu-btn w-full mt-2 bg-lime-400 hover:bg-lime-500 text-black font-extrabold text-base py-4 rounded-full transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? 'Please wait...' : cooldown > 0 ? `Try again in ${cooldown}s` : (su ? 'Create an Account' : 'Log In')}
                </button>
              </div>
            </div>
          </form>
        </div>
      );
    };

    const desktopScreen = (
      <div className="min-h-screen bg-[#03120d] text-white flex flex-col items-center justify-center p-4">
        {styleTag}
        <div className="veyns-neu-card relative w-full max-w-4xl h-[640px] overflow-hidden rounded-[2rem]">
          {/* Form half: Sign In or Sign Up form. Slides from the left half to the right half, under the logo panel. */}
          <div
            className={`absolute top-0 left-0 w-1/2 h-full z-10 flex flex-col items-center justify-center px-12 py-10 overflow-y-auto ${
              isSignUp ? 'translate-x-full' : ''
            }`}
            style={slideStyle}
          >
            {renderForm(formIsSignUp)}
          </div>

          {/* Logo panel: sits on top, covers one half, slides to the other half */}
          <div
            className={`absolute top-0 left-1/2 w-1/2 h-full z-20 overflow-hidden bg-[#051813] flex flex-col items-center justify-center px-12 py-10 text-center ${
              isSignUp ? '-translate-x-full' : ''
            }`}
            style={{ ...slideStyle, boxShadow: '0 0 34px rgba(0,0,0,.55)' }}
          >
            <div className="veyns-neu-circle absolute -top-32 left-1/4 h-60 w-60" />
            <div className="veyns-neu-circle absolute -bottom-44 -right-10 h-72 w-72" />
            <div className="relative z-10 flex flex-col items-center space-y-4">
              <img src={veynsSymbol} alt="VEYNS. Symbol" className="h-60 w-60 object-contain" />
              <h3 className="font-display text-2xl font-extrabold tracking-tight text-white">
                {isSignUp ? 'WELCOME BACK' : <>WELCOME TO <span className="text-lime-400">VEYNS.</span></>}
              </h3>
              <p className="text-xs text-emerald-300/80 max-w-[14rem] leading-relaxed">
                {isSignUp ? 'Already have an account? Sign in and keep your stamps growing.' : 'New here? Create an account and start collecting loyalty stamps.'}
              </p>
              <button
                type="button"
                onClick={() => switchMode(!isSignUp)}
                className="veyns-neu-btn bg-lime-400 hover:bg-lime-500 text-black font-extrabold text-xs px-12 py-3.5 rounded-full uppercase tracking-widest transition cursor-pointer"
              >
                {isSignUp ? 'Sign In' : 'Sign Up'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );

    return isDesktop ? desktopScreen : renderMobile();
  }

  // Forgot password
  if (authMode === 'forgot') {
    return (
      <div className="min-h-screen bg-[#03120d] text-white flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#051813] border border-emerald-800/80 rounded-3xl p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-1">
            <h2 className="font-display text-2xl font-extrabold text-white flex items-center justify-center gap-2">
              <KeyRound className="h-6 w-6 text-lime-400" /> Password Recovery
            </h2>
            <p className="text-xs text-emerald-300/80">
              Enter your account email. Supabase will send a recovery link.
            </p>
          </div>
          {forgotSuccess ? (
            <div className="bg-[#061d16] border border-lime-400/60 rounded-2xl p-6 text-center space-y-2">
              <CheckCircle2 className="h-10 w-10 text-lime-400 mx-auto" />
              <p className="font-bold text-lime-400 text-sm">Check your email for the recovery link.</p>
              <p className="text-xs text-emerald-300">Use that link to choose a new password securely.</p>
            </div>
          ) : (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-lime-400 uppercase tracking-wider">Account email</label>
                <input 
                  type="email" 
                  required 
                  placeholder="Enter your email address" 
                  value={forgotEmailInput}
                  onChange={(e) => setForgotEmailInput(e.target.value)}
                  className="w-full rounded-xl border border-emerald-800/80 bg-[#041913] px-3.5 py-2.5 text-xs text-white placeholder:text-emerald-600 focus:outline-none focus:border-lime-400" 
                />
              </div>
              <Button
                type="submit"
                className="w-full bg-lime-400 hover:bg-lime-500 text-black font-extrabold py-3 rounded-xl text-xs transition-all shadow-lg mt-2 cursor-pointer"
              >
                Send Recovery Link
              </Button>
              <button
                type="button"
                onClick={() => setAuthMode('regular')}
                className="w-full text-center text-xs font-semibold text-emerald-400 hover:text-white pt-2 cursor-pointer"
              >
                ← Back to Login
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return null;
}

export function ResetPasswordDialog({ onFinished }) {
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    // Step REC-2: same rule as sign-up (8+ characters, a number and a symbol).
    if (!validatePasswordStrength(newPassword)) {
      setResetError('Use at least 8 characters, including a number and a symbol.');
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setResetError(error.message);
    } else {
      setResetSuccess(true);
      setTimeout(() => {
        onFinished();
        setResetSuccess(false);
        setNewPassword('');
      }, 2000);
    }
  };

  return (
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
        <div className="bg-[#051813] border border-emerald-800/80 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl">
          <h3 className="font-display text-xl font-extrabold text-white text-center uppercase tracking-wide">
            Set New Password
          </h3>
          <p className="text-xs text-emerald-300 text-center">
            Enter your new password below to regain access to your VEYNS account.
          </p>
          {resetSuccess ? (
            <div className="bg-lime-950/60 border border-lime-500/40 rounded-xl p-3 text-center text-xs text-lime-400 font-bold">
              Password updated successfully! Redirecting...
            </div>
          ) : (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-lime-400 uppercase tracking-wider block mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters, with a number and a symbol"
                  required
                  className="w-full bg-[#04140f] border border-emerald-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-lime-400 font-bold"
                />
              </div>
              {resetError && (
                <p className="text-[11px] font-bold text-red-400 text-center">{resetError}</p>
              )}
              <button
                type="submit"
                className="w-full bg-lime-400 hover:bg-lime-500 text-black font-extrabold text-xs py-3 rounded-xl uppercase tracking-wider transition cursor-pointer"
              >
                Update Password
              </button>
            </form>
          )}
        </div>
      </div>
  );
}

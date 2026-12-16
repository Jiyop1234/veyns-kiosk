// @ts-nocheck
// Checkout — the whole checkout dialog and everything behind it (Step 5).
// Moved out of ordering-counter.tsx. Look and behavior are unchanged.
// Owns: delivery/pickup, scheduling and slot capacity, the delivery map and fee, promo/voucher codes and discounts,
// placing the order through the Supabase RPC, and the confirmation screen.
// Step 16H: the checkout is a full page (Order Summary), no longer a dialog; it is opened from the cart (phone and desktop).
// Step P14-2: no milestone auto-discount any more. A milestone reward is claimed as a voucher and typed here like any other code.
// Step 23: the step panels (the CARD constant, used by every panel of the Contact, Delivery and Summary steps, phone and desktop) have no outline and no panel colour: they sit on the page background. The fields, tiles and buttons inside keep their own looks. The order-confirmation screen panels (after paying) are unchanged.
// Step 23B: on the Summary step 'Place order' is now the same height as 'Back' (both h-12 = 48px); it was h-14 (56px).
// Step 23C: each order line in 'Your order' is its own panel (same fill as the fields, 8 between panels; the quantity box inside uses the page colour so it still shows). Vouchers (the available voucher rows and the applied voucher chips) are outline only, no fill.
// Step 16I: the Order Summary page is now three steps (Contact, Delivery, Summary) with a connected progress bar, and a new look (spacing, type and surface rules in the CARD/FIELD constants below).
// OrderingCounter keeps the data this file only receives as props: the promo list, loyalty stamps, the clock tick, and the open flag.
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Camera, Check, CreditCard, Facebook, Instagram, MapPin, Minus, Plus, Search, ShoppingBag, Star, Trash2, Truck, User, History, Award, AlertTriangle, XCircle, Clock, Navigation, Calendar, UserPlus, Ticket, X, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatPeso } from '@/lib/menu-data';
import { getPromoStatus, getPromoEndMs } from '@/lib/promo-campaigns';
import { useCart } from '@/lib/cart';
import { isGuestUser } from '@/components/store/profile-page';
import { supabase } from '@/lib/supabase';
import { requestCustomerGeocode } from '@/lib/order-geocode';
import { placeOrder } from '@/lib/place-order';
import { useTimeSlots, slotHasEnded, slotOrderBlock, isStoreOpenNow, todayKeyManila, useMinuteTick, STORE_OPEN_LABEL } from '@/lib/time-slots';

// Step 16H: the checkout is a full page now (not a dialog). These stand in for the dialog's title and description, with the same look.
const DialogTitle = ({ className, children }: any) => <h2 className={className}>{children}</h2>;
const DialogDescription = ({ className, children }: any) => <p className={className}>{children}</p>;

// Step 16I: look of the checkout (one place, so every field and card matches).
// Spacing uses an 8 / 16 / 24 scale: 8 inside a group, 24 between groups, 16 page margin and card padding.
// Surfaces: Base #03120d (page) -> Primary #061d16 (cards) -> Elevated #0b2b21 (fields, tiles, rows).
// Radii are concentric: a card is 24 with 16 padding, so what sits inside it is 8. Buttons outside a card are 16.
// Colors (60:30:10): dark green is the main color, emerald surfaces and text are the second, lime is only for the main action, the current step, the selection and the total.
const CARD = 'rounded-[24px] bg-transparent p-4';
const FIELD = 'h-12 w-full rounded-[8px] bg-[#0b2b21] px-4 text-base text-white placeholder:text-emerald-100/40 focus:outline-none focus:border-lime-400 border';
const LABEL = 'block text-xs font-semibold uppercase tracking-[0.08em] text-emerald-300/80';
const H2 = 'text-xl font-bold leading-tight tracking-tight text-white';
const BODY = 'text-sm leading-relaxed text-emerald-100/70';
const NOTE = 'text-xs leading-relaxed text-emerald-100/60';
const CTA = 'h-12 w-full rounded-[16px] bg-lime-400 px-4 text-base font-extrabold text-black transition-colors hover:bg-lime-300 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';
const GHOST = 'h-12 rounded-[16px] border border-emerald-800 px-6 text-base font-semibold text-emerald-100 transition-colors hover:border-lime-400/60 cursor-pointer';
const SMALL_BTN = 'inline-flex h-12 w-full items-center justify-center gap-2 rounded-[8px] border border-emerald-700/80 bg-[#0b2b21] px-4 text-sm font-bold text-emerald-100 transition-colors hover:border-lime-400/60 cursor-pointer';
const tile = (selected: boolean, disabled = false) =>
  `min-h-12 rounded-[8px] border px-4 text-sm font-semibold transition-colors ${
    disabled
      ? 'cursor-not-allowed border-red-900/60 bg-red-950/30 text-red-300/60'
      : selected
      ? 'cursor-pointer border-lime-400 bg-[#0b2b21] text-lime-400'
      : 'cursor-pointer border-emerald-800/70 bg-[#0b2b21]/50 text-emerald-100 hover:border-lime-400/50'
  }`;

// Step 16I: the progress bar. Finished steps are joined to the next one by a lime line; tap a finished step to go back to it.
function CheckoutStepper({ step, maxStep, onGo }: { step: number; maxStep: number; onGo: (n: number) => void }) {
  const labels = ['Contact', 'Delivery', 'Summary'];
  return (
    <nav aria-label="Checkout progress" className="flex items-start">
      {labels.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const current = n === step;
        const reachable = n <= maxStep;
        return (
          <React.Fragment key={label}>
            {i > 0 && <div aria-hidden="true" className={`mt-4 h-0.5 flex-1 rounded-full ${n <= step ? 'bg-lime-400' : 'bg-emerald-800/70'}`} />}
            <button
              type="button"
              disabled={!reachable}
              onClick={() => onGo(n)}
              aria-current={current ? 'step' : undefined}
              className={`flex w-20 flex-col items-center gap-1 ${reachable ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-bold ${
                  done ? 'border-lime-400 bg-lime-400 text-black' : current ? 'border-lime-400 bg-[#0b2b21] text-lime-400' : 'border-emerald-800 bg-[#0b2b21] text-emerald-100/50'
                }`}
              >
                {done ? <Check className="h-4 w-4" /> : n}
              </span>
              <span className={`text-xs font-semibold ${current ? 'text-white' : done ? 'text-emerald-100' : 'text-emerald-100/40'}`}>{label}</span>
            </button>
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export function Checkout({
  open,
  onOpenChange,
  resetKey,
  currentUser,
  setOrderHistory,
  onOrderPlacedSuccess,
  onOpenRegister,
  nowTimestamp,
  availablePromos,
  loadPromosFromCloud,
  stamps,
  loyaltyStatus,
  onFinished
}: any) {
  const { add, lines, setLineQty, remove, clear, total } = useCart();
  const isGuest = isGuestUser(currentUser);
  // Voucher codes this account has already successfully redeemed (the database re-checks this at checkout)
  const [redeemedCodes, setRedeemedCodes] = useState<string[]>([]);

  // Slot capacities & Fully Booked states
  const [slotCapacities, setSlotCapacities] = useState<Record<string, any>>({});
  // Must match the default max bowls used by your place_order database function.
  const DEFAULT_MAX_BOWLS = 10;
  const SLOT_FULL_MSG = 'Sorry! This time slot is already fully booked. Please select another available schedule.';
  const cartBowlsNeeded = lines.reduce((s: number, l: any) => s + (Number(l.qty) || 0), 0);
  const getSlotStatus = (dateKey: string, slot: string) => {
    const info: any = Object.values(slotCapacities || {}).find((x: any) => x.slot_time === slot && x.date_key === dateKey);
    const max = Number(info?.max_bowls) || DEFAULT_MAX_BOWLS;
    const booked = Number(info?.booked_bowls) || 0;
    const left = Math.max(0, max - booked);
    const closed = !!(info?.is_fully_booked || info?.is_manually_fully_booked);
    const full = closed || left <= 0;
    // not full, but fewer bowls left than this cart needs: the database would reject it, so do not offer it
    const short = !full && cartBowlsNeeded > 0 && left < cartBowlsNeeded;
    return { left, full, short };
  };

  // "Order Today" rules (Asia/Manila): the store opens at 12 noon, and orders for a time slot close
  // 1 hour before it starts, so Order Today only works while at least one slot can still be booked.
  const nowTick = useMinuteTick();
  const timeSlots = useTimeSlots(); // edited by staff (live)
  const storeOpenNow = isStoreOpenNow(nowTick);
  const todayKeyNow = todayKeyManila(nowTick);
  const slotIsBookable = (dateKey: string, slot: string) =>
    slotOrderBlock(dateKey, slot, nowTick) === null && !getSlotStatus(dateKey, slot).full && !getSlotStatus(dateKey, slot).short;
  const todayHasBookableSlot = timeSlots.some((slot) => slotOrderBlock(todayKeyNow, slot, nowTick) === null);
  const orderTodayOpen = storeOpenNow && todayHasBookableSlot;

  // This account's successful redemptions (RLS only returns the signed-in customer's own rows)
  const loadMyRedemptions = async () => {
    try {
      if (!currentUser || isGuest || !currentUser.authUserId) { setRedeemedCodes([]); return; }
      const { data } = await supabase
        .from('promo_redemptions')
        .select('promo_code')
        .eq('user_id', currentUser.authUserId)
        .eq('status', 'redeemed');
      setRedeemedCodes(Array.from(new Set((data || []).map((r: any) => String(r.promo_code).toUpperCase()))));
    } catch (e) { /* the database still enforces the rule at checkout */ }
  };

    // Load slot capacities from Supabase
  const loadSlotCapacities = async () => {
    try {
      const { data, error } = await supabase
        .from('slot_capacities')
        .select('*');

      if (error) {
        console.error('Error fetching slot capacities:', error);
        return;
      }

      if (data) {
        const capacitiesMap: Record<string, any> = {};
        data.forEach((slot: any) => {
          const key = `${slot.date_key}_${slot.slot_time}`;
          capacitiesMap[key] = slot;
        });
        setSlotCapacities(capacitiesMap);
      }
    } catch (err) {
      console.error('Failed to load slot capacities:', err);
    }
  };

  // Slot capacities: initial load, live updates from Supabase Realtime, and storage-triggered refresh.
  useEffect(() => {
    loadSlotCapacities();

    const slotsChannel = supabase
      .channel('public_slot_capacities_counter_' + Math.random())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'slot_capacities' }, () => {
        loadSlotCapacities();
      });
    slotsChannel.subscribe();

    const handleStorageChange = () => {
      loadSlotCapacities();
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      supabase.removeChannel(slotsChannel);
    };
  }, []);

  // Expired vouchers are removed from the order every second (same clock as the voucher countdowns).
  useEffect(() => {
    setAppliedPromos((prev) =>
      prev.filter((p) => {
        const endMs = getPromoEndMs(p);
        return endMs === null || nowTimestamp < endMs;
      })
    );
  }, [nowTimestamp]);

  // Step 16H-FIX: declared here, before the effects below that list it in their dependency arrays.
  // (It used to be declared much further down; the built site then crashed with "Cannot access ... before initialization" and showed a blank screen.)
  const [orderPlaced, setOrderPlaced] = useState(false);

  // Opening the checkout always starts from the order form, never from an old confirmation screen.
  useLayoutEffect(() => {
    if (open) setOrderPlaced(false);
  }, [open]);
  // Step 16H: the confirmation starts at the top of the page.
  useEffect(() => {
    if (orderPlaced) window.scrollTo({ top: 0, behavior: 'auto' });
  }, [orderPlaced]);

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromos, setAppliedPromos] = useState<any[]>([]); // Stacking multiple vouchers
  const [promoError, setPromoError] = useState('');
  const [claimedVouchersState, setClaimedVouchersState] = useState<{ [code: string]: number }>({});

  // If the cart shrinks below a voucher's minimum purchase, remove it so checkout never submits a promo the server will reject.
  useEffect(() => {
    const belowMin = appliedPromos.filter((p) => Number(p.minPurchase || 0) > 0 && total < Number(p.minPurchase));
    if (belowMin.length > 0) {
      setAppliedPromos((prev) => prev.filter((p) => !belowMin.some((b) => b.code === p.code)));
      setPromoError(`Removed ${belowMin.map((b) => b.code).join(', ')}: the order is below its minimum purchase.`);
    }
  }, [total, appliedPromos]);


  const [fulfillment, setFulfillment] = useState<'pickup' | 'delivery'>('delivery');
  const [deliveryOption, setDeliveryOption] = useState<'our' | 'maxim'>('our');

  // Order Type & Scheduling States
  const [orderType, setOrderType] = useState<'today' | 'reservation'>(orderTodayOpen ? 'today' : 'reservation');
  const [todayTimeSlot, setTodayTimeSlot] = useState('12:00 PM - 1:00 PM');
  const [reservationDate, setReservationDate] = useState('');
  const [reservationTime, setReservationTime] = useState('12:00 PM - 1:00 PM');

  // Time slots are edited by staff (live). Keep the current choice valid when they change.
  useEffect(() => {
    if (timeSlots.length === 0) return;
    setTodayTimeSlot((p) => (timeSlots.includes(p) ? p : timeSlots[0]));
    setReservationTime((p) => (timeSlots.includes(p) ? p : timeSlots[0]));
  }, [timeSlots]);

  // Keep the chosen slots valid: skip slots that already ended, are inside the 1-hour order cutoff, or are full.
  useEffect(() => {
    if (orderType !== 'today') return;
    if (slotIsBookable(todayKeyNow, todayTimeSlot)) return;
    const next = timeSlots.find((s) => slotIsBookable(todayKeyNow, s));
    setTodayTimeSlot(next || '');
  }, [orderType, todayTimeSlot, timeSlots, slotCapacities, nowTick]);

  useEffect(() => {
    if (!reservationDate) return;
    if (slotIsBookable(reservationDate, reservationTime)) return;
    const next = timeSlots.find((s) => slotIsBookable(reservationDate, s));
    setReservationTime(next || '');
  }, [reservationDate, reservationTime, slotCapacities, timeSlots, nowTick]);

  // If the store closes / the last slot of the day is gone while "Order Today" is selected, switch to Reservation.
  useEffect(() => {
    if (!orderTodayOpen && orderType === 'today') setOrderType('reservation');
  }, [orderTodayOpen, orderType]);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Pre-fill the account's verified contact, while leaving the checkout inputs editable.
  const lastPrefilledIdentifierRef = useRef<string | null>(null);
  useEffect(() => {
    if (isGuest) {
      lastPrefilledIdentifierRef.current = null;
      return;
    }
    const identifier = String(currentUser?.identifier || '').trim();
    if (!identifier || lastPrefilledIdentifierRef.current === identifier) return;
    lastPrefilledIdentifierRef.current = identifier;
    if (identifier.includes('@')) {
      setCustomerEmail(identifier);
      setCustomerPhone('');
    } else {
      setCustomerPhone(identifier);
      setCustomerEmail('');
    }
  }, [currentUser?.identifier, isGuest]);
  // Step 16I: which of the three steps is showing, and the furthest one reached (finished steps can be tapped to go back).
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  // Pick-up name starts as the contact name; once the customer edits it (someone else is picking up) it stops following.
  const [pickupName, setPickupName] = useState('');
  const [pickupNameEdited, setPickupNameEdited] = useState(false);
  useEffect(() => {
    if (!pickupNameEdited) setPickupName(customerName);
  }, [customerName, pickupNameEdited]);
  // Each step starts at the top of the page.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [step]);

  const [customerLocation, setCustomerLocation] = useState('');
  const [nearestLandmark, setNearestLandmark] = useState('');

  // Distance & Delivery Fee states
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number | null>(null);
  const [deliveryCoordinates, setDeliveryCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [calculatedDeliveryFee, setCalculatedDeliveryFee] = useState<number>(0);
  const [isPinning, setIsPinning] = useState(false);
  // Step 16I: the address can be filled from the pin. Once the customer types their own address, the pin stops overwriting it.
  const [addressLoading, setAddressLoading] = useState(false);
  const [addressFromPin, setAddressFromPin] = useState(false);
  const addressTouchedRef = useRef(false);
  const addressRequestRef = useRef(0);

  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerInstanceRef = useRef<any>(null);
  const geocodeTimeoutRef = useRef<any>(null);

  // SECTION 10: Delivery map references, store coordinates, distance calculation, and delivery-fee calculation.
  // TRUE STORE COORDINATES (Center Origin = 0.0 km)
  const STORE_LAT = 10.359511;
  const STORE_LNG = 123.952739;

  const calculateDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const computeFeeFromKm = (km: number) => {
    if (km < 1.0) return 0; // Under 1km is free
    if (km <= 2.0) return 40; // 1km through 2km = ₱40 fixed
    const succeedingKm = km - 2.0;
    return 40 + Math.ceil(succeedingKm) * 5; // ₱40 base + ₱5 per succeeding km
  };

  useEffect(() => {
    if (open && fulfillment === 'delivery' && isPinning && step === 2) {
      if (!window.L) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);

        const script = document.createElement('script');
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        script.onload = initMap;
        document.body.appendChild(script);
      } else {
        setTimeout(initMap, 100);
      }
    }
  }, [open, fulfillment, isPinning, step]);

  // Tear down the map whenever its container leaves the page, so it can be rebuilt cleanly next time.
  useEffect(() => {
    if (!(open && fulfillment === 'delivery' && isPinning && step === 2) && mapInstanceRef.current) {
      try { mapInstanceRef.current.remove(); } catch (e) {}
      mapInstanceRef.current = null;
      markerInstanceRef.current = null;
    }
  }, [open, fulfillment, isPinning, step]);

  // SECTION 11: Initialize the delivery map and allow customers to choose a delivery location.
  const initMap = () => {
    if (!mapRef.current) return;
    // If an old map exists but its container was removed from the page (e.g. switched to Pick Up and back), discard it and rebuild.
    if (mapInstanceRef.current) {
      if (mapInstanceRef.current.getContainer && mapInstanceRef.current.getContainer() === mapRef.current) return;
      try { mapInstanceRef.current.remove(); } catch (e) {}
      mapInstanceRef.current = null;
      markerInstanceRef.current = null;
    }
    const L = window.L;
    if (!L) return;

    const customIcon = L.divIcon({
      className: 'custom-map-marker',
      html: '<div style="background-color: #a3e635; width: 20px; height: 20px; border-radius: 50%; border: 3px solid #000; box-shadow: 0 0 10px rgba(0,0,0,0.5);"></div>',
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });

    const startLat = deliveryCoordinates ? deliveryCoordinates.lat : STORE_LAT;
    const startLng = deliveryCoordinates ? deliveryCoordinates.lng : STORE_LNG;
    const map = L.map(mapRef.current).setView([startLat, startLng], deliveryCoordinates ? 16 : 15);
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    const customerInitialLat = startLat;
    const customerInitialLng = startLng;

    const marker = L.marker([customerInitialLat, customerInitialLng], { draggable: true, icon: customIcon }).addTo(map);
    marker.bindPopup('<b>Tap the map or drag me to drop your delivery pin</b>').openPopup();
    markerInstanceRef.current = marker;

    marker.on('dragend', async () => {
      const pos = marker.getLatLng();
      await processSelectedCoordinates(pos.lat, pos.lng);
    });

    map.on('click', async (e: any) => {
      marker.setLatLng(e.latlng);
      await processSelectedCoordinates(e.latlng.lat, e.latlng.lng);
    });

    setTimeout(() => { try { map.invalidateSize(); } catch (e) {} }, 150);
  };

  // SECTION 12: Process selected coordinates and calculate delivery costs.
  // Step 16I: the pin now fills the address box for the customer (they can edit it, and their own typing is never overwritten).
  // The server still makes its own staff-only map address from the saved pin; that is unchanged.
  const reverseGeocodeAddress = async (lat: number, lng: number) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=' + lat + '&lon=' + lng, { signal: ctrl.signal });
      if (!res.ok) return '';
      const data = await res.json();
      const a = data?.address || {};
      const parts = [a.house_number, a.road, a.neighbourhood || a.suburb || a.quarter, a.village || a.city_district, a.city || a.town || a.municipality]
        .filter(Boolean)
        .filter((p: string, i: number, all: string[]) => all.indexOf(p) === i);
      return parts.length ? parts.join(', ') : String(data?.display_name || '');
    } catch (e) {
      return '';
    } finally {
      clearTimeout(timer);
    }
  };
  const handleAddressTyped = (value: string) => {
    setCustomerLocation(value);
    addressTouchedRef.current = value.trim() !== '';
    setAddressFromPin(false);
  };
  const processSelectedCoordinates = async (lat: number, lng: number) => {
    setDeliveryCoordinates({ lat, lng });
    const dist = calculateDistanceKm(STORE_LAT, STORE_LNG, lat, lng);
    const roundedDist = Number(dist.toFixed(3));
    setDeliveryDistanceKm(roundedDist);

    const fee = computeFeeFromKm(dist);
    setCalculatedDeliveryFee(fee);

    if (geocodeTimeoutRef.current) clearTimeout(geocodeTimeoutRef.current);

    // Fill the address from the pin, unless the customer already typed their own.
    if (!addressTouchedRef.current) {
      const requestId = ++addressRequestRef.current;
      setAddressLoading(true);
      const text = await reverseGeocodeAddress(lat, lng);
      if (requestId === addressRequestRef.current) {
        setAddressLoading(false);
        if (text && !addressTouchedRef.current) {
          setCustomerLocation(text);
          setAddressFromPin(true);
        }
      }
    }
  };

  const handleUseCurrentGPS = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }
    setIsPinning(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        if (mapInstanceRef.current && markerInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 16);
          markerInstanceRef.current.setLatLng([lat, lng]);
        }
        await processSelectedCoordinates(lat, lng);
      },
      () => {
        alert('Unable to retrieve your location. Please type your address or drop a pin on the map.');
      }
    );
  };

  // SECTION 13: Order-history writes (the list itself is owned by StorePage).
  const setHistoryList = setOrderHistory;


  // Refresh this account's redeemed vouchers when the account changes and after every order
  useEffect(() => { void loadMyRedemptions(); }, [currentUser?.authUserId, isGuest, orderPlaced]);
  const [placedOrderDetails, setPlacedOrderDetails] = useState(null);

  useEffect(() => {
    if (resetKey !== undefined) {
      setAppliedPromos([]);
      setPromoInput('');
    }
  }, [resetKey]);

  // SECTION 15: Create orders only through the server-validated Supabase RPC.
  const orderIdempotencyKeyRef = useRef<string>((typeof crypto !== 'undefined' && (crypto as any).randomUUID) ? (crypto as any).randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));
  const placingOrderRef = useRef(false);

  // Checkout validation: required fields turn red after the customer taps "Confirm & Place Order".
  const [showErrors, setShowErrors] = useState(false);
  const getMissingFields = () => {
    const m: string[] = [];
    if (!String(customerName || '').trim()) m.push('customerName');
    if (!/^\S+@\S+\.\S+$/.test(String(customerEmail || '').trim())) m.push('customerEmail');
    // Step 16I: the phone number is optional now.
    if (fulfillment === 'delivery') {
      if (deliveryOption === 'our' && !deliveryCoordinates) m.push('deliveryPin');
      if (!String(customerLocation || '').trim()) m.push('customerLocation');
      if (!String(nearestLandmark || '').trim()) m.push('nearestLandmark');
    }
    if (orderType === 'reservation' && !reservationDate) m.push('reservationDate');
    // a slot that is full / closed / too small for this cart must never be submitted
    if (orderType === 'reservation' && reservationDate && !slotIsBookable(reservationDate, reservationTime)) m.push('reservationTime');
    if (orderType === 'today' && !(fulfillment === 'delivery' && deliveryOption === 'maxim') && !slotIsBookable(todayKeyNow, todayTimeSlot)) m.push('todayTimeSlot');
    return m;
  };
  const errCls = (key: string, normal = 'border-emerald-800/80') =>
    showErrors && getMissingFields().includes(key) ? 'border-red-500 ring-2 ring-red-500/50' : normal;
  // Step 16I: moving between the three steps. Continue checks only the fields of the step you are leaving.
  const STEP_FIELDS: Record<number, string[]> = {
    1: ['customerName', 'customerEmail'],
    2: ['deliveryPin', 'customerLocation', 'nearestLandmark', 'reservationDate', 'reservationTime', 'todayTimeSlot'],
  };
  const stepOfField = (key: string) => (STEP_FIELDS[1].includes(key) ? 1 : 2);
  const focusField = (key: string) => {
    setTimeout(() => {
      const el = document.querySelector('[data-field="' + key + '"]') as any;
      if (el?.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el?.focus && key !== 'deliveryPin') { try { el.focus({ preventScroll: true }); } catch {} }
    }, 80);
  };
  const goToStep = (n: number) => {
    if (n > maxStep) return;
    setShowErrors(false);
    setStep(n);
  };
  const goNext = (from: number) => {
    const missing = getMissingFields().filter((k) => STEP_FIELDS[from].includes(k));
    if (missing.includes('reservationTime') || missing.includes('todayTimeSlot')) {
      setShowErrors(true);
      alert(SLOT_FULL_MSG);
      void loadSlotCapacities();
      return;
    }
    if (missing.length > 0) {
      setShowErrors(true);
      focusField(missing[0]);
      return;
    }
    setShowErrors(false);
    setStep(from + 1);
    setMaxStep((m) => Math.max(m, from + 1));
  };
  // Who the order is for: the contact name, or the pick-up person when it is a pick up.
  const recipientName = fulfillment === 'pickup' ? (pickupName.trim() || customerName.trim()) : customerName.trim();
  const saveOrderToHistory = async (newOrder: any) => {
    // Calculate total quantity of bowls ordered across all cart lines
    const totalBowlsCount = lines.reduce((sum, line) => sum + (line.qty || 1), 0);
    const targetDateKey = newOrder.orderType === 'reservation' ? reservationDate : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
    const targetSlotTime = newOrder.orderType === 'reservation' ? reservationTime : todayTimeSlot;

    const payload = {
      name: newOrder.name,
      email: newOrder.email,
      phone: newOrder.phone,
      fulfillment: newOrder.fulfillment,
      location: newOrder.location,
      landmark: newOrder.landmark,
      orderType: newOrder.orderType,
      scheduleInfo: newOrder.scheduleInfo,
      dateKey: targetDateKey,
      slotTime: targetSlotTime,
      deliveryLat: deliveryCoordinates?.lat ?? null,
      deliveryLng: deliveryCoordinates?.lng ?? null,
      deliveryFee: newOrder.deliveryFee,
      promoCodesList: isGuest ? [] : newOrder.promoCodesList,
      items: lines.map((line: any) => ({
        menuItemId: line.item.id,
        quantity: line.qty,
        options: (line.customizations || []).map((option: any) => ({ groupId: option.groupId, optionId: option.optionId })),
        customizationsSummary: line.customizationsSummary || '',
      })),
    };

    // Atomic server-side placement: order is numbered, priced, promo-validated and its slot reserved
    // in ONE database transaction. If anything fails nothing is saved (no orphan orders).
    // The idempotency key makes double-clicks / network retries return the same order.
    // Step 5E-2: the order goes through the gateway (POST /api/place-order) instead of straight to the database.
    // The server fills in the customer from the login token and works out prices, fee and promos itself.
    const orderDataRes = await placeOrder({
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      fulfillment: payload.fulfillment,
      location: payload.location,
      landmark: payload.landmark,
      orderType: payload.orderType,
      scheduleInfo: payload.scheduleInfo,
      deliveryOption: newOrder.deliveryOption,
      deliveryLat: payload.deliveryLat,
      deliveryLng: payload.deliveryLng,
      promoCodesList: payload.promoCodesList,
      items: payload.items,
      dateKey: targetDateKey,
      slotTime: targetSlotTime,
      idempotencyKey: orderIdempotencyKeyRef.current
    });
    if (!orderDataRes) throw new Error('Order could not be saved.');
    const placedKey = orderIdempotencyKeyRef.current; // the key of THIS order (a new one is issued below)
    orderIdempotencyKeyRef.current = (typeof crypto !== 'undefined' && (crypto as any).randomUUID) ? (crypto as any).randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);

    // The server generates the ADMIN-ONLY map address from the saved pin. Customers never receive it.
    if (newOrder.fulfillment === 'delivery' && newOrder.deliveryOption === 'our' && orderDataRes.id) {
      void requestCustomerGeocode(String(orderDataRes.id), placedKey);
    }

    const savedOrder = { ...newOrder, orderNumber: orderDataRes.order_number, items: orderDataRes.items, subtotal: Number(orderDataRes.subtotal || newOrder.subtotal), promoDiscount: Number(orderDataRes.promo_discount || 0), promoCode: orderDataRes.promo_code || null, promoCodesList: orderDataRes.promo_code ? String(orderDataRes.promo_code).split(',').map((c: string) => c.trim()) : [], deliveryDiscount: Number(orderDataRes.delivery_discount || 0), deliveryFee: Number(orderDataRes.delivery_fee || newOrder.deliveryFee), total: Number(orderDataRes.total || newOrder.total), deliveryFeePending: !!orderDataRes.delivery_fee_pending };
    
    // Step 5E-4: put the new order at the top of the list on screen. It is no longer copied into the browser's storage;
    // the server keeps the real history (GET /api/my-orders) and the list refreshes from it.
    setHistoryList((previous: any) => [savedOrder, ...(Array.isArray(previous) ? previous : [])]);
    return savedOrder;
  };

  // SECTION 19: Client-side voucher usage tracking and promotion-code interactions.
  // Helper for per-user promo limits tracking
  const getUserVoucherUsageMap = () => {
    try {
      const userKey = currentUser ? (currentUser.identifier || 'guest').toLowerCase().trim() : 'guest';
      const saved = localStorage.getItem(`veyns_user_voucher_uses_${userKey}`);
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  };

  const handleApplyPromoCodeString = (codeToApply: string) => {
    if (isGuest) {
      setPromoError('Promos and vouchers are exclusively available for registered regular customers.');
      return;
    }

    setPromoError('');
    const promos = availablePromos;
    const cleanCode = codeToApply.trim().toUpperCase();
    const found = Array.isArray(promos) ? promos.find((p: any) => p.code.toUpperCase() === cleanCode) : null;

    if (!found) {
      setPromoError('Invalid promo code.');
      return;
    }

    if (appliedPromos.some((p) => p.code.toUpperCase() === cleanCode)) {
      setPromoError('This voucher is already applied.');
      return;
    }

    const promoStatus = getPromoStatus(found, Date.now());
    if (promoStatus === 'disabled') {
      setPromoError('This promo is not currently available.');
      return;
    }
    if (promoStatus === 'scheduled') {
      setPromoError('This promo has not started yet.');
      return;
    }
    if (promoStatus === 'expired') {
      setPromoError('Sorry! This voucher has expired.');
      return;
    }
    // One-time voucher already redeemed by this account (the database checks this again at checkout)
    if (found.perPersonLimit === 1 && redeemedCodes.includes(String(found.code).toUpperCase())) {
      setPromoError('You have already used this voucher. Each account is only allowed to redeem it once.');
      return;
    }
    if (found.minPurchase > 0 && total < found.minPurchase) {
      setPromoError(`This promo needs a minimum order of ${formatPeso(found.minPurchase)}.`);
      return;
    }

    if (found.usageLimit && (found.usageCount || 0) >= found.usageLimit) {
      setPromoError('Sorry! This voucher has reached its maximum redemption limit.');
      return;
    }

    setAppliedPromos((prev) => [...prev, found]);
    setPromoInput('');
  };

  const handleApplyPromo = () => {
    handleApplyPromoCodeString(promoInput);
  };

  const handleRemoveAppliedPromo = (codeToRemove: string) => {
    setAppliedPromos((prev) => prev.filter((p) => p.code !== codeToRemove));
  };

  const handleClaimVoucher = (promo: any) => {
    if (isGuest) {
      alert('Promos and vouchers are exclusively available for registered regular customers. Please log in or create an account!');
      return;
    }

    if (promo.perPersonLimit === 1 && redeemedCodes.includes(String(promo.code).toUpperCase())) {
      alert('You have already used this voucher. Each account is only allowed to redeem it once.');
      return;
    }

    if (promo.usageLimit && (promo.usageCount || 0) >= promo.usageLimit) {
      alert('Sorry! This voucher has reached its maximum redemption limit.');
      return;
    }

    const claimEndMs = getPromoEndMs(promo);
    if (claimEndMs !== null && Date.now() >= claimEndMs) {
      alert('Sorry! This voucher has expired.');
      return;
    }

    handleApplyPromoCodeString(promo.code);
  };

  // SECTION 20: Calculate separate food vs delivery promotion discounts and order totals.
  const rawDeliveryFee = fulfillment === 'delivery' && deliveryOption === 'our' ? calculatedDeliveryFee : 0;
  // No pin dropped: the typed address is used and the store confirms the delivery fee afterwards.
  const deliveryFeePending = fulfillment === 'delivery' && deliveryOption === 'our' && !deliveryCoordinates;

  const calculatePromoDiscounts = () => {
    let foodDiscountRaw = 0;
    let deliveryDiscountRaw = 0;

    appliedPromos.forEach((p) => {
      const isDeliveryTarget = p.targetType === 'delivery' || p.target_type === 'delivery' || p.scope === 'delivery';

      if (isDeliveryTarget) {
        if (p.type === 'percentage') {
          deliveryDiscountRaw += (rawDeliveryFee * p.discountValue) / 100;
        } else {
          deliveryDiscountRaw += p.discountValue;
        }
      } else {
        if (p.type === 'percentage') {
          foodDiscountRaw += (total * p.discountValue) / 100;
        } else {
          foodDiscountRaw += p.discountValue;
        }
      }
    });

    const foodDiscountAmount = Math.min(total, foodDiscountRaw);
    const deliveryDiscountAmount = Math.min(rawDeliveryFee, deliveryDiscountRaw);

    return { foodDiscountAmount, deliveryDiscountAmount };
  };

  const { foodDiscountAmount, deliveryDiscountAmount } = calculatePromoDiscounts();
  const finalDeliveryFee = Math.max(0, rawDeliveryFee - deliveryDiscountAmount);
  const finalCartTotal = Math.max(0, (total - foodDiscountAmount) + finalDeliveryFee);

  const handleConfirmOrder = async () => {
    if (placingOrderRef.current) return; // ignore double-clicks while an order is being saved
    const missing = getMissingFields();
    if (missing.includes('reservationTime') || missing.includes('todayTimeSlot')) {
      setShowErrors(true);
      setStep(2);
      alert(SLOT_FULL_MSG);
      void loadSlotCapacities();
      return;
    }
    if (missing.length > 0) {
      setShowErrors(true);
      setStep(stepOfField(missing[0])); // jump back to the step that has the problem
      focusField(missing[0]);
      return;
    }
    if (orderType === 'today' && !orderTodayOpen) {
      alert(storeOpenNow ? 'No more time slots are available today. Please select a reservation instead.' : 'Store is closed. We will be back at 12 NOON. Please select a reservation instead.'); return;
    }
    const scheduleInfoText = orderType === 'today'
      ? fulfillment === 'delivery'
        ? (deliveryOption === 'our' ? 'Today (' + todayTimeSlot + ') - Personal Delivery' : 'Today - Maxim Delivery (Anytime)')
        : 'Today - Pickup'
      : 'Reservation on ' + (reservationDate || 'Upcoming Date') + ' (' + reservationTime + ')';
    const promoCodesList = isGuest ? [] : appliedPromos.map(p => p.code);
    const orderData = {
      orderNumber: 'Pending', accountNickname: isGuest ? 'Guest User' : (currentUser?.name || 'User'),
      name: recipientName || (currentUser ? currentUser.name : 'Valued Customer'),
      email: customerEmail.trim(), phone: customerPhone,
      location: fulfillment === 'delivery' ? customerLocation : 'Pick Up at Store',
      landmark: fulfillment === 'delivery' ? nearestLandmark : 'N/A', fulfillment, deliveryOption,
      orderType, scheduleInfo: scheduleInfoText, deliveryDistanceKm, deliveryFee: rawDeliveryFee,
      paymentOption: 'Cash on Pickup / Delivery', items: [...lines], subtotal: total,
      promoCode: promoCodesList.length ? promoCodesList.join(', ') : null,
      promoCodesList, promoDiscount: foodDiscountAmount + deliveryDiscountAmount, total: finalCartTotal, date: new Date().toLocaleString(),
    };
    placingOrderRef.current = true;
    try {
      const savedOrder = await saveOrderToHistory(orderData);
      setPlacedOrderDetails(savedOrder);
      setOrderPlaced(true);
      if (onOrderPlacedSuccess) await onOrderPlacedSuccess();
    } catch (error: any) {
      console.error('Order submission failed:', error);
      const msg = String(error?.message || '');
      if (/fully booked|closed by the administrator|valid date and time slot|no longer available/i.test(msg)) {
        alert(SLOT_FULL_MSG);
        void loadSlotCapacities();
      } else if (/Not enough capacity/i.test(msg)) {
        alert(msg + ' Please reduce your order or choose another schedule.');
        void loadSlotCapacities();
      } else {
        alert(msg || 'Unable to place this order. Please try again.');
        // A voucher rule can change while the customer is checking out (limit reached, already used, expired):
        // refresh so the voucher list and the applied vouchers match the database.
        if (/voucher|promo/i.test(msg)) { void loadPromosFromCloud(); void loadMyRedemptions(); }
      }
    } finally {
      placingOrderRef.current = false;
    }
  };

  const handleCloseConfirmation = () => {
    clear();
    setOrderPlaced(false);
    // Step 16H: after the confirmation, go where the page says (the Menu); otherwise just close.
    if (onFinished) onFinished(); else onOpenChange(false);
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setCustomerLocation('');
    setNearestLandmark('');
    setPickupName('');
    setPickupNameEdited(false);
    addressTouchedRef.current = false;
    setAddressFromPin(false);
    setStep(1);
    setMaxStep(1);
    setShowErrors(false);
    setAppliedPromos([]);
    setPromoInput('');
    setDeliveryDistanceKm(null);
    setDeliveryCoordinates(null);
    setCalculatedDeliveryFee(0);
    setIsPinning(false);
  };

  // SECTION 22: Derived values used by the rendered menu, loyalty, and checkout interface.
  const validStampsCount = stamps.filter(s => s.status === 'valid').length;
  const publicVouchersList = availablePromos.filter(p => p.visibility !== 'hidden' && getPromoStatus(p, nowTimestamp) === 'active');

  const isStoreClosedForToday = orderType === 'today' && !orderTodayOpen;

  // Step 16H: the Order Summary is its own page. Nothing is drawn unless it is open; the form and vouchers are kept while you go back to the cart.
  if (!open) return null;

  return (
      <section aria-label="Order summary" className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 text-white sm:px-6">
          {orderPlaced && placedOrderDetails ? (
            <div className="py-4 text-center space-y-4">
              <div className="mx-auto h-14 w-14 bg-lime-400/20 text-lime-400 rounded-full flex items-center justify-center border border-lime-400/50 shadow-lg">
                <Check className="h-7 w-7" />
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-base font-extrabold uppercase tracking-wide">
                  <span className="text-lime-400">THANK YOU FOR YOUR ORDER </span>
                  <span className="text-[#ffb3c6]">OUR BELOVED CUSTOMER.</span>
                </h3>
                <DialogTitle className="font-display text-sm font-semibold text-emerald-200/95 tracking-wide uppercase">
                  Order Invoice
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-300">
                  Reference: <span className="font-extrabold text-lime-400 text-sm">{placedOrderDetails.orderNumber}</span>
                </DialogDescription>
              </div>

              <div className="bg-[#061d16] border border-lime-400/60 rounded-2xl p-4 text-center space-y-3 shadow-xl">
                <div className="flex items-center justify-center gap-2 text-lime-400 font-extrabold text-xs uppercase tracking-wider">
                  <Camera className="h-4 w-4" /> Please Screenshot This Invoice!
                </div>
                <p className="text-xs text-emerald-100 leading-relaxed max-w-sm mx-auto">
                  Take a screenshot and send it to our social pages to finalize your updates:
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    href="https://www.instagram.com/veyns.ubec?psln=MTZjbjBmOGR0bmJldg%3D%3D&utm_source=qr"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 bg-[#082a20] hover:bg-lime-400 hover:text-black text-lime-400 border border-lime-400/50 px-3 py-2 rounded-xl font-bold text-xs transition-all shadow-md"
                  >
                    <Instagram className="h-4 w-4 shrink-0" /> Instagram
                  </a>
                  <a
                    href="https://www.facebook.com/veyns.ubec/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 bg-[#082a20] hover:bg-lime-400 hover:text-black text-lime-400 border border-lime-400/50 px-3 py-2 rounded-xl font-bold text-xs transition-all shadow-md"
                  >
                    <Facebook className="h-4 w-4 shrink-0" /> Facebook
                  </a>
                </div>
              </div>

              <div className="bg-[#041913] border border-emerald-800/80 rounded-xl p-3.5 text-xs space-y-3 text-emerald-200 text-left">
                <div className="border-b border-emerald-900/60 pb-2">
                  <p className="font-bold text-lime-400 text-[11px] uppercase tracking-wider mb-1.5">Ordered Items:</p>
                  <div className="space-y-1">
                    {placedOrderDetails.items.map((itemLine, idx) => (
                      <div key={idx} className="flex flex-col text-white text-[11px]">
                        <div className="flex justify-between">
                          <span>{itemLine.qty}x {itemLine.item?.name || itemLine.name}</span>
                          <span className="font-bold text-lime-400">{formatPeso((itemLine.unitPrice ?? itemLine.item?.price ?? itemLine.price ?? 0) * itemLine.qty)}</span>
                        </div>
                        {itemLine.customizationsSummary && (
                          <p className="text-[10px] text-lime-300 font-mono pl-2">↳ {itemLine.customizationsSummary}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between">
                    <span>Account Nickname:</span>
                    <span className="font-bold text-white">{placedOrderDetails.accountNickname}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Fulfillment:</span>
                    <span className="font-bold text-white uppercase">{placedOrderDetails.fulfillment}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Order Schedule:</span>
                    <span className="font-bold text-lime-400">{placedOrderDetails.scheduleInfo}</span>
                  </div>
                  {placedOrderDetails.fulfillment === 'delivery' && (
                    <>
                      <div className="flex justify-between">
                        <span>Courier:</span>
                        <span className="font-bold text-white uppercase">{placedOrderDetails.deliveryOption === 'our' ? 'Our Delivery' : 'Maxim Courier'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Delivery Distance:</span>
                        <span className="font-bold text-lime-400">{placedOrderDetails.deliveryDistanceKm} km</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Delivery Address:</span>
                        <span className="font-bold text-white text-right max-w-[180px] truncate">{placedOrderDetails.location}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Nearest Landmark:</span>
                        <span className="font-bold text-white">{placedOrderDetails.landmark}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between">
                    <span>Payment Method:</span>
                    <span className="font-bold text-lime-400 uppercase">Cash on Pickup / Delivery</span>
                  </div>
                </div>

                <div className="border-t border-emerald-900/60 pt-2 space-y-1">
                  <div className="flex justify-between text-emerald-200">
                    <span>Food Subtotal:</span>
                    <span className="font-bold text-white">{formatPeso(placedOrderDetails.subtotal)}</span>
                  </div>
                  {!placedOrderDetails.promoCode && (
                    <div className="flex justify-between text-emerald-200">
                      <span>Promo:</span>
                      <span className="font-bold text-white">NA</span>
                    </div>
                  )}
                  {placedOrderDetails.promoDiscount > 0 && (
                    <div className="flex justify-between text-amber-400 font-semibold">
                      <span>Promo Discount ({placedOrderDetails.promoCode}):</span>
                      <span>-{formatPeso(placedOrderDetails.promoDiscount)}</span>
                    </div>
                  )}
                  {placedOrderDetails.fulfillment === 'delivery' && (
                    <div className="flex justify-between text-emerald-200">
                      <span>Delivery Fee{placedOrderDetails.deliveryOption === 'our' ? ` (${placedOrderDetails.deliveryDistanceKm} km)` : ''}:</span>
                      <span className="font-bold text-white">{placedOrderDetails.deliveryOption === 'maxim' ? 'Paid to Maxim app' : placedOrderDetails.deliveryFeePending ? 'To be confirmed' : formatPeso(placedOrderDetails.deliveryFee)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-extrabold text-white pt-1">
                    <span>Total Amount Due:</span>
                    <span className="text-lime-400 text-base">{formatPeso(placedOrderDetails.total)}</span>
                  </div>
                </div>
              </div>

              <Button
                onClick={handleCloseConfirmation}
                className="w-full bg-lime-400 hover:bg-lime-500 text-black font-extrabold py-3 rounded-xl text-xs transition-all shadow-lg mt-2 cursor-pointer"
              >
                Back to Menu
              </Button>
            </div>
          ) : (
            <>
              <header className="mb-6 space-y-1">
                <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white">Checkout</h1>
                <p className={BODY}>Step {step} of 3 · {['Contact info', 'Delivery', 'Order summary'][step - 1]}</p>
              </header>

              <div className="mb-6">
                <CheckoutStepper step={step} maxStep={maxStep} onGo={goToStep} />
              </div>

              {/* ───────────── STEP 1: CONTACT ───────────── */}
              {step === 1 && (
                <div className="space-y-6">
                  <div className={`${CARD} space-y-6`}>
                    <div className="space-y-1">
                      <h2 className={H2}>Contact info</h2>
                      <p className={BODY}>So we can reach you about your order.</p>
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="co-name" className={LABEL}>Customer name</label>
                      <input
                        id="co-name"
                        type="text"
                        autoComplete="name"
                        placeholder="Your full name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        data-field="customerName"
                        className={`${FIELD} ${errCls('customerName')}`}
                      />
                      {showErrors && getMissingFields().includes('customerName') && <p className="text-xs font-semibold text-red-400">Please enter your name.</p>}
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="co-email" className={LABEL}>Email</label>
                      <input
                        id="co-email"
                        type="email"
                        autoComplete="email"
                        placeholder="name@email.com"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        data-field="customerEmail"
                        className={`${FIELD} ${errCls('customerEmail')}`}
                      />
                      {showErrors && getMissingFields().includes('customerEmail') && <p className="text-xs font-semibold text-red-400">Please enter a valid email address.</p>}
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="co-phone" className={LABEL}>Phone number <span className="font-normal normal-case tracking-normal text-emerald-100/50">· Optional</span></label>
                      <input
                        id="co-phone"
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={11}
                        autoComplete="tel"
                        placeholder="09XXXXXXXXX"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                        data-field="customerPhone"
                        className={`${FIELD} ${errCls('customerPhone')}`}
                      />
                    </div>
                  </div>

                  <button type="button" onClick={() => goNext(1)} className={CTA}>Continue to delivery</button>
                </div>
              )}

              {/* ───────────── STEP 2: DELIVERY ───────────── */}
              {step === 2 && (
                <div className="space-y-6">
                  {/* A. Order today or reservation */}
                  <div className={`${CARD} space-y-6`}>
                    <div className="space-y-1">
                      <h2 className={H2}>When do you want it?</h2>
                      <p className={NOTE}>Orders for each time slot close 1 hour before it starts.</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!orderTodayOpen}
                        onClick={() => {
                          if (!orderTodayOpen) {
                            alert(storeOpenNow ? '⚠️ No more time slots are available today. Please select "Reservation" instead.' : '⚠️ Store is closed! We will be back at 12 NOON. Please select "Reservation" instead.');
                            return;
                          }
                          setOrderType('today');
                        }}
                        className={`${tile(orderType === 'today', !orderTodayOpen)} flex items-center justify-center gap-2`}
                      >
                        <Clock className="h-4 w-4 shrink-0" />
                        {orderTodayOpen ? 'Order Today' : (
                          <span className="flex flex-col items-center leading-tight">
                            <span>{storeOpenNow ? 'No slots left today' : 'Today · CLOSED'}</span>
                            {!storeOpenNow && <span className="text-xs font-normal">Back at {STORE_OPEN_LABEL}</span>}
                          </span>
                        )}
                      </button>
                      <button type="button" onClick={() => setOrderType('reservation')} className={`${tile(orderType === 'reservation')} flex items-center justify-center gap-2`}>
                        <Calendar className="h-4 w-4 shrink-0" /> Reservation
                      </button>
                    </div>

                    {orderType === 'today' ? (
                      <div className="space-y-2">
                        <p className={BODY}>
                          {fulfillment === 'delivery' && deliveryOption === 'our'
                            ? 'Pick your delivery time slot (live availability):'
                            : fulfillment === 'delivery' && deliveryOption === 'maxim'
                            ? 'Maxim Courier selected: you can have your order delivered anytime today.'
                            : 'Pick a time slot for pick up:'}
                        </p>
                        {((fulfillment === 'delivery' && deliveryOption === 'our') || fulfillment === 'pickup') && (
                          <div className="grid grid-cols-2 gap-2" data-field="todayTimeSlot">
                            {timeSlots.map((slot) => {
                              const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
                              const { left: bowlsLeft, full: isFullyBooked, short: isShort } = getSlotStatus(todayKey, slot);
                              const slotBlock = slotOrderBlock(todayKey, slot, nowTick);
                              const isDisabled = isFullyBooked || isShort || slotBlock !== null;
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  disabled={isDisabled}
                                  onClick={() => setTodayTimeSlot(slot)}
                                  className={`${isDisabled ? tile(false, true) : todayTimeSlot === slot ? 'min-h-12 cursor-pointer rounded-[8px] border border-lime-400 bg-lime-400 px-2 text-black' : tile(false)} flex flex-col items-center justify-center gap-1 py-2 text-center`}
                                >
                                  <span className="text-sm font-bold">{slot}</span>
                                  <span className="text-xs font-medium leading-tight">
                                    {slotBlock === 'ended' ? '⏰ Past' : slotBlock === 'cutoff' ? '🔒 Orders closed (1 hr before)' : isFullyBooked ? '⛔ Fully Booked' : isShort ? `🟡 Only ${bowlsLeft} bowl${bowlsLeft === 1 ? '' : 's'} left (cart has ${cartBowlsNeeded})` : `🟢 Available (${bowlsLeft} bowls)`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {showErrors && getMissingFields().includes('todayTimeSlot') && <p className="text-xs font-semibold text-red-400">Please choose a time slot that is still available.</p>}
                      </div>
                    ) : (
                      <div className="space-y-6">
                        <div className="space-y-2">
                          <span className={LABEL}>Reservation date</span>
                          <div className="relative">
                            <div data-field="reservationDate" className={`${FIELD} ${errCls('reservationDate')} flex items-center justify-between`}>
                              <span className={reservationDate ? 'font-semibold text-white' : 'text-emerald-100/40'}>
                                {reservationDate ? new Date(reservationDate + 'T00:00:00').toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Tap to choose a date'}
                              </span>
                              <Calendar className="h-4 w-4 text-lime-400" />
                            </div>
                            <input
                              type="date"
                              aria-label="Reservation date"
                              min={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })}
                              value={reservationDate}
                              onChange={(e) => setReservationDate(e.target.value)}
                              onClick={(e) => { try { (e.currentTarget as any).showPicker?.(); } catch {} }}
                              className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0 [color-scheme:dark]"
                            />
                          </div>
                          {showErrors && getMissingFields().includes('reservationDate') && <p className="text-xs font-semibold text-red-400">Please choose a reservation date.</p>}
                        </div>
                        <div className="space-y-2">
                          <label htmlFor="co-res-time" className={LABEL}>Time slot</label>
                          <select
                            id="co-res-time"
                            data-field="reservationTime"
                            value={reservationTime}
                            onChange={(e) => setReservationTime(e.target.value)}
                            className={`${FIELD} ${errCls('reservationTime')}`}
                          >
                            {timeSlots.map((slot) => {
                              const { left: bowlsLeft, full: isFullyBooked, short: isShort } = reservationDate ? getSlotStatus(reservationDate, slot) : { left: DEFAULT_MAX_BOWLS, full: false, short: false };
                              const slotBlock = reservationDate ? slotOrderBlock(reservationDate, slot, nowTick) : null;
                              const isDisabled = isFullyBooked || isShort || slotBlock !== null;
                              const labelText = `${slot} ${slotBlock === 'ended' ? '(Past)' : slotBlock === 'cutoff' ? '(Orders closed)' : isFullyBooked ? '(Fully Booked)' : isShort ? `(Only ${bowlsLeft} left - cart has ${cartBowlsNeeded})` : `(Available: ${bowlsLeft} bowls)`}`;
                              return <option key={slot} value={slot} disabled={isDisabled}>{labelText}</option>;
                            })}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* B. Delivery or pick up */}
                  <div className={`${CARD} space-y-6`}>
                    <h2 className={H2}>Delivery method</h2>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setFulfillment('delivery')} className={`${tile(fulfillment === 'delivery')} flex items-center justify-center gap-2`}>
                        <Truck className="h-4 w-4" /> Delivery
                      </button>
                      <button type="button" onClick={() => setFulfillment('pickup')} className={`${tile(fulfillment === 'pickup')} flex items-center justify-center gap-2`}>
                        <MapPin className="h-4 w-4" /> Pick Up
                      </button>
                    </div>
                  </div>

                  {fulfillment === 'delivery' ? (
                    <div className={`${CARD} space-y-6`}>
                      <div className="space-y-1">
                        <h2 className={H2}>Delivery details</h2>
                        <p className={BODY}>Drop a pin so we can work out your delivery fee.</p>
                      </div>

                      {/* a) GPS / map pin */}
                      <div className="space-y-2">
                        <span className={LABEL}>{deliveryOption === 'our' ? 'Pin on map (required)' : 'Pin on map (optional)'}</span>
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={handleUseCurrentGPS} className={SMALL_BTN}>
                            <Navigation className="h-4 w-4 text-lime-400" /> Use my GPS
                          </button>
                          <button
                            type="button"
                            data-field="deliveryPin"
                            onClick={() => setIsPinning((v) => !v)}
                            className={`${SMALL_BTN} ${errCls('deliveryPin', '')}`}
                          >
                            <MapPin className="h-4 w-4 text-lime-400" /> {isPinning ? 'Hide map' : 'Open map'}
                          </button>
                        </div>
                        {isPinning && (
                          <div className="space-y-2">
                            <div ref={mapRef} className="h-56 w-full overflow-hidden rounded-[8px] border border-emerald-800 bg-black/50" />
                            <p className={NOTE}>Tap the map or drag the marker to your exact spot. You can also use my GPS, then adjust the marker.</p>
                          </div>
                        )}
                        {deliveryCoordinates && <p className="text-xs font-semibold text-lime-400">✓ Pin saved{deliveryDistanceKm !== null ? ` · ${deliveryDistanceKm} km from the store` : ''}</p>}
                        {showErrors && getMissingFields().includes('deliveryPin') && (
                          <p className="text-xs font-semibold text-red-400">Please pin your delivery location. We need it to calculate your delivery fee.</p>
                        )}
                      </div>

                      {/* b) address (filled from the pin when possible) */}
                      <div className="space-y-2">
                        <label htmlFor="co-address" className={LABEL}>Complete delivery address</label>
                        <textarea
                          id="co-address"
                          rows={3}
                          placeholder="House no., street, barangay, city"
                          value={customerLocation}
                          onChange={(e) => handleAddressTyped(e.target.value)}
                          data-field="customerLocation"
                          className={`${FIELD} ${errCls('customerLocation')} h-auto resize-none py-3 leading-relaxed`}
                        />
                        {addressLoading && <p className={NOTE}>Finding the address of your pin…</p>}
                        {!addressLoading && addressFromPin && <p className={NOTE}>Filled in from your pin. Please check it and add your house number.</p>}
                        {showErrors && getMissingFields().includes('customerLocation') && <p className="text-xs font-semibold text-red-400">Please type your complete delivery address.</p>}
                      </div>

                      {/* c) landmark */}
                      <div className="space-y-2">
                        <label htmlFor="co-landmark" className={LABEL}>Nearest landmark</label>
                        <input
                          id="co-landmark"
                          type="text"
                          placeholder="School, church, store…"
                          value={nearestLandmark}
                          onChange={(e) => setNearestLandmark(e.target.value)}
                          data-field="nearestLandmark"
                          className={`${FIELD} ${errCls('nearestLandmark')}`}
                        />
                        {showErrors && getMissingFields().includes('nearestLandmark') && <p className="text-xs font-semibold text-red-400">Please enter your nearest landmark.</p>}
                      </div>

                      {/* courier */}
                      <div className="space-y-2">
                        <span className={LABEL}>Delivery courier</span>
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => setDeliveryOption('our')} className={`${tile(deliveryOption === 'our')} flex flex-col items-start justify-center gap-1 py-2 text-left`}>
                            <span>Our Delivery</span>
                            <span className="text-xs font-normal opacity-80">Fee by distance, fixed time slots</span>
                          </button>
                          <button type="button" onClick={() => setDeliveryOption('maxim')} className={`${tile(deliveryOption === 'maxim')} flex flex-col items-start justify-center gap-1 py-2 text-left`}>
                            <span>Maxim Courier</span>
                            <span className="text-xs font-normal opacity-80">Deliver anytime</span>
                          </button>
                        </div>
                      </div>

                      {deliveryDistanceKm !== null && deliveryOption === 'our' && (
                        <div className="space-y-2 rounded-[8px] border border-lime-400/40 bg-[#0b2b21] p-4 text-sm">
                          <div className="flex justify-between text-emerald-100/80"><span>Distance</span><span className="font-semibold text-white">{deliveryDistanceKm} km</span></div>
                          <div className="flex justify-between text-emerald-100/80">
                            <span>Fee rule</span>
                            <span className="font-semibold text-white">{deliveryDistanceKm < 1 ? 'Free (<1 km)' : deliveryDistanceKm <= 2 ? '₱40 fixed (1-2 km)' : '₱40 base + ₱5 per km after'}</span>
                          </div>
                          <div className="flex justify-between border-t border-emerald-900/60 pt-2 font-bold text-white"><span>Delivery fee</span><span className="text-lime-400">{formatPeso(calculatedDeliveryFee)}</span></div>
                        </div>
                      )}
                      {deliveryOption === 'maxim' && (
                        <p className="rounded-[8px] border border-amber-400/40 bg-[#0b2b21] p-4 text-sm leading-relaxed text-amber-200">
                          The delivery fee is set by the Maxim app and paid separately to the rider. The total here is food only.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className={`${CARD} space-y-6`}>
                      <h2 className={H2}>Pick up details</h2>
                      <div className="space-y-2">
                        <label htmlFor="co-pickup-name" className={LABEL}>Name of the person picking up</label>
                        <input
                          id="co-pickup-name"
                          type="text"
                          placeholder={customerName || 'Name of the person'}
                          value={pickupName}
                          onChange={(e) => { setPickupName(e.target.value); setPickupNameEdited(true); }}
                          data-field="pickupName"
                          className={`${FIELD} ${errCls('pickupName')}`}
                        />
                        <p className={NOTE}>Filled in from your contact name. Change it if someone else will pick up.</p>
                      </div>
                      <div className="space-y-2">
                        <span className={LABEL}>Shop location</span>
                        <p className="text-sm font-semibold leading-relaxed text-white">Consuelo Village, Basak, Mandaue City, Cebu 6014</p>
                        <div className="h-44 w-full overflow-hidden rounded-[8px] border border-emerald-800/80 bg-[#020b08]">
                          <iframe
                            title="Store Pickup Location"
                            className="h-full w-full border-0"
                            loading="lazy"
                            src="https://maps.google.com/maps?q=10.359511%2C%20123.952739&t=&z=16&ie=UTF8&iwloc=&output=embed"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button type="button" onClick={() => goToStep(1)} className={GHOST}>Back</button>
                    <button type="button" onClick={() => goNext(2)} className={CTA}>Continue to summary</button>
                  </div>
                </div>
              )}

              {/* ───────────── STEP 3: ORDER SUMMARY ───────────── */}
              {step === 3 && (
                <div className="space-y-6">
                  {/* your order */}
                  <div className={`${CARD} space-y-4`}>
                    <h2 className={H2}>Your order</h2>
                    {lines.length === 0 ? (
                      <p className={`${BODY} py-4 text-center`}>Your cart is currently empty.</p>
                    ) : (
                      <div className="space-y-2">
                        {lines.map((line) => {
                          const lineKey = line.lineId || line.id || line.item.id;
                          return (
                            <div key={lineKey} className="flex items-center justify-between gap-4 rounded-[8px] bg-[#0b2b21] p-4">
                              <div className="min-w-0 flex-1 space-y-1">
                                <h3 className="text-base font-bold leading-tight text-white">{line.item.name}</h3>
                                {line.customizationsSummary && <p className="font-mono text-xs leading-relaxed text-emerald-300/80">↳ {line.customizationsSummary}</p>}
                                <p className="text-sm font-semibold text-emerald-100">{formatPeso((line.unitPrice ?? line.item.price) * line.qty)}</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="flex items-center rounded-[8px] bg-[#03120d]">
                                  <button
                                    type="button"
                                    aria-label="Decrease quantity"
                                    onClick={() => {
                                      if (line.qty <= 1) {
                                        remove(lineKey);
                                        if (lines.length <= 1) onOpenChange(false);
                                      } else {
                                        setLineQty(lineKey, line.qty - 1);
                                      }
                                    }}
                                    className="flex h-10 w-10 items-center justify-center text-emerald-100 hover:text-white cursor-pointer"
                                  >
                                    <Minus className="h-4 w-4" />
                                  </button>
                                  <span className="w-6 text-center text-sm font-bold text-white">{line.qty}</span>
                                  <button
                                    type="button"
                                    aria-label="Increase quantity"
                                    onClick={() => setLineQty(lineKey, line.qty + 1)}
                                    className="flex h-10 w-10 items-center justify-center text-emerald-100 hover:text-white cursor-pointer"
                                  >
                                    <Plus className="h-4 w-4" />
                                  </button>
                                </div>
                                <button type="button" aria-label="Remove item" onClick={() => { remove(lineKey); if (lines.length <= 1) onOpenChange(false); }} className="flex h-10 w-10 items-center justify-center text-red-400 hover:text-red-300 cursor-pointer">
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* promo code */}
                  {!isGuest && (
                    <div className={`${CARD} space-y-6`}>
                      <div className="space-y-2">
                        <label htmlFor="co-promo" className={LABEL}>Have a promo code?</label>
                        <div className="flex gap-2">
                          <input
                            id="co-promo"
                            type="text"
                            placeholder="e.g. VEYNS2026"
                            value={promoInput}
                            onChange={(e) => setPromoInput(e.target.value)}
                            className={`${FIELD} border-emerald-800/80 uppercase placeholder:normal-case`}
                          />
                          <button type="button" onClick={handleApplyPromo} className="h-12 shrink-0 rounded-[8px] border border-emerald-700/80 bg-[#0b2b21] px-6 text-sm font-bold text-lime-400 transition-colors hover:bg-lime-400 hover:text-black cursor-pointer">
                            Apply
                          </button>
                        </div>
                        {promoError && <p className="text-xs font-semibold text-red-400">{promoError}</p>}
                        {appliedPromos.length > 0 && (
                          <div className="space-y-2 pt-2">
                            <p className="text-xs font-semibold text-lime-400">Applied vouchers (stacked)</p>
                            <div className="flex flex-wrap gap-2">
                              {appliedPromos.map((p) => (
                                <span key={p.code} className="inline-flex items-center gap-2 rounded-[8px] border border-lime-400/40 py-2 pl-4 pr-2 text-xs font-bold text-lime-300">
                                  {p.code} ({p.targetType === 'delivery' ? 'Delivery fee' : 'Food'} - {p.type === 'peso' ? `₱${p.discountValue}` : `${p.discountValue}%`})
                                  <button type="button" aria-label={`Remove ${p.code}`} onClick={() => handleRemoveAppliedPromo(p.code)} className="flex h-8 w-8 items-center justify-center text-lime-400 hover:text-red-400 cursor-pointer">
                                    <X className="h-4 w-4" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {publicVouchersList.length > 0 && (
                        <div className="space-y-2">
                          <span className={`${LABEL} flex items-center gap-2`}><Ticket className="h-4 w-4 text-lime-400" /> Available vouchers · tap Claim to stack</span>
                          <div className="max-h-72 space-y-2 overflow-y-auto">
                            {publicVouchersList.map((promo, pIdx) => {
                              const isAlreadyApplied = appliedPromos.some(p => p.code.toUpperCase() === promo.code.toUpperCase());
                              const isUsedByMe = promo.perPersonLimit === 1 && redeemedCodes.includes(String(promo.code).toUpperCase());
                              const isLimitReached = Boolean(promo.usageLimit) && (promo.usageCount || 0) >= promo.usageLimit;

                              let timeRemainingText = 'Never expires';
                              let isExpired = false;
                              const promoEndMs = getPromoEndMs(promo);
                              if (promoEndMs !== null) {
                                const diff = promoEndMs - nowTimestamp;
                                if (diff <= 0) {
                                  timeRemainingText = 'Expired';
                                  isExpired = true;
                                } else {
                                  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                                  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                                  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                                  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
                                  timeRemainingText = `${days}d ${hours}h ${minutes}m ${seconds}s`;
                                }
                              }
                              const unavailable = isExpired || isAlreadyApplied || isUsedByMe || isLimitReached;

                              return (
                                <div key={pIdx} className="flex items-center justify-between gap-4 rounded-[8px] border border-emerald-800/80 p-4">
                                  <div className="min-w-0 space-y-1">
                                    <p className="text-sm font-bold text-white">{promo.code}{promo.name ? <span className="ml-2 font-medium text-emerald-100/70">{promo.name}</span> : null}</p>
                                    <p className="text-xs text-emerald-100/80">
                                      {promo.targetType === 'delivery' ? 'Delivery discount: ' : 'Food discount: '}
                                      {promo.type === 'peso' ? formatPeso(promo.discountValue) + ' OFF' : `${promo.discountValue}% OFF`}
                                    </p>
                                    {promo.minPurchase > 0 && <p className="text-xs text-emerald-100/60">Min. order {formatPeso(promo.minPurchase)}</p>}
                                    <p className={`font-mono text-xs ${isExpired ? 'font-bold text-red-400' : 'text-amber-300'}`}>⏳ {timeRemainingText}</p>
                                    {isAlreadyApplied && <p className="text-xs text-lime-300">✓ Stacked and applied.</p>}
                                    {isUsedByMe && !isAlreadyApplied && <p className="text-xs text-amber-300">Already used on this account.</p>}
                                    {isLimitReached && !isUsedByMe && <p className="text-xs text-red-400">Redemption limit reached.</p>}
                                  </div>
                                  <button
                                    type="button"
                                    disabled={unavailable}
                                    onClick={() => handleClaimVoucher(promo)}
                                    className={`h-12 shrink-0 rounded-[8px] border px-4 text-sm font-bold transition-colors ${
                                      isExpired
                                        ? 'cursor-not-allowed border-red-800 bg-red-950/40 text-red-400'
                                        : unavailable
                                        ? 'cursor-not-allowed border-emerald-800 text-emerald-100/50'
                                        : 'cursor-pointer border-emerald-700 text-lime-400 hover:bg-lime-400 hover:text-black'
                                    }`}
                                  >
                                    {isExpired ? 'Expired' : isAlreadyApplied ? 'Applied ✓' : isUsedByMe ? 'Used' : isLimitReached ? 'Unavailable' : 'Claim & Stack'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* details recap, each with an Edit shortcut */}
                  <div className={`${CARD} space-y-4`}>
                    <h2 className={H2}>Your details</h2>
                    <div className="divide-y divide-emerald-900/60">
                      <div className="flex items-start justify-between gap-4 py-4 first:pt-0">
                        <div className="min-w-0 space-y-1">
                          <span className={LABEL}>Contact</span>
                          <p className="text-sm font-semibold text-white">{customerName}</p>
                          <p className="break-all text-sm text-emerald-100/70">{customerEmail}{customerPhone ? ` · ${customerPhone}` : ''}</p>
                        </div>
                        <button type="button" onClick={() => goToStep(1)} className="h-10 shrink-0 px-2 text-sm font-bold text-lime-400 cursor-pointer">Edit</button>
                      </div>
                      <div className="flex items-start justify-between gap-4 py-4 last:pb-0">
                        <div className="min-w-0 space-y-1">
                          <span className={LABEL}>{fulfillment === 'delivery' ? (deliveryOption === 'our' ? 'Our delivery' : 'Maxim delivery') : 'Pick up'}</span>
                          <p className="text-sm font-semibold text-white">
                            {orderType === 'today'
                              ? (fulfillment === 'delivery' && deliveryOption === 'maxim' ? 'Today · anytime' : `Today · ${todayTimeSlot}`)
                              : `${reservationDate || 'Date not set'} · ${reservationTime}`}
                          </p>
                          <p className="text-sm text-emerald-100/70">
                            {fulfillment === 'delivery' ? `${customerLocation}${nearestLandmark ? ` (near ${nearestLandmark})` : ''}` : `Picked up by ${recipientName}`}
                          </p>
                        </div>
                        <button type="button" onClick={() => goToStep(2)} className="h-10 shrink-0 px-2 text-sm font-bold text-lime-400 cursor-pointer">Edit</button>
                      </div>
                    </div>
                  </div>

                  {/* the numbers */}
                  <div className={`${CARD} space-y-6`}>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm text-emerald-100/80">
                        <span>Food subtotal</span>
                        <span className="font-semibold text-white">{formatPeso(total)}</span>
                      </div>
                      {foodDiscountAmount > 0 && (
                        <div className="flex items-center justify-between gap-4 text-sm font-semibold text-amber-400">
                          <span>Food promo ({appliedPromos.filter(p => p.targetType !== 'delivery' && p.target_type !== 'delivery' && p.scope !== 'delivery').map(p => p.code).join(', ')})</span>
                          <span>-{formatPeso(foodDiscountAmount)}</span>
                        </div>
                      )}
                      {fulfillment === 'delivery' && (
                        <>
                          <div className="flex items-center justify-between text-sm text-emerald-100/80">
                            <span>Delivery fee {deliveryOption === 'our' && deliveryDistanceKm !== null ? `(${deliveryDistanceKm} km)` : ''}</span>
                            <span className="font-semibold text-white">{deliveryOption === 'maxim' ? 'Paid to Maxim app' : deliveryFeePending ? 'To be confirmed' : formatPeso(rawDeliveryFee)}</span>
                          </div>
                          {deliveryFeePending && <p className="text-xs leading-relaxed text-amber-300">No map pin was dropped, so the store will confirm your delivery fee. It is not included in the total yet.</p>}
                          {deliveryDiscountAmount > 0 && (
                            <div className="flex items-center justify-between gap-4 text-sm font-semibold text-lime-400">
                              <span>Delivery promo ({appliedPromos.filter(p => p.targetType === 'delivery' || p.target_type === 'delivery' || p.scope === 'delivery').map(p => p.code).join(', ')})</span>
                              <span>-{formatPeso(deliveryDiscountAmount)}</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-end justify-between border-t border-emerald-900/60 pt-4">
                      <span className="text-base font-bold text-white">Total amount due</span>
                      <span className="text-3xl font-extrabold leading-none tracking-tight text-lime-400">{formatPeso(finalCartTotal)}</span>
                    </div>

                    <div className="space-y-2">
                      <span className={LABEL}>Payment method</span>
                      <div className="flex items-center gap-4 rounded-[8px] border border-lime-400 bg-[#0b2b21] p-4">
                        <CreditCard className="h-5 w-5 shrink-0 text-lime-400" />
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-white">{fulfillment === 'delivery' ? 'Cash on delivery' : 'Cash on pick up'}</p>
                          <p className={NOTE}>You pay when {fulfillment === 'delivery' ? 'your order arrives' : 'you pick up your order'}.</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <button type="button" onClick={() => goToStep(2)} className={GHOST}>Back</button>
                      <button
                        type="button"
                        disabled={lines.length === 0 || isStoreClosedForToday}
                        onClick={handleConfirmOrder}
                        className={CTA}
                      >
                        {isStoreClosedForToday ? 'Store is closed' : 'Place order'}
                      </button>
                    </div>
                    {showErrors && getMissingFields().length > 0 && (
                      <p className="text-center text-xs font-semibold text-red-400">Please fix the highlighted fields to continue.</p>
                    )}
                    {isStoreClosedForToday && (
                      <p className="text-center text-xs leading-relaxed text-amber-300">The store is closed, but you can still reserve for tomorrow. Go back to Delivery and choose Reservation.</p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
      </section>
  );
}

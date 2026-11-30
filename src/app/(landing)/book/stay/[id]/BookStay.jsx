/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams, useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LIVE, PUBLIC } from "@/lib/query-presets";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import MediaImage, { PHOTO_PLACEHOLDER } from "@/components/ui/media-image";
import dynamic from "next/dynamic";
import { chipCls, darkButtonCls, textButtonCls } from "@/components/booking/styles";
import { SummaryRow } from "@/components/booking/summary-row";
import { bookingGuestSummary } from "@/lib/booking/guests";
import { bookedSet, dayKey, formatStayRange, nightsOf, nightsText } from "@/lib/booking/stay-dates";
import { currentPath, goToLogin } from "@/lib/auth-return";
import { readStoredToken } from "@/lib/session";

import { ArrowLeft, Check, AlertTriangle, Loader2, Clock, Zap } from "lucide-react";
import Link from "next/link";

import { toast } from "sonner";

// Add Razorpay to Window interface
// declare global {
//   interface Window {
//     Razorpay: any
//   }
// }
import { useAuth } from "@/contexts/AuthContext";
import {
  formatINR,
  formatTime12h,
  parseDate,
  parseFiniteNumber,
  parseInteger,
} from "@/lib/format";
import {
  fetchLatestAvailability,
  fetchLatestProperty,
  fetchProperty,
} from "@/lib/api/property";
import { verifyWithRetry } from "@/lib/payment-verify";
import { replaceTo } from "@/lib/nav/back";
const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
// "Change dates" is a rare step here: its calendar (react-day-picker) loads on
// the first open instead of with every checkout.
const StayDatesSheet = dynamic(() => import("@/components/booking/stay-dates-sheet"), { ssr: false });
// The sheets (Radix Dialog) and the guest steppers load right after the page
// renders: only a tap opens them.
const BookingSheet = dynamic(() => import("@/components/booking/booking-sheet").then((m) => m.BookingSheet), { ssr: false });
const GuestSteppers = dynamic(() => import("@/components/booking/guest-steppers"), { ssr: false });

// Function to fetch property data
// Checkout dates arrive as YYYY-MM-DD. They are validated calendar-safely
// (2026-02-31 / 2026-13-40 → null) but the instant kept is UTC midnight via
// new Date("YYYY-MM-DD") — the wire format every existing booking and
// /booking/check-dates already use, so server-side overlap checks stay
// comparable with older bookings.
const paramDate = (raw) =>
  raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && parseDate(raw)
    ? new Date(raw)
    : null;

// Every booked night as "YYYY-MM-DD" (checkout day excluded) — the shape
// /booking/check-dates returns and the stay widget compares against.
const nightKeys = (from, to) => {
  const keys = [];
  for (let t = from.getTime(); t < to.getTime(); t += 86_400_000) {
    keys.push(new Date(t).toISOString().slice(0, 10));
  }
  return keys;
};

// URLSearchParams turns undefined/null into the strings "undefined"/"null";
// drop them instead so the summary page never renders them.
const cleanParams = (obj) =>
  Object.fromEntries(
    Object.entries(obj)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v)]),
  );

// "14 Nov – 15 Nov 2026" for the payment window (toLocaleDateString gave
// "11/14/2026" or "14/11/2026" depending on the phone's settings).
const stayDateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const stayRange = (from, to) => {
  try {
    return stayDateFmt.formatRange(from, to);
  } catch {
    return `${stayDateFmt.format(from)} – ${stayDateFmt.format(to)}`;
  }
};

// Razorpay prefill from the guest's own profile. Only well-formed values are
// passed (a wrong prefill is worse than an empty field); Indian mobile
// numbers get the +91 Razorpay expects.
const razorpayPrefill = (guest) => {
  const out = {};
  const name = [guest?.firstName, guest?.lastName].filter((v) => typeof v === "string" && v.trim()).join(" ").trim();
  if (name) out.name = name;
  if (typeof guest?.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest.email.trim())) {
    out.email = guest.email.trim();
  }
  const digits = typeof guest?.phoneNumber === "string" ? guest.phoneNumber.replace(/\D/g, "") : "";
  if (/^[6-9]\d{9}$/.test(digits)) out.contact = `+91${digits}`;
  else if (/^91[6-9]\d{9}$/.test(digits)) out.contact = `+${digits}`;
  return out;
};

// Listing ids are Mongo ObjectIds; anything else is "no such listing" and
// never worth a backend call (the API currently 500s on such ids).
const isListingId = (id) => typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);

// Human text for the server's booking/payment codes (Batch S).
const SERVER_MESSAGES = {
  DATES_UNAVAILABLE: "Sorry, someone has already booked these dates.",
  LISTING_INACTIVE: "This stay is no longer available for booking.",
  PRICING_UNAVAILABLE: "Pricing for this stay is unavailable right now.",
  PRICE_CHANGED: "The price for this stay has changed — please review and confirm again.",
  AMOUNT_MISMATCH: "The price for this stay has changed — please review and confirm again.",
  OVER_CAPACITY: "This stay cannot host that many guests.",
  INVALID_DATES: "Please choose valid check-in and check-out dates.",
  INVALID_GUESTS: "Please check the number of guests.",
  BOOKING_NOT_PAYABLE: "This booking can no longer be paid. Please start again.",
  ORDER_IN_PROGRESS: "Payment is already being set up — please try again in a moment.",
  // Razorpay's per-payment cap (₹5,00,000 by default); the server has freed the nights and told our team
  AMOUNT_OVER_LIMIT: "This stay costs more than we can take in one online payment. Our team has been told and will contact you to arrange it, or you can choose fewer nights and pay now.",
  MAINTENANCE: "Bookings are briefly paused for maintenance — please try again in a few minutes.",
  // SyncGuard: a connected OTA calendar could not be re-checked just now.
  AVAILABILITY_UNVERIFIED: "We couldn't confirm these dates with the host's other booking sites just now. To protect you from a double booking, please try again in a few minutes.",
  UNDER_REVIEW: "Payment received. Our team is reviewing this booking and will confirm it by e-mail shortly.",
};
const serverErrorMessage = (body, fallback) =>
  (body && (SERVER_MESSAGES[body.code] || body.message)) || fallback;

const EMPTY_TOTALS = {
  nights: 0,
  subtotal: 0,
  cleaningFee: 0,
  serviceFee: 0,
  taxes: 0,
  nightlytax: 0,
  total: 0,
  pricingUnavailable: false,
};

// Pure pricing for a listing + validated night count. Service fee 12 % of
// the subtotal, GST 5 % / 18 % by the ₹7,500 nightly threshold — the
// formula is unchanged; the only new behaviour is `pricingUnavailable` when
// basePrice is not a number (never ₹0 for missing data).
const priceStay = (listing, nightsCount) => {
  const nightlyRate = parseFiniteNumber(listing?.basePrice);
  if (nightlyRate === null || nightlyRate < 0) {
    return { ...EMPTY_TOTALS, pricingUnavailable: true };
  }
  if (!nightsCount) return EMPTY_TOTALS;
  const cleaningFee = 0;
  const subtotal = nightlyRate * nightsCount;
  const serviceFee = Math.round(subtotal * 0.12); // 12% service fee like Airbnb
  const gst =
    nightlyRate <= 7500
      ? Math.round(subtotal * 0.05) // 5% GST in India
      : Math.round(subtotal * 0.18); // 18% GST in India
  const taxes = gst + Math.round(serviceFee);
  return {
    nights: nightsCount,
    subtotal,
    cleaningFee,
    serviceFee,
    taxes,
    nightlytax: taxes - serviceFee,
    total: subtotal + cleaningFee + taxes,
    pricingUnavailable: false,
  };
};

const capitalize = (s) => (typeof s === "string" && s ? s[0].toUpperCase() + s.slice(1) : "");
// "pets_allowed" → "Pets allowed" (as the stay page writes a rule)
const ruleLabel = (str) => {
  const words = str.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
};
// Checkout dates are UTC-midnight instants; the calendar works in local days.
const localDay = (d) => (d instanceof Date && !Number.isNaN(d.getTime()) ? new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) : undefined);

// Create a BookPageContent component that uses React Query
function BookPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { logout, user, authReady } = useAuth();
  // The listing is cached per viewer (queryKeys.property): the same viewer
  // decides the cache key and whether the session token is sent.
  const viewer = user?._id ?? "anon";
  const params = useParams();
  const propertyId = params.id;
  // Signed in = a stored session once AuthContext has read it (the guest
  // view never flashes for a signed-in guest).
  const isAuth = authReady && !!readStoredToken();
  const [ban, setBan] = useState(false);
  const [guestSaving, setGuestSaving] = useState(false);
  // Synchronous re-entry guard: two clicks in the same tick both see
  // guestSaving === false (state updates are async), and the saving overlay
  // mounts a render later — either would have created two bookings + orders.
  const confirmInFlight = useRef(false);
  const queryClient = useQueryClient();
  // The stay window is the URL's; Change on this page rewrites the URL.
  const checkinParam = searchParams.get("checkin");
  const checkoutParam = searchParams.get("checkout");
  const date = useMemo(
    () => ({ from: paramDate(checkinParam), to: paramDate(checkoutParam) }),
    [checkinParam, checkoutParam],
  );
  // The page is only meaningful with a valid stay window. Links from the
  // booking widget always carry one, but refreshes, shared links and bots
  // can land here without it — never crash on that, show a way back instead.
  const hasValidDates =
    date.from instanceof Date &&
    date.to instanceof Date &&
    !Number.isNaN(date.from.getTime()) &&
    !Number.isNaN(date.to.getTime()) &&
    date.to.getTime() > date.from.getTime();
  // Charged nights come only from the validated dates (UTC midnights, so the
  // difference is an exact number of days). The `?nights=` param is ignored
  // for pricing — a URL can no longer turn five nights into one.
  const nightsCount = hasValidDates
    ? Math.round((date.to.getTime() - date.from.getTime()) / 86_400_000)
    : 0;
  const [guestInfo, setGuestInfo] = useState([]);
  const [summaryRoute, setSummaryRoute] = useState(false);
  // Razorpay took the money and the server is being asked to confirm it.
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  // The money was taken but the booking could not be confirmed from here:
  // { paymentId, kind } (lib/payment-verify). Keeps Pay locked — paying
  // again would charge the guest twice.
  const [paymentIssue, setPaymentIssue] = useState(null);
  const paymentIssueRef = useRef(null);
  // When it appears: bring it into view and move focus there, so keyboard
  // and screen-reader users land on it (role=alert also announces it).
  useEffect(() => {
    const el = paymentIssueRef.current;
    if (!paymentIssue || !el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
  }, [paymentIssue]);
  const [unavailableDates, setUnavailableDates] = useState([]);

  const userData = async () => {
    const getLocalData = await localStorage.getItem("token");
    const data = JSON.parse(getLocalData);
    const userData = await localStorage.getItem("userId");
    const userId = JSON.parse(userData);
    if (data) {
      try {
        const response = await fetch(
          `${API_URL}/guests/guest-by-id?userId=${userId}`,
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${data}`,
            },
          },
        );
        // process.env.ENV === 'dev' && if (process.env.NEXT_PUBLIC_ENV === "dev") {

        if (!response.ok) {
          const data = await response.json();
          if (data.code == "USER_BANNED") {
            setBan(true);
            logout();

            localStorage.clear();
            router.push("/");

            return;
          }
          console.error(
            "Failed to fetch property:",
            response.status,
            await response.text(),
          );
          throw new Error(
            `Failed to fetch property data (status: ${response.status})`,
          );
        }
        const result = await response.json();
        setGuestInfo(result);
      } catch (err) {
        console.error(err);
      }
    }
  };
  useEffect(() => {
    userData();
  }, []);

  // useEffect(() => {
  //   async function checkAvailableDates() {
  //     const res = await axios.post(
  //       `${API_URL}/booking/check-availability/${propertyId}`,
  //       {
  //         selectedDates,
  //       }
  //     );
  //   }
  //   checkAvailableDates();
  // }, []);

  // Guest counts from the URL, validated: adults ≥ 1, children / infants ≥ 0
  // (absent = 0). Anything else blocks checkout instead of silently
  // defaulting — these are persisted on the booking.
  const adults = parseInteger(searchParams.get("adults"), 1);
  const children = parseInteger(searchParams.get("children") ?? 0, 0);
  const infants = parseInteger(searchParams.get("infants") ?? 0, 0);
  const hasValidGuests =
    adults !== null && children !== null && infants !== null;
  const guests = hasValidGuests ? adults + children : null;
  const nightsParam = searchParams.get("nights");
  useEffect(() => {
    if (hasValidDates && nightsParam !== null && nightsParam !== String(nightsCount)) {
      console.warn(
        `[checkout] ?nights=${nightsParam} disagrees with the dates; charging ${nightsCount} night(s)`,
      );
    }
  }, [hasValidDates, nightsParam, nightsCount]);
  const propertyImg = searchParams.get("propertyImage");
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("bumd", propertyImg);
  }
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [guestData, setGuestData] = useState({
    adults: [],
    children: [],
  });
  const [showPriceBreakdown, setShowPriceBreakdown] = useState(false);
  const [datesOpen, setDatesOpen] = useState(false);
  // mounted from the first open on (keeps its closing animation afterwards)
  const [datesUsed, setDatesUsed] = useState(false);
  const [guestsOpen, setGuestsOpen] = useState(false);
  const [draftGuests, setDraftGuests] = useState({ adults: 1, children: 0, infants: 0 });
  const [formErrors, setFormErrors] = useState({});
  // Fetch property data using TanStack Query
  const {
    data: property,
    isLoading,
    error,
  } = useQuery({
    // Shares the stay page's cache entry: arriving from the listing costs
    // zero extra /properties/:id calls. The pre-payment re-check below is a
    // separate, unconditional network fetch.
    queryKey: queryKeys.property(propertyId, viewer),
    queryFn: ({ signal }) => fetchProperty(propertyId, { viewer, signal }),
    enabled: isListingId(propertyId) && authReady,
    ...PUBLIC,
  });
  const listingMissing =
    !isListingId(propertyId) || error?.status === 404 || error?.status === 400;
  // Booked nights for "Change dates": fetched only when that sheet opens
  // (shared cache with the stay page). Payment re-checks them regardless.
  const { data: bookedList, isPending: bookedLoading } = useQuery({
    queryKey: queryKeys.checkDates(propertyId),
    queryFn: () => fetchLatestAvailability(propertyId),
    enabled: datesOpen && isListingId(propertyId),
    ...LIVE,
  });
  const bookedNights = useMemo(() => bookedSet(bookedList), [bookedList]);
  // Change on this page: the new dates / guests are written into the URL in
  // place (no new history entry, no server round trip: Next keeps
  // useSearchParams in step with history.replaceState), once the sheet's own
  // history entry is gone (lib/ui/layers). Everything priced here derives
  // from the URL, and payment re-checks price and availability anyway.
  const applyStay = ({ checkin, checkout, guests: nextGuests }) => {
    const next = new URLSearchParams(searchParams.toString());
    if (checkin && checkout) {
      next.set("checkin", dayKey(checkin));
      next.set("checkout", dayKey(checkout));
      next.set("nights", String(nightsOf({ from: checkin, to: checkout })));
    }
    if (nextGuests) {
      next.set("adults", String(nextGuests.adults));
      next.set("children", String(nextGuests.children));
      next.set("infants", String(nextGuests.infants));
      next.set("guests", String(nextGuests.adults + nextGuests.children));
    }
    const url = `${window.location.pathname}?${next.toString()}`;
    // loaded with the sheets already (they use it), so this resolves at once
    import("@/lib/ui/layers").then(({ leaveLayersThen }) =>
      leaveLayersThen(() => {
        setDatesOpen(false);
        setGuestsOpen(false);
        window.history.replaceState(null, "", url);
      }),
    );
  };
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("property", property);
  }

  // The page scrolls on <html> (globals.css sets overflow-x on html and
  // body, so body's overflow no longer reaches the viewport): a lock on
  // body alone let the page slide around behind Razorpay's sheet. Both
  // elements are locked; every way out of the checkout (paid, dismissed,
  // leaving the page) unlocks.
  const lockForRazorpay = () => {
    document.documentElement.classList.add("razorpay-lock");
    document.body.classList.add("razorpay-lock");
  };

  const unlockForRazorpay = () => {
    document.documentElement.classList.remove("razorpay-lock");
    document.body.classList.remove("razorpay-lock");
  };
  useEffect(() => unlockForRazorpay, []);

  const calculateTotal = () => {
    if (!property || !hasValidDates) return EMPTY_TOTALS;
    return priceStay(property, nightsCount);
  };

  const totals = calculateTotal();
  // Money shown on this page comes from `totals`; when pricing is
  // unavailable every figure is "—", never ₹0.
  const money = (value) =>
    totals.pricingUnavailable ? "—" : formatINR(value);
  const checkoutBlocked = totals.pricingUnavailable
    ? "Pricing for this stay is unavailable right now"
    : !hasValidGuests
      ? "Guest details in this link are invalid"
      : null;

  function calculateAge(dobString) {
    const dob = new Date(dobString);
    const today = new Date();

    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();

    // Adjust age if the birthday hasn't occurred yet this year
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
      age--;
    }

    return age;
  }
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("nice no", guestInfo?.dob);
  }
  const fetchForm = async () => {
    // Get user data from localStorage

    const firstName = guestInfo?.firstName || "";
    const lastName = guestInfo?.lastName || "";
    const dob = calculateAge(guestInfo?.dob) || 18;

    // Initialize guest data arrays based on the number of adults and children
    const initialAdults = Array.from(
      { length: adults ?? 0 },
      (_, index) => ({
        name: index === 0 ? `${firstName} ${lastName}`.trim() : "",
        age: index === 0 ? dob : 18,
      }),
    );

    const initialChildren = Array.from({ length: children ?? 0 }, () => ({
      name: "",
      age: 3,
    }));

    setGuestData({
      adults: initialAdults,
      children: initialChildren,
    });

    setFormErrors({});
    setShowGuestModal(true);

    // Return the form data if needed elsewhere
    return {
      adults: initialAdults,
      children: initialChildren,
    };
  };

  // Add this function to handle form validation and submission
  // const handleConfirmGuestInfo = async () => {
  //   const errors = {};

  //   // Validate adults
  //   guestData.adults.forEach((adult, index) => {
  //     if (!adult.name.trim()) {
  //       errors[`adult-name-${index}`] = "Name is required";
  //     }
  //     if (adult.age < 18) {
  //       errors[`adult-age-${index}`] = "Age must be 18 or above";
  //     }
  //   });

  //   // Validate children
  //   guestData.children.forEach((child, index) => {
  //     if (!child.name.trim()) {
  //       errors[`child-name-${index}`] = "Name is required";
  //     }
  //     if (child.age < 3 || child.age >= 18) {
  //       errors[`child-age-${index}`] = "Age must be between 3 and 17";
  //     }
  //   });

  //   if (Object.keys(errors).length > 0) {
  //     setFormErrors(errors);
  //     return;
  //   }

  //   // If validation passes, close modal and proceed with payment
  //   setShowGuestModal(false);

  //   // Check dates again and proceed with payment

  //   const date = await fetchDates();
  //   process.env.ENV === 'dev' && if (process.env.NEXT_PUBLIC_ENV === "dev") {

  //   if (date.includes(checkinDate)) {
  //     toast.error("Sorry, someone has already booked");
  //   } else {
  //     await handlePayment();
  //   }
  // };
  const handleConfirmGuestInfo = async () => {
    if (confirmInFlight.current) return;
    const errors = {};

    // Validation logic (unchanged)
    guestData.adults.forEach((adult, index) => {
      if (!adult.name.trim())
        errors[`adult-name-${index}`] = "Name is required";
      if (adult.age < 18)
        errors[`adult-age-${index}`] = "Age must be 18 and above";
      if (adult.age > 130)
        errors[`adult-age-${index}`] = "Age cannot be more than 130";
    });

    guestData.children.forEach((child, index) => {
      if (!child.name.trim())
        errors[`child-name-${index}`] = "Name is required";
      if (child.age < 3 || child.age >= 18)
        errors[`child-age-${index}`] = "Age must be between 3 and 17";
    });

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    // Start loader
    confirmInFlight.current = true;
    setGuestSaving(true);

    try {
      if (checkoutBlocked) {
        toast.error(checkoutBlocked);
        return;
      }
      // Payment-time authority: re-fetch the listing and its blocked nights
      // over the network (never from cache) and re-price. Browsing may be
      // stale; what the customer is charged may not.
      let fresh;
      let blocked;
      try {
        [fresh, blocked] = await Promise.all([
          fetchLatestProperty(propertyId),
          fetchLatestAvailability(propertyId),
        ]);
      } catch (err) {
        console.error("[checkout] re-verification failed", err);
        toast.error("Couldn't verify availability. Please try again.");
        return;
      }
      setUnavailableDates(blocked);
      if (nightKeys(date.from, date.to).some((d) => blocked.includes(d))) {
        toast.error("Sorry, someone has already booked");
        return;
      }
      if (typeof fresh?.status === "string" && fresh.status !== "active") {
        queryClient.setQueryData(queryKeys.property(propertyId, viewer), fresh);
        toast.error("This stay is no longer available for booking.");
        return;
      }
      const freshTotals = priceStay(fresh, nightsCount);
      if (freshTotals.pricingUnavailable) {
        queryClient.setQueryData(queryKeys.property(propertyId, viewer), fresh);
        toast.error("Pricing for this stay is unavailable right now.");
        return;
      }
      if (freshTotals.total !== totals.total) {
        queryClient.setQueryData(queryKeys.property(propertyId, viewer), fresh);
        toast.error(
          `The price for this stay has changed to ${formatINR(freshTotals.total)} — please review and confirm again.`,
        );
        return;
      }

      // Proceed to payment
      await handlePayment();
      setShowGuestModal(false);
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong. Try again!");
    } finally {
      confirmInFlight.current = false;
      setGuestSaving(false); // remove loader
    }
  };
  // Add this function to update guest data
  const updateGuestData = (type, index, field, value) => {
    // For the first adult, only allow age to be changed, not name
    if (type === "adults" && index === 0 && field === "name") {
      return; // Don't update the name for the first adult
    }

    setGuestData((prev) => {
      const newData = { ...prev };
      // newData[type][index][field] = value;
      newData[type][index] = { ...newData[type][index], [field]: value };
      return newData;
    });

    const singularType = type.replace(/s$/, ""); // 'adults' -> 'adult', 'children' -> 'child'
    const errorKey = `${singularType}-${field}-${index}`;
    if (formErrors[errorKey]) {
      setFormErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[errorKey];
        return newErrors;
      });
    }
    // Clear error for this field when user starts typing
    // if (formErrors[`${type}-${field}-${index}`]) {
    //   setFormErrors((prev) => {
    //     const newErrors = { ...prev };
    //     delete newErrors[`${type}-${field}-${index}`];
    //     return newErrors;
    //   });
    // }
  };
  // Load Razorpay SDK: only for a signed-in guest (a signed-out visitor can't
  // pay here) and only once per page load (it used to be appended again on
  // every visit to checkout).
  useEffect(() => {
    if (!isAuth || typeof window.Razorpay !== "undefined") return;
    if (document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]')) return;
    const loadRazorpayScript = () => {
      return new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        script.onload = () => {
          resolve(true);
        };
        script.onerror = () => {
          script.remove(); // the next visit to checkout tries again
          resolve(false);
        };
        document.body.appendChild(script);
      });
    };

    const initializeRazorpay = async () => {
      const res = await loadRazorpayScript();
      if (!res) {
        console.error("Razorpay SDK failed to load");
      }
    };

    initializeRazorpay();
  }, [isAuth]);

  const saveData = async (
    propertyId,
    amount,
    currency,
    checkin,
    checkout,
    host,
    cancel,
    guestData,
    subTotal,
    policy,
  ) => {
    try {
      const userId = JSON.parse(localStorage.getItem("userId"));
      const getLocalData = await localStorage.getItem("token");
      const data = JSON.parse(getLocalData);
      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log("bat", subTotal);
      }
      const response = await fetch(`${API_URL}/booking`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data}`,
        },
        body: JSON.stringify({
          userId: userId,
          guests: guests,
          nights: totals.nights,
          adults: adults,
          children: children,
          infants: infants,
          propertyId: propertyId,
          hostId: host,
          checkIn: checkin,
          checkOut: checkout,
          price: amount,
          subTotal: subTotal,
          currency: currency,
          guestData: guestData,
          cancellationPolicy: policy,
        }),
      });

      if (!response.ok) {
        // The server answers with a machine-readable code (Batch S):
        // DATES_UNAVAILABLE, LISTING_INACTIVE, PRICING_UNAVAILABLE, … — hand it
        // back so the caller can explain instead of "could not be created".
        const errorBody = await response.json().catch(() => ({}));
        return { success: false, status: response.status, ...errorBody };
      }
      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log("trhis is how", response.json);
      }
      const result = await response.json();

      return result;
    } catch (err) {
      console.error(err);
    }
  };
  const createPaymentOrder = async (bookingId, amount, propertyId) => {
    try {
      const userId = JSON.parse(localStorage.getItem("userId"));
      const getLocalData = await localStorage.getItem("token");
      const data = JSON.parse(getLocalData);
      const response = await fetch(`${API_URL}/payment/create-order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data}`,
        },
        body: JSON.stringify({
          bookingId: bookingId,
          userId: userId,
          currency: "INR",
          amount: amount,
          propertyId: propertyId,
        }),
      });

      const result = await response.json();

      return result;
    } catch (err) {
      console.error(err);
    }
  };
  // One verify attempt: { ok, status, body }; throws only when the request
  // never got an answer. verifyWithRetry (lib/payment-verify) decides what a
  // failure means — the money is already taken at this point.
  const verifyPaymentOnce = async (orderId, paymentId, signature, method) => {
    const data = JSON.parse(localStorage.getItem("token"));
    const response = await fetch(`${API_URL}/payment/verify-payment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data}`,
      },
      body: JSON.stringify({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
        paymentMethod: method,
      }),
    });
    const body = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, body };
  };
  const updateBookingStatus = async (
    bookingId,
    // hostEmail = "",
    manual,
    payment,
  ) => {
    try {
      const userId = JSON.parse(localStorage.getItem("userId"));
      const getLocalData = await localStorage.getItem("token");
      const data = JSON.parse(getLocalData);

      const response = await fetch(`${API_URL}/booking/updateStatus`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data}`,
        },
        body: JSON.stringify({
          bookingId: bookingId,
          // hostEmail: host,
          userId: userId,
          manual: manual,
          payment: payment,
        }),
      });
      const result = await response.json();

      return result;
    } catch (err) {
      console.error(err);
    }
  };
  const updateConfirmStatus = async (bookingId, propertyTitle) => {
    try {
      const userId = JSON.parse(localStorage.getItem("userId"));
      const getLocalData = await localStorage.getItem("token");
      const data = JSON.parse(getLocalData);
      const response = await fetch(`${API_URL}/booking/instant/confirm`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data}`,
        },
        body: JSON.stringify({
          propertyTitle: propertyTitle,
          bookingId: bookingId,
          userId: userId,
        }),
      });
      const result = await response.json();

      return result;
    } catch (err) {
      console.error(err);
    }
  };
  const closeModalUpdate = async (bookingId) => {
    try {
      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log("enter close");
      }
      const userId = JSON.parse(localStorage.getItem("userId"));
      const getLocalData = await localStorage.getItem("token");
      const data = JSON.parse(getLocalData);
      const response = await fetch(`${API_URL}/booking/modal-close`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data}`,
        },
        body: JSON.stringify({
          bookingId: bookingId,
          userId: userId,
        }),
      });
      const result = await response.json();
      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log("enter close", result);
      }
      return result;
    } catch (err) {
      console.error(err);
    }
  };

  const createPayout = async (bookingId, propertyId, amount) => {
    try {
      const userId = JSON.parse(localStorage.getItem("userId"));
      const getLocalData = await localStorage.getItem("token");
      const data = JSON.parse(getLocalData);
      const response = await fetch(`${API_URL}/payment/create-payout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data}`,
        },
        body: JSON.stringify({
          bookingId: bookingId,
          propertyId: propertyId,
          amount: amount,
          hostId: userId,
        }),
      });
      const result = await response.json();

      return result;
    } catch (error) {
      console.error(error);
    }
  };
  // const initiatePayout = async (
  //   propertyId,
  //   amount,
  //   host,
  //   bookingId,
  //   property
  // ) => {
  //   try {
  //     const userId = JSON.parse(localStorage.getItem("userId"));
  //     const getLocalData = await localStorage.getItem("token");
  //     const data = JSON.parse(getLocalData);
  //     const response = await fetch(`${API_URL}/payment/payout`, {
  //       method: "POST",
  //       headers: {
  //         "Content-Type": "application/json",
  //         Authorization: `Bearer ${data}`,
  //       },
  //       body: JSON.stringify({
  //         userId: userId,
  //         bookingId: bookingId,
  //         hostId: host,
  //         propertyId: propertyId,
  //         amount: amount,
  //         property: property,
  //       }),
  //     });
  //     const result = await response.json();

  //     return result;
  //   } catch (err) {
  //     console.error(err);
  //   }
  // };
  const handlePayment = async () => {
    if (typeof window.Razorpay === "undefined") {
      toast.error("The payment window is still loading. Please try again in a moment.");
      return;
    }

    try {
      const propertyId = await property._id;
      const propertyHostId = await property.host;
      const propertyTitle = await property.title;

      const found = Object.entries(property?.cancellationType ?? {}).find(
        ([key, value]) => value === true,
      );
      const extract = JSON.stringify(found);
      const parsed = JSON.parse(extract);
      const cancel = parsed[0]; //check dates and property id payment status paid
      const booking = await saveData(
        propertyId,
        totals.total,
        "INR",
        date.from,
        date.to,
        propertyHostId,
        cancel,
        guestData,
        totals.subtotal,
        found[0],
      );
      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log("green lan", booking);
      }

      if (!booking || !booking.data?._id) {
        toast.error(serverErrorMessage(booking, "Booking could not be created. Please try again."));
        if (booking?.code === "PRICE_CHANGED" || booking?.code === "PRICING_UNAVAILABLE") {
          queryClient.invalidateQueries({ queryKey: queryKeys.propertyAll(propertyId) });
        }
        return; // stop here
      }
      if (booking.repriced) {
        // The server moved our pending hold to the price we just confirmed.
        queryClient.invalidateQueries({ queryKey: queryKeys.propertyAll(propertyId) });
      }
      const order_id = await createPaymentOrder(
        booking?.data?._id,
        totals?.total * 100,
        property?._id,
      );
      if (!order_id?.data?.id) {
        // the over-limit message is longer and is the guest's next step: give it time to be read
        toast.error(serverErrorMessage(order_id, "Unable to initiate payment. Please try again."), order_id?.code === "AMOUNT_OVER_LIMIT" ? { duration: 10000 } : undefined);
        if (order_id?.code === "PRICE_CHANGED" || order_id?.code === "AMOUNT_MISMATCH") {
          // Re-quote from the live listing; the next Confirm carries the new total.
          queryClient.invalidateQueries({ queryKey: queryKeys.propertyAll(propertyId) });
        }
        return;
      }

      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log("ordersssss", order_id.data);
      }
      const options = {
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID, //"rzp_test_w0bKE5w5UPOPrY", // Replace with your actual test key
        amount: totals.total * 100,
        currency: "INR",
        order_id: order_id?.data?.id,
        name: "Majestic Escape",
        description: `Booking for ${
          property?.title || "Property"
        } (${stayRange(date.from, date.to)})`,
        image: "/logo.png",
        // The guest's own account details, so Razorpay doesn't ask for them
        // again; anything missing or malformed is left for Razorpay to ask.
        prefill: razorpayPrefill(guestInfo),
        handler: async (response) => {
          // Razorpay has closed its window: the page is the user's again.
          unlockForRazorpay();
          if (process.env.NEXT_PUBLIC_ENV === "dev") {
            console.log("Payment successful:", response);
          }
          // Redirect to booking summary page

          const totalAmount = totals.total;
          const currency = "INR";
          const checkin = date.from.toISOString();
          const checkout = date.to.toISOString();
          const paymentId = response.razorpay_payment_id;
          const summaryParams = new URLSearchParams(
            cleanParams({
            hostFirstName: property?.host?.firstName,
            bookingId: booking?.data?._id,
            propertyId: propertyId,
            propertyType: property?.propertyType,
            placeType: property?.placeType,
            propertyName: property?.title || "Property",
            district: property?.address?.district,
            city: property?.address?.city,
            state: property?.address?.state,
            country: property?.address?.country,
            // the stay page's booking link carries no image; fall back to the
            // property's first photo so the confirmation page can show it
            propertyImage: propertyImg || property?.photos?.[0],
            checkin: date.from.getTime(),
            checkout: date.to.getTime(),
            numberOfGuests: guests,
            adults: adults,
            children: children,
            infants: infants,
            totalAmount: totals.total.toString(),
            nights: totals.nights.toString(),
            checkinTime: property?.checkinTime,
            checkoutTime: property?.checkoutTime,
            instant: property?.bookingType?.manual ? false : true,
            bookingHistory: "false",
            }),
          );

          setConfirmingPayment(true);
          const outcome = await verifyWithRetry(() =>
            verifyPaymentOnce(
              order_id?.data?.id, //orderid from server
              response.razorpay_payment_id,
              response.razorpay_signature,
              response.method,
            ),
          );
          if (!outcome.ok) {
            // Paid, but not confirmed from here. The server can still settle
            // it (Razorpay webhook), so the guest is told exactly that, given
            // the payment ID, and kept from paying a second time.
            console.error("[checkout] payment not verified", outcome);
            setConfirmingPayment(false);
            setPaymentIssue({ paymentId: response.razorpay_payment_id || "", kind: outcome.kind });
            return;
          }
          const verify = outcome.result;

          const hostEmail = await property.hostEmail;
          if (verify) {
            // Payment confirmed: the listing's calendar and the traveller's
            // bookings list are stale now.
            queryClient.invalidateQueries({
              queryKey: queryKeys.checkDates(propertyId),
            });
            queryClient.invalidateQueries({
              queryKey: queryKeys.userBookingsAll,
            });
            setSummaryRoute(true);
            window.scrollTo(0, 0);
            if (verify?.lateCapture) {
              // The money can't go to a live booking (it closed, or the time to
              // pay ran out, before the payment came through; or it's a second
              // payment): it is refunded in full. Never confirmed from here.
              const amount = verify?.refund?.amount ? formatINR(verify.refund.amount) : "your payment";
              toast(
                verify?.lateCaptureKind === "extra"
                  ? `We received an extra payment for this booking. Your booking isn't affected, and ${amount} is being refunded in full. We've emailed you the details.`
                  : `This booking had already closed before your payment came through, so it can't go ahead. ${amount} is being refunded in full. We've emailed you the details.`,
                { duration: 12000 },
              );
              // the summary's fallback headline while the booking can't be read
              summaryParams.set("instant", verify?.lateCaptureKind === "extra" ? (property?.bookingType?.manual ? "false" : "true") : "closed");
              // replace, not push: the paid checkout must not be one Back away (see below)
              replaceTo(router, `/booking-summary?${summaryParams.toString()}`);
              return;
            }
            if (verify?.booking?.needsAttention) {
              // The server recorded the payment but could not honour the
              // booking as-is (e.g. the dates were taken while the gateway
              // page was open); a human is deciding. No confirmation calls.
              toast(SERVER_MESSAGES.UNDER_REVIEW, { duration: 8000 });
              summaryParams.set("instant", "false");
              // replace, not push: the paid checkout must not be one Back away (Back / the phone back gesture
              // would land on a checkout that offers Pay again); the confirmation takes its place in history
              replaceTo(router, `/booking-summary?${summaryParams.toString()}`);
              return;
            }
            let update;
            if (property?.bookingType?.manual) {
              if (process.env.NEXT_PUBLIC_ENV === "dev") {
                console.log("not selected");
              }
              update = await updateBookingStatus(
                booking?.data?._id,
                // hostEmail,
                property?.bookingType?.manual,
                verify?.data?._id,
              );

              // await createPayout(
              //   booking?.data?._id,
              //   propertyId,
              //   totals.subtotal
              // );
              // const payout = await initiatePayout(
              //   propertyId,
              //   totals?.total * 100,
              //   propertyHostId,
              //   booking?.data?._id,
              //   propertyTitle
              // );
            } else {
              if (process.env.NEXT_PUBLIC_ENV === "dev") {
                console.log("This got selected");
              }
              const confirm = await updateConfirmStatus(
                booking?.data?._id,
                property?.title,
              );
              update = await updateBookingStatus(
                booking?.data?._id,
                // hostEmail,
                property?.bookingType?.manual,
                verify?.data?._id,
              );
              // await createPayout(
              //   booking?.data?._id,
              //   propertyId,
              //   totals.subtotal
              // );
              // const payout = await initiatePayout(
              //   propertyId,
              //   totals?.total * 100,
              //   propertyHostId,
              //   booking?.data?._id,
              //   propertyTitle
              // );
            }

            if (update?.code === "UNDER_REVIEW") {
              // A concurrent webhook won the payment and the booking was
              // queued for review after our verify response was built.
              toast(SERVER_MESSAGES.UNDER_REVIEW, { duration: 8000 });
              summaryParams.set("instant", "false");
            }
            // replace, not push: the paid checkout must not be one Back away (Back / the phone back gesture
            // would land on a checkout that offers Pay again); the confirmation takes its place in history
            replaceTo(router, `/booking-summary?${summaryParams.toString()}`);
          }

          // router.push(`/booking-summary/${response.razorpay_payment_id}`);
        },

        theme: {
          color: "#36621F", // Airbnb red color
        },
        modal: {
          ondismiss: async () => {
            unlockForRazorpay();
            document.body.classList.remove("modal-lock");
            document.body.style.position = "";
            document.body.style.top = "";
            document.body.style.overflow = "";
            if (process.env.NEXT_PUBLIC_ENV === "dev") {
              console.log("its closed no");
            }
            await closeModalUpdate(booking?.data?._id);
          },
        },
        notes: {
          propertyId: propertyId,
          checkIn: date.from.toISOString(),
          checkOut: date.to.toISOString(),
        },
      };
      lockForRazorpay();
      const rzp = new window.Razorpay(options);
      console.log("rzp", rzp);

      rzp.on("payment.failed", (response) => {
        console.error("Payment failed:", response.error);
        // Razorpay keeps its own window open with the reason and a retry; a
        // blocking browser alert on top of it only got in the way.
        toast.error("Payment didn't go through. You can try again in the payment window.", { duration: 6000 });
      });
      rzp.open();
    } catch (error) {
      unlockForRazorpay();
      console.error("Razorpay error:", error);
      toast.error("Couldn't open the payment window. Please try again.");
    }
  };
  if (!hasValidDates) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 font-poppins">
        <div
          role="status"
          className="w-full max-w-md rounded-3xl border border-gray-200 bg-white p-8 text-center shadow-[0_6px_16px_rgba(0,0,0,0.08)]"
        >
          <h1 className="font-bricolage text-2xl font-semibold text-graphite">
            Choose your dates first
          </h1>
          <p className="mt-3 text-sm text-stone">
            This booking link is missing a valid check-in and check-out. Pick
            your dates on the listing page and we&apos;ll bring you right back.
          </p>
          <Link
            href={`/stay/${propertyId}`}
            className="mt-6 inline-flex h-12 items-center justify-center rounded-full bg-primaryGreen px-6 text-sm font-semibold text-white transition hover:bg-brightGreen active:scale-95 motion-reduce:active:scale-100"
          >
            Back to listing
          </Link>
        </div>
      </div>
    );
  }
  // (until the session is known the listing query waits — one render)
  if (isLoading || (!authReady && !property)) {
    return <BookingPageSkeleton />;
  }
  if (summaryRoute) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 font-poppins" role="status">
        <Loader2 className="h-10 w-10 text-primaryGreen motion-safe:animate-spin" aria-hidden="true" />
        <p className="font-bricolage text-lg font-semibold text-absoluteDark">Taking you to your booking summary…</p>
      </div>
    );
  }

  if (listingMissing) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 font-poppins">
        <div
          role="status"
          className="w-full max-w-md rounded-3xl border border-gray-200 bg-white p-8 text-center shadow-[0_6px_16px_rgba(0,0,0,0.08)]"
        >
          <h1 className="font-bricolage text-2xl font-semibold text-graphite">
            This stay doesn&apos;t exist
          </h1>
          <p className="mt-3 text-sm text-stone">
            The listing in this link could not be found. It may have been
            removed, or the link is incomplete.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex h-12 items-center justify-center rounded-full bg-primaryGreen px-6 text-sm font-semibold text-white hover:bg-brightGreen"
          >
            Browse stays
          </Link>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="text-center p-8 bg-red-50 rounded-lg shadow">
          <h2 className="text-2xl font-bold text-red-700 mb-2">
            Error loading property
          </h2>
          <p className="text-red-600">Try refreshing</p>
          <Button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-primaryGreen text-white rounded hover:bg-brightGreen"
          >
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  // Query resolved without a listing (shouldn't happen now that fetchProperty
  // throws, but never render the checkout without one).
  if (!property) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="text-center p-8 bg-red-50 rounded-lg shadow">
          <h2 className="text-2xl font-bold text-red-700 mb-2">
            Error loading property
          </h2>
          <p className="text-red-600">Try refreshing</p>
          <Button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-primaryGreen text-white rounded hover:bg-brightGreen"
          >
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  // Extract property details
  const propertyTitle = property?.title || "Property";
  const propertyImage = property?.photos?.[0];
  const propertyPrice = parseFiniteNumber(property?.basePrice);
  const stayKind = [capitalize(property?.placeType), capitalize(property?.propertyType)].filter(Boolean).join(" ");
  const stayWhere = [property?.address?.city, property?.address?.state].filter(Boolean).join(", ");
  const found = Object.entries(property?.cancellationType ?? {}).find(
    ([, value]) => value === true,
  );
  const policyName = found ? capitalize(found[0]) : null;
  // The listing's own rules, picked exactly like the stay page shows them
  // (stay/[id]/components/property-amenities.tsx). There used to be a fixed
  // "No smoking / No parties / No pets" list here whatever the stay allowed.
  const selectedRules = Array.isArray(property?.selectedRules) ? property.selectedRules.filter((r) => typeof r === "string" && r) : [];
  const customRules = Array.isArray(property?.customRules) ? property.customRules.filter((r) => typeof r === "string" && r) : [];
  const houseRules = (
    selectedRules.length && customRules.length
      ? [...selectedRules.filter((r) => r.includes("_")), ...customRules]
      : selectedRules.length
        ? selectedRules
        : customRules
  ).map(ruleLabel);
  const guestLine = hasValidGuests
    ? bookingGuestSummary({ adults, children, infants })
    : "Guest details in this link are invalid";
  const stayDates = formatStayRange(date.from, date.to, { utc: true });
  // Paid (or being confirmed): what is shown must stay what was paid for.
  const stayLocked = confirmingPayment || paymentIssue !== null;

  const goBack = () => {
    // a shared link has nothing to go back to: the listing instead
    if (window.history.length > 1) router.back();
    else router.push(`/stay/${propertyId}`);
  };

  const summaryCard = (
    <section aria-label="Your booking" className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6 lg:shadow-[0_6px_16px_rgba(0,0,0,0.08)]">
      <div className="flex items-start gap-4">
        <MediaImage
          src={propertyImage || PHOTO_PLACEHOLDER}
          unoptimized={!propertyImage}
          alt=""
          width={104}
          height={96}
          sizes="104px"
          className="h-24 w-[104px] shrink-0 rounded-xl bg-gray-100 object-cover"
        />
        <div className="min-w-0 pt-0.5">
          <h2 className="font-bricolage text-lg font-semibold leading-6 text-absoluteDark line-clamp-3 break-words">{propertyTitle}</h2>
          {stayKind || stayWhere ? (
            <p className="mt-1 text-sm text-stone">{[stayKind, stayWhere && `in ${stayWhere}`].filter(Boolean).join(" ")}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-5 divide-y divide-gray-200 border-t border-gray-200">
        <SummaryRow
          label="Dates"
          value={stayDates}
          action={
            stayLocked ? null : (
              <button
                type="button"
                className={chipCls}
                onClick={() => {
                  setDatesUsed(true);
                  setDatesOpen(true);
                }}
                aria-haspopup="dialog"
                aria-label="Change dates"
              >
                Change
              </button>
            )
          }
        />
        <SummaryRow
          label="Guests"
          value={guestLine}
          action={
            hasValidGuests && !stayLocked ? (
              <button
                type="button"
                className={chipCls}
                aria-haspopup="dialog"
                aria-label="Change guests"
                onClick={() => {
                  setDraftGuests({ adults, children, infants });
                  setGuestsOpen(true);
                }}
              >
                Change
              </button>
            ) : null
          }
        />
        <div className="py-4">
          <p className="text-[15px] font-semibold text-absoluteDark">Price details</p>
          <div className="mt-3 space-y-2 text-[15px] text-graphite">
            <div className="flex justify-between gap-4">
              <span>
                {money(propertyPrice)} x {nightsText(totals.nights)}
              </span>
              <span className="tabular-nums">{money(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between gap-4">
              {/* service fee + GST; "Price breakdown" lists them apart */}
              <span>Taxes and fees</span>
              <span className="tabular-nums">{money(totals.taxes)}</span>
            </div>
          </div>
        </div>
        <div className="pt-4">
          <div className="flex justify-between gap-4 text-base font-semibold text-absoluteDark">
            <span>Total (INR)</span>
            <span className="tabular-nums">{money(totals.total)}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowPriceBreakdown(true)}
            aria-haspopup="dialog"
            className="-ml-1 mt-2 inline-flex min-h-[36px] items-center rounded-md px-1 text-sm font-semibold text-absoluteDark underline underline-offset-2 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
          >
            Price breakdown
          </button>
        </div>
      </div>
    </section>
  );

  const policySection = (
    <section className="py-8">
      <h2 className="font-bricolage text-[22px] font-semibold text-absoluteDark">Cancellation policy</h2>
      <p className="mt-2 text-[15px] leading-6 text-graphite">
        {policyName
          ? `This stay has a ${policyName.toLowerCase()} cancellation policy.`
          : "This stay follows our standard cancellation policy."}{" "}
        <Link href="/cancellation-policy" className="font-semibold text-absoluteDark underline underline-offset-2">
          Learn more
        </Link>
      </p>
    </section>
  );

  const sheets = (
    <>
      {datesUsed ? (
      <StayDatesSheet
        open={datesOpen}
        onOpenChange={setDatesOpen}
        value={{ from: localDay(date.from), to: localDay(date.to) }}
        booked={bookedNights}
        loading={bookedLoading}
        pricePerNight={propertyPrice}
        onSave={(r) => applyStay({ checkin: r.from, checkout: r.to })}
      />
      ) : null}
      <BookingSheet
        open={guestsOpen}
        onOpenChange={setGuestsOpen}
        title="Guests"
        footer={
          <div className="flex items-center justify-between gap-4">
            <button type="button" className={textButtonCls} onClick={() => setGuestsOpen(false)}>
              Cancel
            </button>
            <button type="button" className={darkButtonCls} onClick={() => applyStay({ guests: draftGuests })}>
              Save
            </button>
          </div>
        }
        bodyClassName="py-5"
      >
        <GuestSteppers
          guests={draftGuests}
          max={property?.guests}
          onChange={(key, value) => setDraftGuests((g) => ({ ...g, [key]: Math.max(key === "adults" ? 1 : 0, value) }))}
          size="lg"
        />
      </BookingSheet>
      <BookingSheet
        open={showPriceBreakdown}
        onOpenChange={setShowPriceBreakdown}
        title="Price breakdown"
        bodyClassName="py-5"
      >
        <dl className="space-y-4 text-[15px]">
          <div className="flex justify-between gap-4">
            <dt>
              {nightsText(totals.nights)} · {formatStayRange(date.from, date.to, { short: true, utc: true })}
            </dt>
            <dd className="tabular-nums">{money(totals.subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Service fee</dt>
            <dd className="tabular-nums">{money(totals.serviceFee)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Taxes</dt>
            <dd className="tabular-nums">{money(totals.nightlytax)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-gray-200 pt-4 font-semibold">
            <dt>Total (INR)</dt>
            <dd className="tabular-nums">{money(totals.total)}</dd>
          </div>
        </dl>
      </BookingSheet>
    </>
  );

  const header = (title) => (
    <div className="mb-6 flex items-center gap-3 md:mb-10">
      <button
        type="button"
        onClick={goBack}
        aria-label="Back"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-absoluteDark transition-[background-color,transform] duration-150 hover:bg-gray-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen motion-reduce:active:scale-100"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <h1 className="font-bricolage text-[26px] font-semibold leading-tight text-absoluteDark md:text-[32px]">{title}</h1>
    </div>
  );

  // relative z-10: me-fade-in's filled opacity animation makes this box its own stacking context, so the
  // phone action bar inside it (actionBarCls) was painted under the footer once the footer scrolled in.
  // Still under the site header (z-1002) and every sheet (z-1004).
  const pageCls = "relative z-10 mx-auto max-w-[1120px] px-5 pb-28 pt-24 font-poppins text-absoluteDark sm:px-6 md:pb-16 md:pt-32 lg:px-10 me-fade-in";
  const gridCls = "grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-16 xl:gap-24";
  // Phones: the page's main button stays on screen in a bar at the bottom (Airbnb's app does
  // the same on Review and continue / Confirm and pay); from md it sits back in the column.
  // At most 90 px tall: the footer's pb-24 and the page's pb-28 keep everything clear of it.
  // Mobile-first on purpose: the custom `screens` (min/max objects) switch off max-md:.
  const actionBarCls =
    "fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white px-5 pb-[calc(10px+env(safe-area-inset-bottom))] pt-[10px] md:static md:z-auto md:mt-6 md:border-0 md:bg-transparent md:p-0";
  const actionBarInnerCls = "mx-auto max-w-lg md:mx-0 md:max-w-none";

  // Signed out: Airbnb's "Review and continue". The whole stay and its total
  // (taxes included) before the guest is asked to sign in; Continue signs in
  // and comes back here as "Confirm and pay".
  if (!isAuth) {
    return (
      <div className={pageCls}>
        {header("Review and continue")}
        <div className={gridCls}>
          <aside className="lg:order-2">
            <div className="lg:sticky lg:top-28">{summaryCard}</div>
          </aside>
          <div className="min-w-0 lg:order-1">
            <section className="pb-8">
              <h2 className="font-bricolage text-[22px] font-semibold">Log in or sign up to book</h2>
              <p className="mt-2 text-[15px] leading-6 text-graphite">
                You&apos;ll check your details and pay in the next step. You won&apos;t be charged yet.
              </p>
              <div data-checkout-action className={actionBarCls}>
                <div className={actionBarInnerCls}>
                  <button
                    type="button"
                    onClick={() => goToLogin(router, currentPath())}
                    disabled={checkoutBlocked !== null}
                    className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primaryGreen px-6 py-2 font-bricolage text-base font-semibold text-white shadow-sm transition-[background-color,transform] duration-150 hover:bg-brightGreen active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-absoluteDark focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-stone disabled:shadow-none motion-reduce:active:scale-100 md:max-w-[400px]"
                  >
                    {checkoutBlocked ?? "Continue"}
                  </button>
                </div>
              </div>
            </section>
            <div className="border-t border-gray-200">{policySection}</div>
          </div>
        </div>
        {sheets}
      </div>
    );
  }

  return (
    <div className={pageCls}>
      {header("Confirm and pay")}
      <div className={gridCls}>
        <aside className="lg:order-2">
          <div className="lg:sticky lg:top-28">{summaryCard}</div>
        </aside>
        <div className="min-w-0 divide-y divide-gray-200 lg:order-1">
          <section className="pb-8">
            <h2 className="font-bricolage text-[22px] font-semibold">Check-in details</h2>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-gray-50 p-4">
                <p className="text-sm text-stone">Check-in</p>
                <p className="mt-1 font-semibold">{formatTime12h(property?.checkinTime)}</p>
              </div>
              <div className="rounded-2xl bg-gray-50 p-4">
                <p className="text-sm text-stone">Check-out</p>
                <p className="mt-1 font-semibold">{formatTime12h(property?.checkoutTime)}</p>
              </div>
            </div>
          </section>

          {houseRules.length ? (
            <section className="py-8">
              <h2 className="font-bricolage text-[22px] font-semibold">House rules</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {houseRules.map((rule, index) => (
                  <li key={`${rule}-${index}`} className="flex items-start gap-2 text-[15px] text-graphite">
                    <Check className="mt-0.5 h-5 w-5 shrink-0 text-primaryGreen" aria-hidden="true" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {policySection}

          <section className="py-8">
            <h2 className="font-bricolage text-[22px] font-semibold">Ground rules</h2>
            <p className="mt-2 text-[15px] leading-6 text-graphite">
              We ask every guest to remember a few simple things about what
              makes a great guest.
            </p>
            <ul className="mt-4 space-y-2 text-[15px] text-graphite">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-primaryGreen" aria-hidden="true" />
                <span>Follow the house rules</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-primaryGreen" aria-hidden="true" />
                <span>Treat your Host&apos;s home like your own</span>
              </li>
            </ul>
          </section>

          <section className="pt-8">
            <h2 className="font-bricolage text-[22px] font-semibold">Proceed to payment</h2>
            {/* phones: this line sits in the bottom bar, right above the Pay button */}
            <p className="mt-2 hidden text-[15px] leading-6 text-graphite md:block">You&apos;ll be directed to Razorpay to complete payment.</p>
            {paymentIssue && (
              <div
                ref={paymentIssueRef}
                role="alert"
                tabIndex={-1}
                aria-labelledby="payment-issue-title"
                className="mt-4 scroll-mb-28 scroll-mt-24 rounded-xl border border-amber-300 bg-amber-50 p-4 md:scroll-mb-0 text-sm text-amber-950 me-fade-in outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <div className="flex gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-600" aria-hidden="true" />
                  <div className="min-w-0 space-y-2">
                    <p id="payment-issue-title" className="font-semibold">
                      {paymentIssue.kind === "rejected"
                        ? "We couldn't confirm this payment"
                        : "Payment received — your booking isn't confirmed yet"}
                    </p>
                    <p>
                      {paymentIssue.kind === "rejected"
                        ? "Please don't pay again. If money left your account, contact us with the payment ID below and we'll resolve it."
                        : "Your payment went through, but we couldn't confirm the booking just now. Please don't pay again — we're still confirming it and will email you. It will then show in My bookings."}
                      {paymentIssue.kind === "session" && " Your sign-in has expired, so sign in again to see it."}
                    </p>
                    {paymentIssue.paymentId && (
                      <p>
                        Payment ID:{" "}
                        <span className="select-all break-all font-mono text-xs">{paymentIssue.paymentId}</span>
                      </p>
                    )}
                    <div className="flex flex-wrap gap-x-5 font-medium md:gap-y-1 md:pt-1">
                      <Link href="/manage-bookings" className="inline-flex min-h-[44px] items-center rounded text-primaryGreen underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen md:min-h-[24px]">
                        My bookings
                      </Link>
                      <a
                        href={`mailto:info@majesticescape.in?subject=${encodeURIComponent(`Payment ${paymentIssue.paymentId} — booking not confirmed`)}`}
                        className="inline-flex min-h-[44px] items-center rounded text-primaryGreen underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen md:min-h-[24px]"
                      >
                        Email info@majesticescape.in
                      </a>
                      <Link href="/help-center" className="inline-flex min-h-[44px] items-center rounded text-primaryGreen underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen md:min-h-[24px]">
                        Help centre
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <p className="mt-4 flex items-start gap-2 text-sm text-graphite">
              {property.bookingType?.manual ? (
                <>
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-stone" aria-hidden="true" />
                  This booking requires host approval. If the host declines or doesn&apos;t reply within 24 hours, you get a full refund.
                </>
              ) : (
                <>
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-primaryGreen" aria-hidden="true" />
                  Instant booking available. No host approval required.
                </>
              )}
            </p>
            <div data-checkout-action className={actionBarCls}>
              <div className={actionBarInnerCls}>
                <p className="mb-[6px] text-center text-[12px] leading-4 text-graphite md:hidden">
                  {/* one line at every width: under 360 px the long sentence wrapped and the bar grew to 105 px */}
                  <span className="[@media(max-width:359px)]:hidden">You&apos;ll be directed to Razorpay to complete payment.</span>
                  <span className="hidden [@media(max-width:359px)]:inline">You&apos;ll complete payment on Razorpay.</span>
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await fetchForm();
                  }}
                  disabled={summaryRoute || ban || checkoutBlocked !== null || confirmingPayment || paymentIssue !== null}
                  aria-busy={confirmingPayment || undefined}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primaryGreen px-6 py-2 font-bricolage text-base font-semibold text-white shadow-sm transition-[background-color,transform] duration-150 hover:bg-brightGreen active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-absoluteDark focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-stone disabled:shadow-none disabled:active:scale-100 motion-reduce:active:scale-100 md:max-w-[400px] md:py-3"
                >
                  {ban ? (
                    "You are banned from platform. Check your email"
                  ) : confirmingPayment ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
                      Confirming your payment…
                    </>
                  ) : paymentIssue ? (
                    "Payment received"
                  ) : (
                    (checkoutBlocked ?? `Pay ${formatINR(totals.total)}`)
                  )}
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      <BookingSheet
        open={showGuestModal}
        // Not closable while the booking is being created (the payment window opens next).
        onOpenChange={(open) => {
          if (!open && guestSaving) return;
          setShowGuestModal(open);
        }}
        variant="full"
        largeTitle
        history={false}
        title="Who's coming?"
        subtitle="Enter names as they appear on a government ID."
        // Razorpay opened its window from here: leave focus to it.
        onCloseAutoFocus={(e) => {
          if (document.documentElement.classList.contains("razorpay-lock")) e.preventDefault();
        }}
        footer={
          <div className="flex items-center justify-between gap-4">
            <button type="button" className={textButtonCls} disabled={guestSaving} onClick={() => setShowGuestModal(false)}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmGuestInfo}
              disabled={guestSaving}
              aria-busy={guestSaving || undefined}
              className="inline-flex h-12 min-w-[180px] items-center justify-center rounded-full bg-primaryGreen px-6 font-bricolage text-base font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-brightGreen active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-absoluteDark focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-80 motion-reduce:active:scale-100"
            >
              {guestSaving ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
                  Preparing payment…
                </>
              ) : (
                "Continue to payment"
              )}
            </button>
          </div>
        }
        bodyClassName="pb-6 pt-2"
      >
        <fieldset disabled={guestSaving} className="min-w-0 space-y-8">
          <p className="text-xs text-stone">
            <span className="text-red-600" aria-hidden="true">*</span> Required
          </p>
          {guestData.adults.length > 0 && (
            <div>
              <h3 className="text-base font-semibold">Adults ({adults})</h3>
              <div className="mt-3 space-y-5">
                {guestData.adults.map((adult, index) => (
                  <GuestFields
                    key={`adult-${index}`}
                    id={`adult-${index}`}
                    nameLabel={index === 0 ? "Primary guest" : `Adult ${index + 1}`}
                    name={adult.name}
                    age={adult.age}
                    minAge={18}
                    maxAge={130}
                    readOnly={index === 0}
                    readOnlyHint={index === 0 ? "From your profile" : null}
                    nameError={formErrors[`adult-name-${index}`]}
                    ageError={formErrors[`adult-age-${index}`]}
                    onName={(v) => updateGuestData("adults", index, "name", v)}
                    onAge={(v) => updateGuestData("adults", index, "age", v)}
                  />
                ))}
              </div>
            </div>
          )}
          {guestData.children.length > 0 && (
            <div>
              <h3 className="text-base font-semibold">Children ({children})</h3>
              <div className="mt-3 space-y-5">
                {guestData.children.map((child, index) => (
                  <GuestFields
                    key={`child-${index}`}
                    id={`child-${index}`}
                    nameLabel={`Child ${index + 1}`}
                    name={child.name}
                    age={child.age}
                    minAge={3}
                    maxAge={17}
                    nameError={formErrors[`child-name-${index}`]}
                    ageError={formErrors[`child-age-${index}`]}
                    onName={(v) => updateGuestData("children", index, "name", v)}
                    onAge={(v) => updateGuestData("children", index, "age", v)}
                  />
                ))}
              </div>
            </div>
          )}
        </fieldset>
      </BookingSheet>
      {sheets}
    </div>
  );
}

const inputCls = (bad) =>
  `h-12 w-full rounded-xl border bg-white px-3 text-base text-absoluteDark outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-gray-400 focus:border-absoluteDark focus:ring-1 focus:ring-absoluteDark read-only:bg-gray-50 read-only:text-graphite disabled:opacity-70 ${
    bad ? "border-red-500 ring-1 ring-red-500" : "border-gray-400"
  }`;

// One guest's name + age (checkout's guest details). Labels and errors are
// tied to their fields for screen readers.
function GuestFields({ id, nameLabel, name, age, minAge, maxAge, readOnly = false, readOnlyHint = null, nameError, ageError, onName, onAge }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-3">
      <div className="min-w-0">
        <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium text-graphite">
          {nameLabel} name<span className="text-red-600" aria-hidden="true"> *</span>
        </label>
        <input
          id={`${id}-name`}
          type="text"
          autoComplete={readOnly ? "name" : "off"}
          value={name}
          onChange={(e) => onName(e.target.value)}
          readOnly={readOnly}
          required
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? `${id}-name-error` : readOnlyHint ? `${id}-name-hint` : undefined}
          placeholder="Full name"
          className={inputCls(!!nameError)}
        />
        {nameError ? (
          <p id={`${id}-name-error`} className="mt-1 text-xs text-red-600">
            {nameError}
          </p>
        ) : readOnlyHint ? (
          <p id={`${id}-name-hint`} className="mt-1 text-xs text-stone">
            {readOnlyHint}
          </p>
        ) : null}
      </div>
      <div>
        <label htmlFor={`${id}-age`} className="mb-1 block text-sm font-medium text-graphite">
          Age<span className="text-red-600" aria-hidden="true"> *</span>
        </label>
        <input
          id={`${id}-age`}
          type="number"
          inputMode="numeric"
          min={minAge}
          max={maxAge}
          value={age}
          onChange={(e) => onAge(e.target.value === "" ? "" : parseInt(e.target.value, 10))}
          readOnly={readOnly}
          required
          aria-invalid={ageError ? true : undefined}
          aria-describedby={ageError ? `${id}-age-error` : undefined}
          className={`${inputCls(!!ageError)} no-spinner`}
        />
        {ageError ? (
          <p id={`${id}-age-error`} className="mt-1 text-xs text-red-600">
            {ageError}
          </p>
        ) : null}
      </div>
    </div>
  );
}

// Uses the app-wide QueryClient from components/providers.tsx (a page-local
// client used to throw the listing away on every visit).
export default function BookPage() {
  return <BookPageContent />;
}

function BookingPageSkeleton() {
  return (
    <div className="mx-auto max-w-[1120px] px-5 pb-28 pt-24 sm:px-6 md:pt-32 lg:px-10" aria-busy="true">
      <div className="mb-6 flex items-center gap-3 md:mb-10">
        <Skeleton className="h-10 w-10 rounded-full" />
        <Skeleton className="h-8 w-56" />
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-16 xl:gap-24">
        <div className="lg:order-2">
          <Skeleton className="h-[420px] w-full rounded-3xl" />
        </div>
        <div className="space-y-8 lg:order-1">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-12 w-full max-w-[400px] rounded-full" />
        </div>
      </div>
    </div>
  );
}

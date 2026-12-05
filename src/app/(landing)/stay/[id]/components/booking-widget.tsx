"use client";
// The stay page's booking card (from 768 px) and, on phones, the sheets the
// bottom price bar opens (components/ui/price-navigation.tsx): "Price
// details" and the full-screen date picker. Airbnb-style: a priced header,
// one rounded field group (check-in | check-out over guests), a pill
// Reserve, "You won't be charged yet", the nights and the total before taxes.
//
// Dates count once the guest picks them. Without dates the action is "Check
// availability", which opens the calendar. A booked night is never inside a
// stay but can be its check-out day (lib/booking/stay-dates.ts).
import "../../../../booking.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef, type RefObject } from "react";
import { format } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import StayCalendar from "@/components/search/stay-calendar";
import dynamic from "next/dynamic";
import GuestSteppers from "@/components/booking/guest-steppers";
import { darkButtonCls, reservePillCls, textButtonCls } from "@/components/booking/styles";
import { bookingGuestSummary, type BookingGuestKey, type BookingGuests } from "@/lib/booking/guests";
import { useAuth } from "@/contexts/AuthContext";
import { checkoutPathFor } from "@/lib/auth-return";
import { recordBookingInterest } from "@/lib/booking/booking-interest";
import {
  acceptablePick,
  bookedSet,
  formatStayDay,
  formatStayRange,
  CHECKOUT_ONLY_NOTE,
  hasBookedNight,
  isCheckoutOnly,
  isFullRange,
  nightsOf,
  nightsText,
  stayDayDisabled,
  type RangeFocus,
  type StayRange,
} from "@/lib/booking/stay-dates";
import { formatINR } from "@/lib/format";
import { leaveLayersThen } from "@/lib/ui/layers";
import { cn } from "@/lib/utils";

// The phone sheets (Radix Dialog + the stacked calendar) load right after the
// page renders instead of with it: nothing needs them before a tap.
const PriceDetailsSheet = dynamic(() => import("@/components/booking/price-details-sheet"), { ssr: false });
const StayDatesSheet = dynamic(() => import("@/components/booking/stay-dates-sheet"), { ssr: false });

interface BookingWidgetProps {
  propertyId: string;
  propertyImages: Array<string>;
  pricePerNight: number;
  /** the guest's dates; {} until they pick both */
  date: StayRange;
  guests: BookingGuests;
  unavailableDates: Array<string>;
  checkinTime: string;
  checkoutTime: string;
  onDateSelect: (range: StayRange | undefined) => void;
  onGuestChange: (type: BookingGuestKey, value: number) => void;
  allowedGuests: number;
  /** booked nights still loading */
  loading: boolean;
}


// The card calendar overlaps the 63 px date row by this much (as it always has).
const CARD_SIDE_OFFSET = -70;
const EDGE = 8;
const TOP_BAR = '[data-chrome-bar="top"]'; // the fixed site header (179 px at the page top, 75 px scrolled)
const topBarBottom = () => Math.max(0, document.querySelector(TOP_BAR)?.getBoundingClientRect().bottom ?? 0);
// Where the header ends when shown: on short screens it slides away while scrolling
// and back in on the way up, so closing is decided against its full height.
const topBarShownBottom = () => {
  const bar = document.querySelector<HTMLElement>(TOP_BAR);
  return bar ? Math.max(bar.getBoundingClientRect().bottom, bar.offsetHeight) : 0;
};
// The chat widget hides its launcher while <html> carries this (it sat on the calendar's Close button).
const HIDE_LAUNCHER = "data-majestic-chat-hide-launcher";

type CardPlace = { side: "top" | "bottom"; offset: number; alignOffset: number; cap: number; top: number; h: number; rowTop: number };

// Under the date row if the calendar fits there, else above it (as it always
// did), else on the side it overflows less; then nudged into the free space
// between the fixed site header and the window bottom, centred on the row and
// kept 8 px inside the window. Only a window shorter than the calendar caps its
// height (it then scrolls inside).
function placeCardCalendar(row: DOMRect, w: number, natH: number, keepSide?: CardPlace["side"]): CardPlace {
  const freeTop = topBarBottom() + EDGE;
  const freeBottom = window.innerHeight - EDGE;
  const cap = Math.max(0, freeBottom - freeTop);
  const h = Math.min(natH, cap);
  const below = row.bottom + CARD_SIDE_OFFSET; // its top edge when under the row
  const above = row.top - CARD_SIDE_OFFSET - h; // its top edge when above the row
  const side =
    keepSide ?? (below + h <= freeBottom ? "bottom" : above >= freeTop ? "top" : below + h - freeBottom <= freeTop - above ? "bottom" : "top");
  const top = Math.min(Math.max(side === "bottom" ? below : above, freeTop), freeBottom - h);
  const left = Math.min(Math.max(row.left + row.width / 2 - w / 2, EDGE), document.documentElement.clientWidth - EDGE - w);
  return {
    side,
    offset: Math.round(side === "bottom" ? top - row.bottom : row.top - (top + h)),
    alignOffset: Math.round(left - row.left),
    cap,
    top,
    h,
    rowTop: row.top,
  };
}

// Card calendar: placed once when it opens (placeCardCalendar) and never moves
// the page; Radix's own flipping and shifting are off, so nothing re-decides
// afterwards. It rides with the date row; once a scroll would push it under the
// header or off the bottom, it closes.
function CardCalendarContent({
  open,
  onOpenChange,
  rowRef,
  ...props
}: ComponentPropsWithoutRef<typeof PopoverContent> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rowRef: RefObject<HTMLDivElement | null>;
}) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const scrolledAway = useRef(false);
  const [place, setPlace] = useState<CardPlace | null>(null);

  // Every open starts unplaced (invisible for a frame or two until measured);
  // on close it keeps its place while it fades out.
  useLayoutEffect(() => {
    if (open) setPlace(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    scrolledAway.current = false;
    const root = document.documentElement;
    const hidLauncher = !root.hasAttribute(HIDE_LAUNCHER);
    if (hidLauncher) root.setAttribute(HIDE_LAUNCHER, "");
    let placed: CardPlace | null = null;
    let frame = 0;
    let ro: ResizeObserver | null = null;
    const fit = (keepSide?: CardPlace["side"]) => {
      frame = 0;
      const pop = contentRef.current;
      const row = rowRef.current;
      if (!row) return;
      if (!pop) {
        frame = requestAnimationFrame(() => fit(keepSide)); // portal not mounted yet
        return;
      }
      if (!ro && typeof ResizeObserver !== "undefined") {
        // A month with 5 or 6 weeks changes its height: re-fit on the same side.
        ro = new ResizeObserver(() => {
          if (!frame) frame = requestAnimationFrame(() => fit(placed?.side));
        });
        for (const child of Array.from(pop.children)) ro.observe(child);
      }
      const next = placeCardCalendar(row.getBoundingClientRect(), pop.offsetWidth, pop.scrollHeight + pop.offsetHeight - pop.clientHeight, keepSide); // + borders
      placed = next;
      setPlace((p) =>
        p && p.side === next.side && p.offset === next.offset && p.alignOffset === next.alignOffset && p.cap === next.cap ? p : next,
      );
    };
    // Computed from the date row (the calendar is fixed to it), never from the
    // popover's own box, which Radix parks off-screen until it is positioned.
    const onScroll = () => {
      const row = rowRef.current?.getBoundingClientRect();
      if (!placed || !row) return;
      const top = placed.top + row.top - placed.rowTop;
      const bar = topBarShownBottom();
      if (top < bar - 1 || top + placed.h > window.innerHeight + 1 || row.bottom < bar || row.top > window.innerHeight) {
        scrolledAway.current = true;
        flushSync(() => onOpenChange(false)); // closed in this frame, not the next
      }
    };
    const onResize = () => {
      if (!frame) frame = requestAnimationFrame(() => fit());
    };
    frame = requestAnimationFrame(() => fit());
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      if (hidLauncher) root.removeAttribute(HIDE_LAUNCHER);
      cancelAnimationFrame(frame);
      ro?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [open, rowRef, onOpenChange]);

  return (
    <PopoverContent
      {...props}
      ref={contentRef}
      side={place?.side ?? "bottom"}
      sideOffset={place?.offset ?? CARD_SIDE_OFFSET}
      align="start"
      alignOffset={place?.alignOffset ?? 0}
      avoidCollisions={false}
      style={place ? { maxHeight: place.cap } : { opacity: 0 }}
      // Focus the calendar itself (Tab goes on into it), not today's date:
      // react-day-picker re-focuses that day without preventScroll, which
      // scrolled the page when the day sat low in a capped calendar, and a
      // scroll closes this calendar (seen opening it from "Check availability").
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        contentRef.current?.focus({ preventScroll: true });
      }}
      // Closed by scrolling: do not pull focus (and the page) back to the date row.
      onCloseAutoFocus={(e) => {
        if (scrolledAway.current) e.preventDefault();
      }}
    />
  );
}

// A field of the card's group (CHECK-IN / CHECK-OUT / GUESTS): the active one
// gets a dark ring, like Airbnb's.
const fieldCls = (extra: string, active: boolean) =>
  cn(
    // narrow tablet cards (768–1023 px): a little less padding so CHECK-OUT stays on one line
    "relative block min-h-[56px] w-full px-3 pb-2 pt-2.5 text-left outline-none transition-[background-color,box-shadow] duration-150 [@media(max-width:1023px)]:px-2.5",
    "[@media(hover:hover)]:hover:bg-gray-50 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primaryGreen",
    active && "z-10 bg-white ring-2 ring-inset ring-absoluteDark",
    extra,
  );
const LABEL = "block whitespace-nowrap text-[10px] font-bold uppercase leading-3 tracking-[0.04em] text-absoluteDark";

export default function BookingWidget({
  propertyId,
  propertyImages,
  pricePerNight,
  date,
  guests,
  checkinTime,
  checkoutTime,
  onDateSelect,
  onGuestChange,
  unavailableDates,
  allowedGuests,
  loading,
}: BookingWidgetProps) {
  const { openPriceModal, setOpenPriceModal, openStayDates, setOpenStayDates, setBookingQuery } = useAuth();
  const router = useRouter();
  // Incomplete listings can arrive without a basePrice. Never show ₹0 or
  // NaN for those: "Price on request", and no Reserve.
  const hasPrice = Number.isFinite(pricePerNight);
  const nightly = hasPrice ? pricePerNight : null;
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [focus, setFocus] = useState<RangeFocus>("from");
  const [guestsOpen, setGuestsOpen] = useState(false);
  const guestsRef = useRef<HTMLDivElement | null>(null);
  const guestsButtonRef = useRef<HTMLButtonElement | null>(null);
  const dateRowRef = useRef<HTMLDivElement | null>(null);

  const booked = useMemo(() => bookedSet(unavailableDates), [unavailableDates]);
  const range: StayRange = date ?? {};
  const full = isFullRange(range);
  const nights = nightsOf(range);
  // chosen, then booked by someone else (availability refetched meanwhile)
  const clash = full && hasBookedNight(range, booked);
  const subtotal = nightly !== null && full ? nightly * nights : null;
  const totalGuests = guests.adults + guests.children;
  const filename = propertyImages?.[0]?.split("/").pop() ?? "";
  const disabledDay = useMemo(() => stayDayDisabled(range, booked, focus), [range.from, range.to, booked, focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // check-out-only days (a booked night after a free one): tooltip, and a note
  // when one is tapped as a check-in (the tap itself is refused)
  const checkoutOnlyDay = useMemo(() => (d: Date) => isCheckoutOnly(d, booked), [booked]);
  const [dateNote, setDateNote] = useState<string | null>(null);
  useEffect(() => {
    if (!calendarOpen) setDateNote(null);
  }, [calendarOpen]);

  // A range that got booked meanwhile is not published as a checkout link: the
  // phone bar then offers "Check availability" (the date sheet says why).
  const checkin = full && !clash ? format(range.from as Date, "yyyy-MM-dd") : undefined;
  const checkout = full && !clash ? format(range.to as Date, "yyyy-MM-dd") : undefined;
  // What checkout reads; the phone bar's Reserve uses it too (AuthContext).
  const query = useMemo(
    () => ({
      propertyId,
      checkin,
      checkout,
      guests: totalGuests,
      nights: full ? nights : undefined,
      adults: guests.adults,
      children: guests.children,
      infants: guests.infants,
      checkinTime,
      checkoutTime,
      propertyImage: filename,
    }),
    [propertyId, checkin, checkout, totalGuests, full, nights, guests.adults, guests.children, guests.infants, checkinTime, checkoutTime, filename],
  );
  const href = checkoutPathFor(propertyId, query);
  useEffect(() => {
    if (propertyId) setBookingQuery(query);
  }, [propertyId, query, setBookingQuery]);

  // Sheets live in shared state: never left open for the next stay page.
  useEffect(
    () => () => {
      setOpenPriceModal(false);
      setOpenStayDates(false);
    },
    [setOpenPriceModal, setOpenStayDates],
  );

  useEffect(() => {
    if (!guestsOpen) return;
    const onDown = (e: PointerEvent) => {
      if (guestsRef.current && !guestsRef.current.contains(e.target as Node)) setGuestsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setGuestsOpen(false);
      guestsButtonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [guestsOpen]);

  const openCalendar = (f: RangeFocus) => {
    setGuestsOpen(false);
    setFocus(f);
    setCalendarOpen(true);
  };
  const clashMessage = () => toast.error("Some of those nights were just booked. Please pick other dates.");
  const noteInterest = () => recordBookingInterest({ propertyId, from: range.from, to: range.to, guests: totalGuests });

  // The card's action.
  const cardAction = !hasPrice ? (
    <button type="button" disabled className={cn(reservePillCls, "cursor-not-allowed bg-gray-200 text-stone shadow-none [@media(hover:hover)]:hover:bg-gray-200 [@media(hover:hover)]:hover:shadow-none active:scale-100")}>
      Price on request
    </button>
  ) : !full ? (
    <button type="button" className={reservePillCls} onClick={() => openCalendar(range.from ? "to" : "from")}>
      Check availability
    </button>
  ) : clash ? (
    <button
      type="button"
      className={reservePillCls}
      onClick={() => {
        clashMessage();
        openCalendar("from");
      }}
    >
      Reserve
    </button>
  ) : (
    <Link href={href} prefetch={false} className={reservePillCls} onClick={noteInterest}>
      Reserve
    </Link>
  );

  // The phone price sheet's action: leaves through the sheet's own history
  // entry, so Back from checkout returns to the stay page, not a dead sheet.
  const sheetAction = !hasPrice ? (
    <button type="button" disabled className={cn(reservePillCls, "cursor-not-allowed bg-gray-200 text-stone shadow-none active:scale-100")}>
      Price on request
    </button>
  ) : !full || clash ? (
    <button
      type="button"
      className={reservePillCls}
      onClick={() => {
        if (clash) clashMessage();
        setOpenStayDates(true);
      }}
    >
      {full ? "Reserve" : "Check availability"}
    </button>
  ) : (
    <Link
      href={href}
      prefetch={false}
      className={reservePillCls}
      onClick={(e) => {
        noteInterest();
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        leaveLayersThen(() => {
          setOpenPriceModal(false);
          router.push(href);
        });
      }}
    >
      Reserve
    </Link>
  );

  return (
    <>
      <div className="hidden rounded-xl border border-gray-200 bg-white p-6 font-poppins text-absoluteDark shadow-[0_6px_16px_rgba(0,0,0,0.12)] md:block">
        <div className="mb-6 flex flex-wrap items-baseline gap-x-1.5" aria-live="polite">
          {nightly === null ? (
            <span className="font-bricolage text-[22px] font-semibold">Price on request</span>
          ) : subtotal !== null ? (
            <>
              <span className="font-bricolage text-[22px] font-semibold tabular-nums">{formatINR(subtotal)}</span>
              <span className="text-base text-graphite">for {nightsText(nights)}</span>
            </>
          ) : (
            <>
              <span className="font-bricolage text-[22px] font-semibold tabular-nums">{formatINR(nightly)}</span>
              <span className="text-base text-graphite">night</span>
            </>
          )}
        </div>

        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <div className="rounded-xl border border-gray-400">
            {/* Anchor = the whole date row, so the calendar centres on the card. */}
            <PopoverAnchor ref={dateRowRef} className="grid grid-cols-2">
              <PopoverTrigger asChild>
                <button type="button" onClick={() => setFocus("from")} className={fieldCls("rounded-tl-xl", calendarOpen && focus === "from")}>
                  <span className={LABEL}>Check-in</span>
                  <span className={cn("mt-1 block truncate text-sm", !range.from && "text-stone")}>{range.from ? formatStayDay(range.from) : "Add date"}</span>
                </button>
              </PopoverTrigger>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  onClick={() => setFocus(range.from ? "to" : "from")}
                  className={fieldCls("rounded-tr-xl border-l border-gray-400", calendarOpen && focus === "to")}
                >
                  <span className={LABEL}>Check-out</span>
                  <span className={cn("mt-1 block truncate text-sm", !range.to && "text-stone")}>{range.to ? formatStayDay(range.to) : "Add date"}</span>
                </button>
              </PopoverTrigger>
            </PopoverAnchor>
            <div ref={guestsRef} className="relative border-t border-gray-400">
              <button
                ref={guestsButtonRef}
                type="button"
                aria-expanded={guestsOpen}
                aria-controls={guestsOpen ? "stay-guests-panel" : undefined}
                onClick={() => setGuestsOpen((v) => !v)}
                className={fieldCls("flex items-center justify-between gap-3 rounded-b-xl", guestsOpen)}
              >
                <span className="min-w-0">
                  <span className={LABEL}>Guests</span>
                  <span className="mt-1 block truncate text-sm">{bookingGuestSummary(guests)}</span>
                </span>
                <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform duration-200 motion-reduce:transition-none", guestsOpen && "rotate-180")} aria-hidden="true" />
              </button>
              {guestsOpen ? (
                <div
                  id="stay-guests-panel"
                  role="group"
                  aria-label="Guests"
                  className="absolute right-0 top-full z-20 mt-2 w-[max(100%,20rem)] rounded-xl bg-white p-4 shadow-[0_6px_20px_rgba(0,0,0,0.2)] ring-1 ring-black/5 animate-in fade-in-0 slide-in-from-top-1 duration-150 motion-reduce:animate-none"
                >
                  <GuestSteppers guests={guests} max={allowedGuests} onChange={onGuestChange} />
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      className={textButtonCls}
                      onClick={() => {
                        setGuestsOpen(false);
                        guestsButtonRef.current?.focus();
                      }}
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <CardCalendarContent
            open={calendarOpen}
            onOpenChange={setCalendarOpen}
            rowRef={dateRowRef}
            className="h-auto w-auto overflow-y-auto rounded-3xl border-0 p-0 z-[1000001] [@media(max-height:700px)]:[&_button[name=day]]:h-8 [@media(max-height:700px)]:[&_button[name=day]]:w-8 shadow-[0_6px_24px_rgba(0,0,0,0.18)] ring-1 ring-black/5 origin-[--radix-popover-content-transform-origin] motion-reduce:!animate-none"
          >
            {/* Hidden on short windows so the whole calendar fits on screen
                without scrolling (the CHECK-IN / CHECK-OUT labels already say it). */}
            <div className="px-6 pb-2 pt-5 [@media(max-height:700px)]:hidden" aria-live="polite">
              <h3 className="font-bricolage text-[22px] font-semibold leading-tight">
                {full ? nightsText(nights) : range.from ? "Select check-out date" : "Select dates"}
              </h3>
              <p className="mt-1 text-sm text-stone">
                {full ? formatStayRange(range.from as Date, range.to as Date) : dateNote ?? "Add your travel dates for exact pricing"}
              </p>
            </div>
            {/* The calendar is always rendered, so the popover keeps its size (no
                jump) while the booked dates load; until then it is covered and
                cannot be clicked. */}
            <div className="relative px-6 pb-2 pt-3" aria-busy={loading || undefined}>
              {loading ? (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/80" role="status">
                  <Loader2 className="h-6 w-6 text-absoluteDark motion-safe:animate-spin" aria-hidden="true" />
                  <p className="mt-2 text-sm text-graphite">Loading dates…</p>
                </div>
              ) : null}
              <StayCalendar
                range={range}
                onChange={(r) => {
                  if (acceptablePick(r, booked)) {
                    setDateNote(null);
                    onDateSelect(r);
                  } else if (r.from && isCheckoutOnly(r.from, booked)) setDateNote(CHECKOUT_ONLY_NOTE);
                }}
                focus={focus}
                disabled={disabledDay}
                checkoutOnly={checkoutOnlyDay}
                months={2}
                toMonth={null}
              />
            </div>
            <div className="flex items-center justify-between gap-4 px-6 pb-5 pt-2 [@media(max-height:700px)]:pb-3">
              <button
                type="button"
                className={textButtonCls}
                disabled={!range.from}
                onClick={() => {
                  setDateNote(null);
                  onDateSelect(undefined);
                }}
              >
                Clear dates
              </button>
              {/* Same Save as the phone dates sheet; picks here already apply, so it closes */}
              <button type="button" className={darkButtonCls} disabled={!full || loading || clash} onClick={() => setCalendarOpen(false)}>
                Save
              </button>
            </div>
          </CardCalendarContent>
        </Popover>

        <div className="mt-4">{cardAction}</div>
        {full ? (
          <>
            <p className="mt-3 text-center text-sm text-graphite">You won&apos;t be charged yet</p>
            {subtotal !== null ? (
              <div className="mt-5 space-y-4 text-[15px]">
                <div className="flex justify-between gap-4">
                  <span className="underline decoration-gray-400 underline-offset-2">
                    {formatINR(nightly)} x {nightsText(nights)}
                  </span>
                  <span className="tabular-nums">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between gap-4 border-t border-gray-200 pt-4 font-semibold">
                  <span>Total before taxes</span>
                  <span className="tabular-nums">{formatINR(subtotal)}</span>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      {/* Phones: opened from the bottom price bar (components/ui/price-navigation). */}
      <PriceDetailsSheet
        open={openPriceModal}
        onOpenChange={setOpenPriceModal}
        pricePerNight={nightly}
        range={range}
        guests={guests}
        maxGuests={allowedGuests}
        onGuestChange={onGuestChange}
        onChangeDates={() => setOpenStayDates(true)}
        reserve={sheetAction}
      />
      <StayDatesSheet
        open={openStayDates}
        onOpenChange={setOpenStayDates}
        value={range}
        booked={booked}
        loading={loading}
        pricePerNight={nightly}
        onSave={(r) => {
          onDateSelect(r);
          setOpenStayDates(false);
        }}
        returnFocus={() => document.querySelector<HTMLElement>("[data-price-nav] a, [data-price-nav] button")}
      />
    </>
  );
}

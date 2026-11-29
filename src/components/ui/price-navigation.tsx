"use client";

// Phone bottom bar on a stay page (Airbnb-style): the price on the left (the
// total for the picked nights, or the nightly price) opens "Price details";
// on the right "Reserve" once dates are picked, else "Check availability",
// which opens the date picker. The sheets themselves belong to the stay
// page's booking widget (stay/[id]/components/booking-widget.tsx); this bar
// only reads the shared state it publishes (AuthContext).
//
// Same 90 px row as before: the chat launcher (bottom-28) and the page's
// bottom padding are sized to clear it.
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { formatINR, parseFiniteNumber } from "@/lib/format";
import { checkoutPathFor } from "@/lib/auth-return";
import { recordBookingInterest } from "@/lib/booking/booking-interest";
import { formatStayRange, isFullRange, nightsOf, nightsText } from "@/lib/booking/stay-dates";
import { cn } from "@/lib/utils";

const pillCls =
  "inline-flex h-12 min-w-[132px] items-center justify-center whitespace-nowrap rounded-full bg-primaryGreen px-5 font-bricolage text-base font-semibold text-white shadow-sm transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-brightGreen active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-absoluteDark focus-visible:ring-offset-2 motion-reduce:active:scale-100";

export function PriceNavigation() {
  const { perNightPrice, modalCheckDate, bookingQuery, setOpenPriceModal, setOpenStayDates } = useAuth();
  // Listings without a basePrice show "Price on request" and cannot be
  // reserved from this bar (never ₹NaN / ₹0).
  const perNight = parseFiniteNumber(perNightPrice);
  // "" = the stay page has not published its price yet (server HTML, first
  // paint): say nothing rather than "Price on request" for a priced stay.
  const priceKnown = perNightPrice !== "";
  const range = { from: modalCheckDate?.from, to: modalCheckDate?.to };
  const hasDates = isFullRange(range);
  const nights = nightsOf(range);
  const propertyId = bookingQuery?.propertyId;
  // The booking widget publishes the query; dates in it must be the ones shown here.
  const ready = hasDates && !!propertyId && !!bookingQuery?.checkin;
  const href = ready ? checkoutPathFor(propertyId, bookingQuery) : null;
  // Before the stay's booking widget is up (listing still loading) a tap would
  // only queue a sheet that pops open later by itself: ignore it.
  const live = !!propertyId;
  const openDates = () => live && setOpenStayDates(true);
  return (
    <div data-price-nav className="md:hidden font-poppins fixed bottom-0 inset-x-0 z-50 bg-white border-t border-gray-200 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex h-24 max-w-lg items-center justify-between gap-3 px-5">
        <button
          type="button"
          onClick={hasDates && live ? () => setOpenPriceModal(true) : openDates}
          aria-haspopup="dialog"
          className="-mx-2 min-w-0 rounded-xl px-2 py-1 text-left text-absoluteDark transition-colors active:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
        >
          <span className="block truncate text-base font-semibold">
            {!priceKnown ? (
              "\u00a0"
            ) : perNight === null ? (
              "Price on request"
            ) : hasDates ? (
              <span className="underline underline-offset-2">{formatINR(perNight * nights)}</span>
            ) : (
              <>
                <span className="underline underline-offset-2">{formatINR(perNight)}</span>
                <span className="font-normal"> night</span>
              </>
            )}
          </span>
          <span className="mt-0.5 block truncate text-xs text-graphite">
            {!priceKnown || perNight === null
              ? "\u00a0"
              : hasDates && range.from && range.to
              ? `For ${nightsText(nights)} · ${formatStayRange(range.from, range.to, { short: true })}`
              : (
                <>
                  {/* under 360 px the long line was cut ("Add dates for pri…") */}
                  <span className="[@media(max-width:359px)]:hidden">Add dates for prices</span>
                  <span className="hidden [@media(max-width:359px)]:inline">Add dates</span>
                </>
              )}
          </span>
        </button>
        <div className="flex shrink-0 flex-col items-center gap-1">
          {priceKnown && perNight === null ? (
            <button type="button" disabled className={cn(pillCls, "cursor-not-allowed bg-gray-200 text-stone shadow-none active:scale-100")}>
              Price on request
            </button>
          ) : href ? (
            <>
              <Link
                href={href}
                prefetch={false}
                className={pillCls}
                onClick={() =>
                  recordBookingInterest({
                    propertyId,
                    from: range.from,
                    to: range.to,
                    guests: Number(bookingQuery?.guests) || 1,
                  })
                }
              >
                Reserve
              </Link>
              <span className="text-[11px] leading-4 text-stone">You won&apos;t be charged yet</span>
            </>
          ) : (
            <button type="button" className={pillCls} onClick={openDates}>
              Check availability
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

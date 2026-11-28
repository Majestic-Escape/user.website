"use client";

// Phone "Price details" sheet on a stay page (Airbnb-style): the nights and
// their price, the dates and guests with a Change each, the total before
// taxes, and Reserve. Opened from the price on the phone's bottom bar.
import * as React from "react";
import { BookingSheet } from "@/components/booking/booking-sheet";
import GuestSteppers, { bookingGuestSummary, type BookingGuestKey, type BookingGuests } from "@/components/booking/guest-steppers";
import { formatINR } from "@/lib/format";
import { formatStayRange, isFullRange, nightsOf, nightsText, type StayRange } from "@/lib/booking/stay-dates";

export const chipCls =
  "inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg bg-gray-100 px-4 text-[13px] font-semibold text-absoluteDark transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-gray-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen motion-reduce:active:scale-100";

export function SummaryRow({ label, value, action }: { label: string; value: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-absoluteDark">{label}</p>
        <div className="mt-0.5 text-sm text-graphite">{value}</div>
      </div>
      {action}
    </div>
  );
}

export default function PriceDetailsSheet({
  open,
  onOpenChange,
  pricePerNight,
  range,
  guests,
  maxGuests,
  onGuestChange,
  onChangeDates,
  reserve,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pricePerNight: number | null;
  range: StayRange;
  guests: BookingGuests;
  maxGuests: unknown;
  onGuestChange: (key: BookingGuestKey, value: number) => void;
  onChangeDates: () => void;
  /** the Reserve / Check availability control (owned by the booking widget) */
  reserve: React.ReactNode;
}) {
  const [editGuests, setEditGuests] = React.useState(false);
  React.useEffect(() => {
    if (!open) setEditGuests(false);
  }, [open]);
  const nights = nightsOf(range);
  const full = isFullRange(range);
  const subtotal = pricePerNight !== null && full ? pricePerNight * nights : null;
  return (
    <BookingSheet
      open={open}
      onOpenChange={onOpenChange}
      largeTitle
      title="Price details"
      subtitle={full ? undefined : "Add your travel dates for exact pricing"}
      bodyClassName="pb-2"
      footer={
        <div className="space-y-2">
          {reserve}
          <p className="text-center text-xs text-stone">You won&apos;t be charged yet</p>
        </div>
      }
    >
      {subtotal !== null ? (
        <div className="flex items-center justify-between gap-4 border-b border-gray-200 pb-4 pt-2 text-[15px]">
          <span>
            {formatINR(pricePerNight)} x {nightsText(nights)}
          </span>
          <span className="tabular-nums">{formatINR(subtotal)}</span>
        </div>
      ) : null}
      <div className="divide-y divide-gray-200">
        <SummaryRow
          label="Dates"
          value={full ? formatStayRange(range.from, range.to, { short: true }) : "Add dates"}
          action={
            <button type="button" className={chipCls} onClick={onChangeDates} aria-label={full ? "Change dates" : "Add dates"}>
              {full ? "Change" : "Add"}
            </button>
          }
        />
        <div>
          <SummaryRow
            label="Guests"
            value={bookingGuestSummary(guests)}
            action={
              <button type="button" className={chipCls} aria-expanded={editGuests} aria-label={editGuests ? "Done with guests" : "Change guests"} onClick={() => setEditGuests((v) => !v)}>
                {editGuests ? "Done" : "Change"}
              </button>
            }
          />
          {editGuests ? (
            <div className="animate-in fade-in-0 slide-in-from-top-2 duration-200 motion-reduce:animate-none">
              <GuestSteppers guests={guests} max={maxGuests} onChange={onGuestChange} size="lg" className="pb-4" />
            </div>
          ) : null}
        </div>
        {subtotal !== null ? (
          <div className="flex items-center justify-between gap-4 py-4 text-[15px] font-semibold">
            <span>Total before taxes</span>
            <span className="tabular-nums">{formatINR(subtotal)}</span>
          </div>
        ) : null}
      </div>
    </BookingSheet>
  );
}

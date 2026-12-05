"use client";

// Check-in / check-out picker (Airbnb-style): the first tap is check-in, the
// next later day check-out; tapping again after a full range starts a new
// one. Past days are disabled, today is not (a same-day booking). Round day
// buttons with a continuous band across the nights in between.
//
// Search uses it as is. The booking surfaces (stay page, checkout) pass their
// own `disabled` test (booked nights, see lib/booking/stay-dates.ts) and on
// phones use the "list" layout: months stacked vertically with no arrows, the
// weekday row drawn once by the sheet above the scroller.
import * as React from "react";
import { addMonths, startOfMonth, startOfToday } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { isPastDay, nextRange, type RangeFocus, type StayRange } from "@/lib/search/search-state";

export type { StayRange, RangeFocus } from "@/lib/search/search-state";
export { nextRange, nightsLabel } from "@/lib/search/search-state";

type Props = {
  range: StayRange;
  onChange: (range: StayRange) => void;
  focus?: RangeFocus;
  months?: number;
  className?: string;
  /** day test; default: days before today */
  disabled?: (date: Date) => boolean;
  /** "pages": side by side with arrows (default); "list": stacked, no arrows */
  layout?: "pages" | "list";
  /** last month that can be shown; null = no limit. Default: 18 months ahead */
  toMonth?: Date | null;
  /** days that can only end a stay (booking surfaces): "Check-out only" tooltip */
  checkoutOnly?: (date: Date) => boolean;
};

// Airbnb-style "Checkout only" bubble above the day, on hover (mouse) or keyboard
// focus; CSS-generated, so the day button's text stays just its number. Phones
// get the calendar's note when such a day is tapped as a check-in. Centred, but
// held inside the calendar on the first/last weekday columns (it was clipped).
const CHECKOUT_ONLY_CLS =
  "relative after:pointer-events-none after:absolute after:bottom-[calc(100%+6px)] after:left-1/2 after:z-20 after:-translate-x-1/2 after:whitespace-nowrap after:rounded-lg after:border after:border-gray-200 after:bg-white after:px-2.5 after:py-1 after:text-xs after:font-medium after:text-absoluteDark after:shadow-md after:opacity-0 after:transition-opacity after:duration-150 after:content-['Check-out_only'] [@media(hover:hover)]:hover:after:opacity-100 focus-visible:after:opacity-100 motion-reduce:after:transition-none [td:first-child>&]:after:left-0 [td:first-child>&]:after:translate-x-0 [td:last-child>&]:after:left-auto [td:last-child>&]:after:right-0 [td:last-child>&]:after:translate-x-0";

export default function StayCalendar({
  range,
  onChange,
  focus = "from",
  months = 2,
  className,
  disabled = isPastDay,
  layout = "pages",
  toMonth,
  checkoutOnly,
}: Props) {
  const today = React.useMemo(() => startOfToday(), []);
  const band = !!(range.from && range.to);
  const list = layout === "list";
  return (
    <Calendar
      mode="range"
      selected={{ from: range.from, to: range.to }}
      onDayClick={(day, modifiers) => {
        if (modifiers.disabled) return;
        onChange(nextRange(range, day, focus));
      }}
      numberOfMonths={months}
      showOutsideDays={false}
      {...(list ? { month: startOfMonth(today), disableNavigation: true } : { defaultMonth: range.from ?? today })}
      fromMonth={today}
      toMonth={toMonth === null ? undefined : (toMonth ?? addMonths(today, 18))}
      disabled={disabled}
      {...(checkoutOnly ? { modifiers: { checkoutOnly }, modifiersClassNames: { checkoutOnly: CHECKOUT_ONLY_CLS } } : {})}
      className={cn("p-0", className)}
      classNames={{
        months: list ? "flex flex-col gap-8" : "flex flex-col gap-6 sm:flex-row sm:gap-8",
        month: "w-full space-y-3",
        caption: list ? "flex h-8 items-center justify-start" : "relative flex h-10 items-center justify-center",
        caption_label: "text-base font-semibold text-absoluteDark",
        nav: "flex items-center",
        nav_button:
          "inline-flex h-9 w-9 items-center justify-center rounded-full text-graphite transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen disabled:pointer-events-none disabled:opacity-30",
        nav_button_previous: "absolute left-0",
        nav_button_next: "absolute right-0",
        table: "w-full border-collapse",
        // list: the sheet draws the weekday row once, above the scroller
        head: list ? "sr-only" : undefined,
        head_row: "flex",
        head_cell: "h-8 flex-1 text-center text-xs font-medium leading-8 text-stone",
        row: "mt-0.5 flex w-full",
        cell: cn(
          "relative flex flex-1 justify-center p-0 text-center",
          band &&
            "[&:has(>.day-range-middle)]:bg-[#e9f0e4] [&:has(>.day-range-start)]:bg-[linear-gradient(90deg,transparent_50%,#e9f0e4_50%)] [&:has(>.day-range-end)]:bg-[linear-gradient(270deg,transparent_50%,#e9f0e4_50%)]",
        ),
        day: cn(
          "rounded-full text-sm font-medium text-absoluteDark transition-shadow duration-150 hover:ring-1 hover:ring-inset hover:ring-primaryGreen focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen",
          // list: as wide as the column allows, up to 44 px (7 × 44 + padding
          // would overflow phones narrower than ~353 px)
          list ? "aspect-square w-full max-w-[44px]" : "h-10 w-10",
        ),
        day_selected: "bg-primaryGreen text-white hover:bg-primaryGreen hover:text-white focus-visible:ring-offset-2",
        day_range_start: "day-range-start",
        day_range_end: "day-range-end",
        day_range_middle: "day-range-middle !bg-transparent !text-absoluteDark",
        day_today: "underline decoration-2 underline-offset-4",
        day_outside: "invisible",
        day_disabled: "cursor-not-allowed !text-gray-300 line-through hover:ring-0",
        day_hidden: "invisible",
      }}
    />
  );
}

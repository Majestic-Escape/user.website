// Stay dates on the booking surfaces (stay page card, phone sheets, checkout).
//
// The server lists a listing's booked NIGHTS as "YYYY-MM-DD" (check-out day
// excluded) and checks a booking night by night, so a booked night can still
// be somebody's check-out day: they leave that morning, the next guest
// arrives that afternoon. The calendar follows the same rule:
//   - a day whose night is booked can't be a check-in;
//   - while picking a check-out, every day up to and including the first
//     booked night after check-in can be the check-out, later days can't.
import { differenceInCalendarDays, startOfToday } from "date-fns";
import type { RangeFocus, StayRange } from "@/lib/search/search-state";

export type { RangeFocus, StayRange } from "@/lib/search/search-state";

/** "YYYY-MM-DD" of a local calendar day. Hand-built: the calendars call it
 *  for every day cell on every render (date-fns format is ~20x slower). */
export const dayKey = (d: Date) => {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${d.getFullYear()}-${m < 10 ? "0" : ""}${m}-${day < 10 ? "0" : ""}${day}`;
};

/**
 * A "YYYY-MM-DD" string as that LOCAL calendar day, or null. `new Date(str)`
 * would be UTC midnight, which is the previous day west of UTC.
 */
export function parseDayKey(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}

export function nightsOf(range: StayRange | undefined): number {
  return range?.from && range?.to ? Math.max(0, differenceInCalendarDays(range.to, range.from)) : 0;
}

/** True once both ends are picked and check-out is after check-in. */
export function isFullRange(range: StayRange | undefined): range is { from: Date; to: Date } {
  return nightsOf(range) > 0;
}

/** The booked night list as a Set (keys that are not "YYYY-MM-DD" are dropped). */
export function bookedSet(nights: readonly unknown[] | undefined): Set<string> {
  const set = new Set<string>();
  for (const n of nights ?? []) if (parseDayKey(n)) set.add(n as string);
  return set;
}

/** The first booked night strictly after `from` ("YYYY-MM-DD"), or null. */
export function firstBookedAfter(from: Date, booked: ReadonlySet<string>): string | null {
  const start = dayKey(from);
  let first: string | null = null;
  booked.forEach((k) => {
    if (k > start && (first === null || k < first)) first = k;
  });
  return first;
}

/** True when a night of the stay (check-out day excluded) is booked. */
export function hasBookedNight(range: StayRange | undefined, booked: ReadonlySet<string>): boolean {
  if (!isFullRange(range)) return false;
  const from = dayKey(range.from);
  const to = dayKey(range.to);
  let hit = false;
  booked.forEach((k) => {
    if (k >= from && k < to) hit = true;
  });
  return hit;
}

/** Whether the next tap sets the check-out (vs starting a new check-in). */
export function pickingCheckout(range: StayRange, focus: RangeFocus = "from"): boolean {
  return !!range.from && (!range.to || focus === "to");
}

/**
 * Builds the calendar's "can't pick this day" test for the current selection.
 * `limit` is the first booked night after check-in (computed once per
 * selection, not per day cell).
 */
export function stayDayDisabled(range: StayRange, booked: ReadonlySet<string>, focus: RangeFocus = "from", today: Date = startOfToday()) {
  const checkout = pickingCheckout(range, focus) && range.from ? range.from : null;
  const limit = checkout ? firstBookedAfter(checkout, booked) : null;
  // The guest's own picks stay drawn as picked (a check-out on a booked night
  // would otherwise show struck through inside its circle); a tap on one that
  // can't start a stay is dropped by acceptablePick.
  const ends = [range.from, range.to].filter((d): d is Date => !!d).map(dayKey);
  return (day: Date): boolean => {
    const k = dayKey(day);
    if (ends.includes(k)) return false;
    if (day < today) return true;
    if (checkout && day > checkout) return limit !== null && k > limit;
    // a booked night right after a free one stays drawn available: it is a fine
    // check-out day (Airbnb's "Checkout only"); a check-in tap on it is refused
    // by acceptablePick and the calendar says why (CHECKOUT_ONLY_NOTE)
    return booked.has(k) && !isCheckoutOnly(day, booked, today);
  };
}

/** False for a pick that would start a stay on a past day or a booked night. */
export function acceptablePick(next: StayRange, booked: ReadonlySet<string>, today: Date = startOfToday()): boolean {
  if (!next.from || next.to) return true;
  return !(next.from < today || booked.has(dayKey(next.from)));
}

/**
 * A booked night right after a free night that is not in the past: a stay can
 * END that day (guests leave in the morning) but cannot start it.
 */
export function isCheckoutOnly(day: Date, booked: ReadonlySet<string>, today: Date = startOfToday()): boolean {
  if (!booked.has(dayKey(day))) return false;
  const prev = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1);
  return prev >= today && !booked.has(dayKey(prev));
}

/** Shown when a check-out-only day is tapped as a check-in. */
export const CHECKOUT_ONLY_NOTE = "That date is check-out only. Pick another check-in.";

/** Days struck through: their night is booked (shown as unavailable). */
export function isBookedDay(day: Date, booked: ReadonlySet<string>): boolean {
  return booked.has(dayKey(day));
}

// "1–3 Dec 2026", "28 Nov – 2 Dec 2026", "28 Dec 2026 – 2 Jan 2027".
// `utc`: the dates are UTC-midnight instants (checkout's wire format), so the
// calendar day is read in UTC; otherwise they are local calendar days.
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", opts);
const LONG = { local: fmt({ day: "numeric", month: "short", year: "numeric" }), utc: fmt({ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) };
const SHORT = { local: fmt({ day: "numeric", month: "short" }), utc: fmt({ day: "numeric", month: "short", timeZone: "UTC" }) };

function rangeText(f: Intl.DateTimeFormat, from: Date, to: Date) {
  try {
    return f.formatRange(from, to);
  } catch {
    return `${f.format(from)} – ${f.format(to)}`;
  }
}

export function formatStayRange(from: Date, to: Date, { short = false, utc = false } = {}): string {
  const set = short ? SHORT : LONG;
  return rangeText(utc ? set.utc : set.local, from, to);
}

export function formatStayDay(d: Date, { utc = false } = {}): string {
  return (utc ? LONG.utc : LONG.local).format(d);
}

export function nightsText(n: number): string {
  return `${n} night${n === 1 ? "" : "s"}`;
}

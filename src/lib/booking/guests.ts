// Guest counts for a booking: the summary line and the listing's limit.
export type BookingGuests = { adults: number; children: number; infants: number };
export type BookingGuestKey = keyof BookingGuests;
export const MAX_INFANTS = 5;

/** The listing's guest limit, or null when it has none we can trust. */
export function guestLimit(max: unknown): number | null {
  const n = Number(max);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
}

/** "2 guests" / "2 guests, 1 infant" (infants don't count toward the limit). */
export function bookingGuestSummary(g: BookingGuests): string {
  const n = g.adults + g.children;
  const parts = [`${n} guest${n === 1 ? "" : "s"}`];
  if (g.infants > 0) parts.push(`${g.infants} infant${g.infants === 1 ? "" : "s"}`);
  return parts.join(", ");
}

// "This guest wants these dates" for the admins' enquiry list
// (POST /booking-interest/availability: one upserted row per account).
// Sent once per Reserve tap with chosen dates, signed-in guests only; fire
// and forget (keepalive, so leaving for checkout doesn't cancel it), and a
// failure never blocks the booking.
import { readStoredToken } from "@/lib/session";

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export function recordBookingInterest(input: { propertyId?: string; from?: Date; to?: Date; guests: number }) {
  const token = readStoredToken();
  if (!token || !input.propertyId || !input.from || !input.to) return;
  try {
    void fetch(`${API_URL}/booking-interest/availability`, {
      method: "POST",
      keepalive: true,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ propertyId: input.propertyId, dateFrom: input.from, dateTo: input.to, guests: input.guests }),
    }).catch(() => {});
  } catch {
    // never let analytics-style bookkeeping break Reserve
  }
}

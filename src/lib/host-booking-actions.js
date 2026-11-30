// A host's answer on a booking: accept or decline a request, cancel a stay.
// The server reports what happened (including what the guest gets back); a
// refusal shows its reason as is ("The guest withdrew this request.", "This
// request expired before it was answered.", ...), never a made-up one.
import { authHeaders } from "@/lib/session";
import { formatINR } from "@/lib/format";
import moment from "moment-timezone";

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
const PATHS = { accept: "/booking/host/confirm", reject: "/booking/host/cancel", cancel: "/booking/host/terminate" };
const DONE = {
  accept: "Request accepted. The guest's booking is confirmed and they have been emailed.",
  reject: "Request declined. The guest has been emailed.",
  cancel: "Booking cancelled. The guest has been emailed.",
};

// Check-in in India time: the stay's first night at the listing's hour (11:00
// when none is set, as the cancellation policy assumes).
function checkInIST(booking) {
  const h = parseInt(String(booking?.listingSnapshot?.checkinTime ?? booking?.propertyId?.checkinTime ?? ""), 10);
  return moment.tz(String(booking?.checkIn || "").slice(0, 10), "Asia/Kolkata").hour(h >= 0 && h <= 23 ? h : 11).minute(0).second(0).millisecond(0);
}
// One rule for every host page: Cancel shows until 24 h before check-in (the server refuses from the check-in day).
export const hostCanCancel = (booking) => checkInIST(booking).diff(moment(), "hours") >= 24;

// What the guest gets back, as it actually stands (the server's refund status).
export function refundNote(body) {
  const refund = body?.refund;
  if (!refund) return body?.refundUnclear ? " Our team is checking the guest's refund." : "";
  const amount = formatINR(refund.amount);
  if (refund.status === "processed") return ` The guest has been refunded ${amount} in full.`;
  if (refund.status === "pending") return ` The guest's full refund of ${amount} is on its way to their bank.`;
  if (refund.status === "dismissed") return " Our team has settled the guest's refund.";
  return ` The guest's full refund of ${amount} is being processed; our team is on it.`;
}

// a second tap while the first is still on its way does nothing (it would only fail as "changed")
const inFlight = new Set();

// kind: "accept" | "reject" | "cancel". Returns { ok, message }, or { skipped: true } for a repeat tap.
export async function hostBookingAction(kind, booking) {
  const id = String(booking?._id || "");
  if (inFlight.has(id)) return { skipped: true };
  inFlight.add(id);
  try {
    const response = await fetch(`${API_URL}${PATHS[kind]}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      // what this screen showed: a booking that changed meanwhile is not touched
      body: JSON.stringify({ bookingId: booking._id, expectStatus: booking.status }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, message: body?.message || "That didn't go through. Refresh the page and try again." };
    return { ok: true, message: `${DONE[kind]}${refundNote(body)}` };
  } catch {
    return { ok: false, message: "We couldn't reach the server. Please check your connection and try again." };
  } finally {
    inFlight.delete(id);
  }
}

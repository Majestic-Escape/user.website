"use client";
// Reservations as cards on phones and tablets (Airbnb's host app lists, not a table
// squeezed into the screen with cut-off columns). The page keeps its table from 1024 px and
// passes the same actions menu it uses there, so both offer the same actions.
import Link from "next/link";
import { counterpartName } from "@/lib/displayName";
import { formatDate } from "@/lib/format";

// "" for a missing or invalid date (never "Invalid Date"). Stay dates are UTC
// midnights: shown as that calendar day in every time zone.
const day = (v, withYear) =>
  formatDate(v, withYear ? { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" }, "", "en-US");

// One look for a booking's status everywhere (the listings table and guests' Trips use these tints too)
const TINT = { confirmed: "bg-green-100 text-green-800", pending: "bg-yellow-100 text-yellow-800", cancelled: "bg-red-100 text-red-800", rejected: "bg-gray-100 text-gray-700" };
export function StatusPill({ status }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${TINT[status] || "bg-gray-100 text-gray-700"}`}>
      {status || "unknown"}
    </span>
  );
}

export function ReservationCards({ bookings, actions }) {
  if (!bookings?.length) return null;
  return (
    <ul className="space-y-3 lg:hidden" aria-label="Reservations">
      {bookings.map((b) => (
        <li key={b?._id} className="relative rounded-xl border border-gray-200 bg-white shadow-sm">
          <Link
            href={`/host/dashboard/booking-details?booking=${b?._id}`}
            // no prefetch: a list would render every booking's page on the server (cost) just in case
            prefetch={false}
            className="block rounded-xl p-4 pr-14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
          >
            <StatusPill status={b?.status} />
            <p className="mt-2 truncate text-base font-semibold text-absoluteDark">
              {counterpartName(b?.userId, "Guest")}
            </p>
            <p className="truncate text-sm text-stone">{b?.propertyId?.title}</p>
            <p className="mt-1 text-sm text-gray-700">
              {day(b?.checkIn) && day(b?.checkOut) ? `${day(b?.checkIn)} to ${day(b?.checkOut, true)}` : "Dates not set"}
            </p>
          </Link>
          <div className="absolute right-1.5 top-1.5">{actions(b)}</div>
        </li>
      ))}
    </ul>
  );
}

"use client";
// Reservations as cards on phones (Airbnb's host app lists, not a table squeezed
// into 390 px with cut-off columns). The page keeps its table from 768 px and
// passes the same actions menu it uses there, so both offer the same actions.
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { counterpartName } from "@/lib/displayName";

const day = (v, withYear) =>
  new Date(v).toLocaleDateString("en-US", withYear ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });

export const statusVariant = (status) =>
  status === "pending" ? "outline" : status === "confirmed" ? "default" : status === "cancelled" ? "destructive" : "secondary";

export function ReservationCards({ bookings, actions }) {
  if (!bookings?.length) return null;
  return (
    <ul className="space-y-3 md:hidden" aria-label="Reservations">
      {bookings.map((b) => (
        <li key={b?._id} className="relative rounded-xl border border-gray-200 bg-white shadow-sm">
          <Link
            href={`/host/dashboard/booking-details?booking=${b?._id}`}
            // no prefetch: a list would render every booking's page on the server (cost) just in case
            prefetch={false}
            className="block rounded-xl p-4 pr-14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
          >
            <Badge variant={statusVariant(b?.status)} className="capitalize">
              {b?.status}
            </Badge>
            <p className="mt-2 truncate text-base font-semibold text-absoluteDark">
              {counterpartName(b?.userId, "Guest")}
            </p>
            <p className="truncate text-sm text-stone">{b?.propertyId?.title}</p>
            <p className="mt-1 text-sm text-gray-700">
              {day(b?.checkIn)} to {day(b?.checkOut, true)}
            </p>
          </Link>
          <div className="absolute right-1.5 top-1.5">{actions(b)}</div>
        </li>
      ))}
    </ul>
  );
}

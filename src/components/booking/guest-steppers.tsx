"use client";

// Adults / children / infants for a booking (stay page card, phone price
// sheet, checkout). The stay's rules, unchanged from the old card: at least
// one adult; adults + children up to the listing's guest limit (infants
// don't count); at most 5 infants. Uses the search's round stepper.
import { Stepper } from "@/components/search/guest-counter";
import { cn } from "@/lib/utils";

export type BookingGuests = { adults: number; children: number; infants: number };
export type BookingGuestKey = keyof BookingGuests;

const ROWS: { key: BookingGuestKey; label: string; hint: string }[] = [
  { key: "adults", label: "Adults", hint: "Age 18+" },
  { key: "children", label: "Children", hint: "Ages 2–12" },
  { key: "infants", label: "Infants", hint: "Under 2" },
];
export const MAX_INFANTS = 5;

/** The listing's guest limit, or null when it has none we can trust. */
export function guestLimit(max: unknown): number | null {
  const n = Number(max);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
}

export function bookingGuestSummary(g: BookingGuests): string {
  const n = g.adults + g.children;
  const parts = [`${n} guest${n === 1 ? "" : "s"}`];
  if (g.infants > 0) parts.push(`${g.infants} infant${g.infants === 1 ? "" : "s"}`);
  return parts.join(", ");
}

export default function GuestSteppers({
  guests,
  max,
  onChange,
  size = "md",
  className,
}: {
  guests: BookingGuests;
  max: unknown;
  onChange: (key: BookingGuestKey, value: number) => void;
  size?: "md" | "lg";
  className?: string;
}) {
  const limit = guestLimit(max);
  const full = limit !== null && guests.adults + guests.children >= limit;
  const canDec = (k: BookingGuestKey) => (k === "adults" ? guests.adults > 1 : guests[k] > 0);
  const canInc = (k: BookingGuestKey) => (k === "infants" ? guests.infants < MAX_INFANTS : !full);
  return (
    <div className={className}>
      <div className="divide-y divide-gray-200">
        {ROWS.map((row) => (
          <div key={row.key} className={cn("flex items-center justify-between gap-4", size === "lg" ? "py-4" : "py-3", "first:pt-0")}>
            <div className="min-w-0">
              <div className="font-medium text-absoluteDark">{row.label}</div>
              <div className="text-sm text-stone">{row.hint}</div>
            </div>
            <Stepper
              label={row.label}
              value={guests[row.key]}
              canDecrease={canDec(row.key)}
              canIncrease={canInc(row.key)}
              onChange={(d) => onChange(row.key, guests[row.key] + d)}
              size={size}
            />
          </div>
        ))}
      </div>
      {limit !== null ? (
        <p className="mt-3 text-xs leading-5 text-stone">
          This place has a maximum of {limit} guest{limit === 1 ? "" : "s"}, not including infants.
        </p>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  addMonths,
  format,
  isSameMonth,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  startOfToday,
} from "date-fns";

import axios from "axios";
import { authHeaders } from "@/lib/session";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMediaQuery } from "@/hooks/use-media-query";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { USER } from "@/lib/query-presets";
import { queryKeys } from "@/lib/query-keys";
import { formatINR, parseFiniteNumber } from "@/lib/format";
import ConfirmCancelDialog from "@/components/dialog-modal";
import { dayKey, formatStayDay, parseDayKey } from "@/lib/booking/stay-dates";
import CalendarSyncPanel from "./components/calendar-sync/CalendarSyncPanel";
import ExplainDialog from "./components/calendar-sync/ExplainDialog";
const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
// "10 Dec 2026" for a day key
const formatNight = (key) => formatStayDay(parseDayKey(key) ?? new Date(key));

const inrShort = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});

// The host's listings for the picker. Under the "hostListings" key so listing
// edits (which invalidate hostListingsAll) refresh it too.
// shortcut: first 50 listings only; page through them if a host ever has more.
async function fetchHostListings(email) {
  const res = await axios.get(
    `${API_URL}/properties/user-properties/${encodeURIComponent(email)}`,
    { headers: authHeaders(), params: { page: 1, limit: 50 } },
  );
  return Array.isArray(res.data?.listings) ? res.data.listings : [];
}
const FullCalendarPage = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [explainDate, setExplainDate] = useState(null);
  const [hostBlock, setHostBlock] = useState([]);
  const [unavailableDates, setUnavailableDates] = useState([]);
  // the booked / blocked nights didn't load: say so (an empty-looking calendar would mislead)
  const [datesError, setDatesError] = useState(false);
  const handlePrevMonth = () => {
    if (currentDate > new Date()) {
      setCurrentDate(addMonths(currentDate, -1));
    }
  };
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const handleNextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const searchParams = useSearchParams();
  const router = useRouter();
  const propertyId = searchParams.get("propertyId");
  const hostEmail = useAuth()?.user?.email;
  // The menu, the dashboard and the KYC page open the calendar without a
  // listing: it used to show an empty month that could not block anything.
  // Like Airbnb's calendar, it opens on a listing and has a picker.
  const listingsQuery = useQuery({
    queryKey: [...queryKeys.hostListingsAll, hostEmail, "calendar"],
    queryFn: () => fetchHostListings(hostEmail),
    enabled: !!hostEmail,
    ...USER,
  });
  const listings = listingsQuery.data ?? [];
  const listing = listings.find((l) => l._id === propertyId) ?? null;
  const showListing = (id) =>
    router.replace(`/host/dashboard/calendar?propertyId=${encodeURIComponent(id)}`, { scroll: false });
  useEffect(() => {
    if (propertyId || !listings.length) return;
    showListing((listings.find((l) => l.status === "active") ?? listings[0])._id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId, listings]);
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("nik", unavailableDates, hostBlock);
  }

  // Days are calendar-day keys ("2026-12-10") wherever the host is: the server
  // lists booked / blocked nights as day keys and counts nights in UTC days,
  // so a tapped day is sent as that day's UTC midnight (no time-zone shifting).
  const bookedSet = useMemo(() => new Set(unavailableDates), [unavailableDates]);
  const blockedSet = useMemo(() => new Set(hostBlock), [hostBlock]);
  const todayKey = dayKey(new Date());
  const twoMonths = useMediaQuery("(min-width: 768px)");
  // The listing on screen: an answer for one the host has switched away from is dropped.
  const shownId = useRef(propertyId);
  shownId.current = propertyId;
  async function fetchDates() {
    if (!propertyId) return;
    const id = propertyId;
    try {
      // The host session is sent: a listing that is not public (in review,
      // delisted) has no public calendar — only its host / an admin read it.
      const response = await axios.get(
        `${API_URL}/booking/blocked-dates/${id}`,
        { headers: authHeaders() }
      );
      if (shownId.current !== id) return;

      if (response.status != 200) {
        throw new Error(
          `Failed to fetch host data (status: ${response.status})`
        );
      }

      if (process.env.NEXT_PUBLIC_ENV === "dev") {
        console.log("aaaa", response.data.data, response.data.blocked);
      }
      setUnavailableDates(response.data.data);
      setHostBlock(response.data.blocked);
      setDatesError(false);
    } catch (err) {
      console.error(err);
      if (shownId.current === id) setDatesError(true);
    }
  }
  useEffect(() => {
    // switching listings: never show the previous listing's booked / blocked days under the new name
    setUnavailableDates([]);
    setHostBlock([]);
    setDatesError(false);
    fetchDates();
  }, [propertyId]);
  // Calendar sync lives in <CalendarSyncPanel/> (SyncGuard). The page no
  // longer creates an export link on every visit (that minted duplicate
  // feed secrets — defect D7).
  // Blocks the picked nights (first to last, both included).
  const saveBlockedDates = async (propertyId, checkin, checkout) => {
    try {
      const first = dayKey(checkin);
      const last = dayKey(checkout || checkin);
      const end = new Date(`${last}T00:00:00.000Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      const response = await fetch(`${API_URL}/booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          action: "host",
          propertyId,
          adults: 1,
          children: 0,
          infants: 0,
          checkIn: `${first}T00:00:00.000Z`,
          checkOut: end.toISOString(),
          guestData: { adults: [{ name: "host", age: 18 }], children: [] },
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(
          result?.code === "DATES_UNAVAILABLE"
            ? "Some of those nights are already booked or blocked. Pick nights that are free."
            : result?.message || "We couldn't block those nights. Please try again.",
        );
        await fetchDates();
        return;
      }
      toast.success(first === last ? `${formatNight(first)} is blocked.` : `${formatNight(first)} to ${formatNight(last)} are blocked.`);
      await fetchDates();
      return result;
    } catch (err) {
      console.error(err);
      toast.error("We couldn't reach the server. Please check your connection and try again.");
    }
  };
  // Opens exactly one night (the rest of a longer block stays blocked).
  const unblockDates = async (key) => {
    try {
      const response = await fetch(`${API_URL}/booking/unblock-dates/${propertyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ selectedDate: key }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(result?.message || "We couldn't open that night. Please try again.");
        await fetchDates();
        return;
      }
      toast.success(`${formatNight(key)} is open for bookings again.`);
      await fetchDates();
    } catch (error) {
      console.error(error);
      toast.error("We couldn't reach the server. Please check your connection and try again.");
    }
  };

  const handleDateClick = (date) => {
    const key = dayKey(date);
    if (bookedSet.has(key)) {
      // Explain what blocks it (Majestic booking, Airbnb, a hold, …).
      setExplainDate(key);
      return;
    }
    if (key < todayKey) {
      toast.error("Past nights can't be blocked.");
      return;
    }
    if (blockedSet.has(key)) {
      setSelectedDate(date);
      setConfirmDialogOpen(true);
      return;
    }
    setSelectedDate(date);
    setDateRange({ from: date, to: null });
    setIsDialogOpen(true);
  };

  const handleBlockDates = () => {
    if (dateRange.from) saveBlockedDates(propertyId, dateRange.from, dateRange.to);
    setIsDialogOpen(false);
  };
  const renderCalendar = () => {
    const monthStart = startOfMonth(currentDate);
    const startDayIndex = monthStart.getDay();
    const emptyDays = Array.from({ length: startDayIndex });
    if (process.env.NEXT_PUBLIC_ENV === "dev") {
      console.log("supss", currentDate, monthStart);
    }
    const monthEnd = endOfMonth(currentDate);
    const monthDays = eachDayOfInterval({ start: monthStart, end: monthEnd });

    return (
      <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div key={day} className="py-2 text-center text-xs font-semibold sm:text-sm">
            {day}
          </div>
        ))}

        {emptyDays.map((_, i) => (
          <div key={`empty-${i}`} />
        ))}

        {monthDays.map((day) => {
          const key = dayKey(day);
          const isReserved = bookedSet.has(key);
          const isBlocked = blockedSet.has(key);
          const isUnable = key < todayKey;
          // One line under the date: the state, or the nightly price on a free
          // future day (it used to print a literal "$" on every day). Phones
          // get the short form (₹5K, ₹1.3L): "₹5,000" is wider than a day there.
          const price =
            isReserved || isBlocked || isUnable ? null : parseFiniteNumber(listing?.basePrice);
          const note = isReserved ? "Booked" : isBlocked ? "Blocked" : null;
          return (
            <Button
              key={day.toString()}
              variant="outline"
              className={`h-16 relative ${
                !isSameMonth(day, currentDate) ? "opacity-50" : ""
              } ${
                isReserved
                  ? "!bg-green-500 hover:!bg-green-600 !text-white"
                  : ""
              } ${
                isBlocked ? "!bg-red-400 hover:!bg-red-500 !text-white" : ""
              } ${
                isUnable ? "!bg-gray-200 hover:!bg-gray-500 !text-black" : ""
              }`}
              onClick={() => handleDateClick(day)}
            >
              <span className="absolute top-1 left-1 text-sm font-semibold">
                {format(day, "d")}
              </span>
              {note || price !== null ? (
                <span className="absolute inset-x-0.5 bottom-1 truncate text-center text-[10px] font-medium tabular-nums sm:text-xs">
                  {note ?? (
                    <>
                      <span className="sm:hidden">{inrShort.format(price)}</span>
                      <span className="hidden sm:inline">{formatINR(price)}</span>
                    </>
                  )}
                </span>
              ) : null}
            </Button>
          );
        })}
      </div>
    );
  };

  // Blocking is the dialog's only action (reserve, offers and per-day pricing
  // were never saved anywhere and are gone).
  const handleDialogSubmit = () => {
    if (!dateRange.from) return;
    const selectedRange = eachDayOfInterval({
      start: dateRange.from,
      end: dateRange.to || dateRange.from,
    }).map(dayKey);
    // Check overlap with existing booked or blocked nights
    if (selectedRange.some((d) => bookedSet.has(d) || blockedSet.has(d))) {
      toast.error("Some of those nights are already booked or blocked. Pick nights that are free.");
      return;
    }
    handleBlockDates();
  };

  return (
    <div className="container mx-auto px-0 py-4 sm:p-4">
      <ConfirmCancelDialog
        choice={"Unblock"}
        title={selectedDate ? `Open ${formatNight(dayKey(selectedDate))} for bookings?` : "Open this night for bookings?"}
        description="Only this night becomes bookable. Any other nights you blocked stay blocked."
        confirmLabel="Open this night"
        cancelLabel="Keep it blocked"
        open={confirmDialogOpen}
        onConfirm={() => {
          if (selectedDate) unblockDates(dayKey(selectedDate));
          setConfirmDialogOpen(false);
        }}
        onClose={() => {
          setConfirmDialogOpen(false);
        }}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bricolage font-semibold">Calendar</h1>
        {listings.length ? (
          <Select value={listing ? propertyId : undefined} onValueChange={showListing}>
            <SelectTrigger aria-label="Listing" className="h-[44px] w-full sm:w-80">
              <SelectValue placeholder="Choose a listing" />
            </SelectTrigger>
            <SelectContent>
              {listings.map((l) => (
                <SelectItem key={l._id} value={l._id}>
                  {l.title || "Untitled listing"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      {/* blocking was not discoverable: nothing said the days can be tapped */}
      {propertyId ? (
        <p className="-mt-1 mb-4 text-sm text-gray-600">Tap a night to block it. Tap a blocked night to open it again.</p>
      ) : null}
      {!propertyId ? (
        listingsQuery.isError ? (
          <Card className="p-6 text-center">
            <p className="font-medium">We couldn&apos;t load your listings.</p>
            <Button className="mt-4 min-h-[44px]" variant="outline" onClick={() => listingsQuery.refetch()}>
              Try again
            </Button>
          </Card>
        ) : listingsQuery.isSuccess && !listings.length ? (
          <Card className="p-6 text-center">
            <p className="font-medium">You don&apos;t have a listing yet.</p>
            <p className="mt-1 text-sm text-gray-600">Its calendar shows up here once you create one.</p>
            <Button asChild className="mt-4 min-h-[44px]">
              <Link href="/host/dashboard/add-listing">Create a listing</Link>
            </Button>
          </Card>
        ) : (
          <div role="status" aria-label="Loading your calendar" className="h-[420px] rounded-xl bg-gray-100 animate-pulse motion-reduce:animate-none" />
        )
      ) : (
      <>
      {datesError ? (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p>We couldn&apos;t load this calendar&apos;s booked and blocked nights, so it may look emptier than it is.</p>
          <Button className="min-h-[44px]" variant="outline" onClick={() => fetchDates()}>
            Try again
          </Button>
        </div>
      ) : null}
      <Card className="w-full mb-6">
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle className="whitespace-nowrap text-lg sm:text-2xl">{format(currentDate, "MMMM yyyy")}</CardTitle>
          <div className="flex shrink-0">
            <Button variant="outline" size="icon" className="h-[44px] w-[44px]" aria-label="Previous month" onClick={handlePrevMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next month"
              onClick={handleNextMonth}
              className="ml-2 h-[44px] w-[44px]"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="px-1.5 sm:p-6 sm:pt-0">{renderCalendar()}</CardContent>
        <CardFooter className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 bg-green-500 mr-2"></span>
              <span className="text-sm font-medium">Booked</span>
            </div>
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 bg-red-400 mr-2"></span>
              <span className="text-sm font-medium">Blocked</span>
            </div>
          </div>
          <Button className="h-[44px]" onClick={() => setCurrentDate(new Date())}>Today</Button>
        </CardFooter>
      </Card>

      <CalendarSyncPanel propertyId={propertyId} onAvailabilityChanged={fetchDates} />
      <ExplainDialog propertyId={propertyId} date={explainDate} onOpenChange={(o) => !o && setExplainDate(null)} />
      </>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Block nights</DialogTitle>
            <DialogDescription>
              Guests can&apos;t book the nights you block. You can unblock them
              any time from this calendar.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <Calendar
              mode="range"
              selected={dateRange}
              onSelect={setDateRange}
              numberOfMonths={twoMonths ? 2 : 1}
              disabled={[
                { before: startOfToday() }, // past nights
                // booked or blocked nights, as the host's own calendar days
                (day) => bookedSet.has(dayKey(day)) || blockedSet.has(dayKey(day)),
              ]}
              className="rounded-md border"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" onClick={handleDialogSubmit}>
              Block nights
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FullCalendarPage;

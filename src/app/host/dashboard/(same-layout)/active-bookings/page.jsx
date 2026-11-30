"use client";

import { ReservationCards, StatusPill } from "@/components/host/reservation-cards";
import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Calendar } from "@/components/ui/calendar";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import ConfirmationModal from "@/components/dialog-modal"; // adjust path as needed

import { cn } from "@/lib/utils";
import { addDays, format, subMonths } from "date-fns";
import { Calendar as CalendarIcon, MoreHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { hostBookingAction, hostCanCancel } from "@/lib/host-booking-actions";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LIVE } from "@/lib/query-presets";
import { queryKeys } from "@/lib/query-keys";
import { readJSON } from "@/lib/storage";
import { readStoredToken } from "@/lib/session";
import { counterpartName } from "@/lib/displayName";
const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
// Mock data for reservations
const reservations = [];
// Stay dates are UTC midnights: the same calendar day in every time zone.
const stayDay = (iso) => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" }) : ""; };

export default function ReservationsPage() {
  const [date, setDate] = useState({
    from: new Date(),
    to: addDays(new Date(), 7),
  });

  const handleDateRangeChange = (range) => {
    const today = new Date();
    switch (range) {
      case "1d":
        setDate({ from: today, to: addDays(today, 1) });
        break;
      case "1w":
        setDate({ from: today, to: addDays(today, 7) });
        break;
      case "1m":
        setDate({ from: today, to: addDays(today, 30) });
        break;
      case "3m":
        setDate({ from: subMonths(today, 3), to: today });
        break;
      case "6m":
        setDate({ from: subMonths(today, 6), to: today });
        break;
      default:
        break;
    }
  };
  const router = useRouter();
  const [localState, setLocalState] = useState();
  const [modalOpen, setModalOpen] = useState(false);
  const [modalAction, setModalAction] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [searchValue, setSearchValue] = useState("");
  const [status, setStatus] = useState("all");
  const getDate = (item) => {
    const month = new Date(item).getMonth();
    const year = new Date(item).getFullYear();
    const day = new Date(item).getDate();
    const newDate = new Date(Date.UTC(year, month, day));
    return newDate.toISOString();
  };
  // The endpoint is scoped by the token (no filter params), so the search /
  // status / date state no longer triggers refetches. LIVE: cached rows
  // paint instantly and always revalidate.
  const queryClient = useQueryClient();
  const hostId =
    typeof window === "undefined" ? null : readJSON(localStorage, "userId", null);
  const { data: bookings } = useQuery({
    queryKey: queryKeys.activeBookings(hostId),
    queryFn: async () => {
      const token = readStoredToken();
      if (!token) return [];
      const response = await fetch(
        `${API_URL}/booking/filter-active-bookings`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        },
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch active bookings (status: ${response.status})`);
      }
      const result = await response.json();
      return Array.isArray(result?.data) ? result.data : [];
    },
    enabled: !!hostId,
    ...LIVE,
  });
  // After a confirmed mutation: both host lists, the booking, and the
  // listing's availability calendar.
  const fetchData = (propertyId, bookingId) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.activeBookingsAll });
    queryClient.invalidateQueries({ queryKey: queryKeys.hostBookingsAll });
    if (bookingId) {
      queryClient.invalidateQueries({
        queryKey: queryKeys.bookingById(bookingId),
      });
    }
    if (propertyId) {
      queryClient.invalidateQueries({
        queryKey: queryKeys.checkDates(propertyId),
      });
    }
  };

  // The backend derives both parties (and their emails) from the booking;
  // the request carries only the booking id.
  // Accept / decline / cancel: the server says what happened (and what the
  // guest gets back); a refusal shows its reason (the guest withdrew, the
  // request expired...). Either way the list is refreshed.
  const runAction = async (kind, booking) => {
    const result = await hostBookingAction(kind, booking);
    if (result.skipped) return;
    (result.ok ? toast.success : toast.error)(result.message, { duration: 8000 });
    fetchData(booking?.propertyId?._id, booking?._id);
  };
  const openModal = (action, booking) => {
    setModalAction(action);
    setSelectedBooking(booking);
    setTimeout(() => setModalOpen(true), 50);
  };

  const handleModalConfirm = () => {
    const booking = selectedBooking;

    if (["accept", "reject", "cancel"].includes(modalAction)) runAction(modalAction, booking);

    setModalOpen(false);
  };
  function checkLength(value) {
    if (value?.length > 15) {
      return value.substring(0, 15) + "…";
    }
    return value;
  }
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log(bookings);
  }
  // One actions menu for the table row and the phone card (same items, same rules).
  const renderActions = (booking, triggerCls = "h-8 w-8 p-0") => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={triggerCls}>
          <span className="sr-only">Open menu</span>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        <DropdownMenuItem
          onClick={() => {
            router.push(
              `/host/dashboard/booking-details?booking=${booking?._id}`
            );
          }}
        >
          View Details
        </DropdownMenuItem>
        {booking?.propertyId?.bookingType?.manual ? (
          booking?.status != "confirmed" &&
          booking?.status != "cancelled" &&
          booking?.status != "rejected" ? (
            <>
              <DropdownMenuItem
                onClick={() => {
                  openModal("accept", booking);
                  // sendConfirmationToUser(
                  //   booking?._id,
                  //   booking?.userId?.email,
                  //   booking?.hostId?.email,
                  //   booking?.userId?.firstName +
                  //     " " +
                  //     booking?.userId?.lastName,
                  //   booking?.hostId?.firstName +
                  //     " " +
                  //     booking?.hostId?.lastName
                  // );
                }}
              >
                Accept Reservation
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-red-600"
                onClick={() => {
                  openModal("reject", booking);
                  // sendRejectionToUser(
                  //   booking?._id,
                  //   booking?.userId?.email,
                  //   booking?.hostId?.email,
                  //   booking?.userId?.firstName +
                  //     " " +
                  //     booking?.userId?.lastName,
                  //   booking?.hostId?.firstName +
                  //     " " +
                  //     booking?.hostId?.lastName
                  // );
                }}
              >
                Reject Reservation
              </DropdownMenuItem>
            </>
          ) : booking?.status == "confirmed" &&
            booking?.status != "rejected" && hostCanCancel(booking) ? (
            <DropdownMenuItem
              className="text-red-600"
              onClick={() => {
                openModal("cancel", booking);
                // sendCancelToUser(
                //   booking?._id,
                //   booking?.userId?.email,
                //   booking?.hostId?.email,
                //   booking?.userId?.firstName +
                //     " " +
                //     booking?.userId?.lastName,
                //   booking?.hostId?.firstName +
                //     " " +
                //     booking?.hostId?.lastName
                // );
              }}
            >
              Cancel Reservation
            </DropdownMenuItem>
          ) : null
        ) : booking?.propertyId?.bookingType?.instantBook &&
          booking?.status == "confirmed" && hostCanCancel(booking) ? (
          <DropdownMenuItem
            className="text-red-600"
            onClick={() => {
              openModal("cancel", booking);
              // sendCancelToUser(
              //   booking?._id,
              //   booking?.userId?.email,
              //   booking?.hostId?.email,
              //   booking?.userId?.firstName +
              //     " " +
              //     booking?.userId?.lastName,
              //   booking?.hostId?.firstName +
              //     " " +
              //     booking?.hostId?.lastName
              // );
            }}
          >
            Cancel Reservation
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    <div className="w-full space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <h1 className="text-2xl font-semibold font-bricolage text-absoluteDark">
          Bookings
        </h1>
        <ConfirmationModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onConfirm={handleModalConfirm}
          title={`Are you sure you want to ${
            modalAction === "accept"
              ? "accept"
              : modalAction === "reject"
              ? "reject"
              : "cancel"
          } this reservation?`}
          choice={
            modalAction === "accept"
              ? "Accept"
              : modalAction === "reject"
              ? "Reject"
              : "cancel"
          }
          description={
            modalAction === "accept"
              ? "The guest's stay is confirmed and they are emailed."
              : modalAction === "reject"
              ? "The guest gets a full refund and is emailed. This can't be undone."
              : "The guest gets a full refund, the nights open up again and the guest is emailed. This can't be undone."
          }
        />

        {/* <div className="flex items-center space-x-4">
          <Select className="bg-white" onValueChange={handleDateRangeChange}>
            <SelectTrigger className="w-[max(180px,12rem)] max-w-[calc(100vw-2rem)]">
              <SelectValue placeholder="Select date range" />
            </SelectTrigger>
            <SelectContent>

              <SelectItem value="1w">Next 7 days</SelectItem>
              <SelectItem value="1m">Next 30 days</SelectItem>
              <SelectItem value="3m">Last 3 months</SelectItem>
              <SelectItem value="6m">Last 6 months</SelectItem>
            </SelectContent>
          </Select>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id="date"
                variant={"outline"}
                className={cn(
                  "w-[300px] justify-start text-left font-normal",
                  !date && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date?.from ? (
                  date.to ? (
                    <>
                      {format(date.from, "LLL dd, y")} -{" "}
                      {format(date.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(date.from, "LLL dd, y")
                  )
                ) : (
                  <span>Pick a date</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={date?.from}
                selected={date}
                onSelect={setDate}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>
        </div> */}
      </div>

      <div className="flex space-x-4 mb-4">
        <div className="flex-1">
          <Label htmlFor="search" className="sr-only">
            Search reservations
          </Label>
          <Input
            id="search"
            className="bg-white text-ellipsis"
            placeholder="Search by guest name or property..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
          />
        </div>
        {/* <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[max(180px,12rem)] max-w-[calc(100vw-2rem)]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" selected>
              All Status
            </SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select> */}
      </div>

      <div className="hidden lg:block">
      <Table className="w-full">
        <TableHeader>
          <TableRow>
            <TableHead>Guest Name</TableHead>
            <TableHead>Property</TableHead>
            <TableHead>Check-in</TableHead>
            <TableHead>Check-out</TableHead>
            {/* <TableHead>Guests</TableHead> */}
            <TableHead>Status</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bookings?.map((booking) => (
            <TableRow key={booking?._id}>
              <TableCell>
                <span title={counterpartName(booking?.userId, "Guest")}>
                  {checkLength(counterpartName(booking?.userId, "Guest"))}
                </span>
              </TableCell>
              <TableCell>
                <span title={booking?.propertyId?.title}>
                  {checkLength(booking?.propertyId?.title)}
                </span>
              </TableCell>
              <TableCell>{stayDay(booking?.checkIn)}</TableCell>
              <TableCell>{stayDay(booking?.checkOut)}</TableCell>
              <TableCell>
                <StatusPill status={booking?.status} />
              </TableCell>
              <TableCell>
                {renderActions(booking)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      </div>
      {/* phones: cards (components/host/reservation-cards) */}
      <ReservationCards bookings={bookings} actions={(b) => renderActions(b, "h-[44px] w-[44px] p-0")} />
    </div>
  );
}

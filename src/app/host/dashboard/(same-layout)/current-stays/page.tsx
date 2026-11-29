import { redirect } from "next/navigation";

// This page called a hard-coded http://localhost:5005 and showed an error on
// every live visit; nothing links to it. Active bookings lists the same stays.
export default function CurrentStaysPage() {
  redirect("/host/dashboard/active-bookings");
}

// Host navigation, Airbnb's hosting layout: a few tabs (the phone tab bar and the md+ header),
// everything else on the Menu page (phones) and in the header's menu pill (md+). One list, so
// the four places always agree.
import type * as React from "react";
import {
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChartNoAxesColumn,
  CircleHelp,
  FileText,
  HousePlus,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  Menu,
  MessageSquare,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { NavMatch } from "@/lib/nav/active";
import type { Row } from "@/components/nav/profile-hub";

export type HostTab = NavMatch & { name: string; icon: React.ComponentType<{ className?: string }> };

export const HOST_INBOX = "/host/inbox";

export const HOST_TABS: HostTab[] = [
  { name: "Home", href: "/host/dashboard", icon: LayoutDashboard, exact: true },
  {
    name: "Bookings",
    href: "/host/dashboard/bookings",
    icon: CalendarCheck,
    also: ["/host/dashboard/active-bookings", "/host/dashboard/booking-details", "/host/dashboard/current-stays"],
  },
  { name: "Listings", href: "/host/dashboard/listings", icon: Building2 },
  { name: "Messages", href: HOST_INBOX, icon: MessageSquare },
];

export const HOST_MENU_SECTIONS: { title: string; rows: Row[] }[] = [
  {
    title: "Hosting",
    rows: [
      { label: "Create a new listing", href: "/host/dashboard/add-listing", icon: HousePlus },
      { label: "Calendar", href: "/host/dashboard/calendar", icon: CalendarDays },
      { label: "Revenue", href: "/host/dashboard/revenue", icon: IndianRupee },
      { label: "Analytics", href: "/host/dashboard/analytics", icon: ChartNoAxesColumn },
      { label: "Reviews", href: "/host/dashboard/reviews", icon: Star },
    ],
  },
  {
    title: "Payouts and verification",
    rows: [
      { label: "Bank details", href: "/host/dashboard/bank-info", icon: Landmark },
      { label: "KYC verification", href: "/host/dashboard/kyc", icon: ShieldCheck },
    ],
  },
  {
    title: "Help",
    rows: [
      { label: "Help Centre", href: "/help-center", icon: CircleHelp },
      { label: "Host FAQ", href: "/host-faq", icon: FileText },
      { label: "Hosting resources", href: "/host/resources", icon: BookOpen },
    ],
  },
];

// Phones: the Menu tab is a page, and it stays lit on the dashboard pages it leads to.
export const HOST_MENU_TAB: HostTab = {
  name: "Menu",
  href: "/host/dashboard/menu",
  icon: Menu,
  also: HOST_MENU_SECTIONS.flatMap((s) => s.rows.map((r) => r.href)).filter((h) => h.startsWith("/host/dashboard/")),
};

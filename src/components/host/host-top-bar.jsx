"use client";

// Top of the host dashboard and inbox (both layouts share it).
// Phones: the page's name, with a Back arrow on pages below the tabs (Airbnb's
// host app; it was a 19 px tall breadcrumb). Their navigation is the bottom tab bar.
// md and up: Airbnb's hosting header, 64 px (the inbox sizes its panes from
// it): logo · Home / Bookings / Listings / Messages · "Switch to travelling"
// (lg+; it is in the menu below that) and the menu pill with the rest
// (components/host/host-nav). The breadcrumb moves into the page there
// (layout), as its title.
// Breadcrumbs read as words ("Dashboard › Bookings › Review guest"), the
// ancestors are links, and ids in the URL show as "Details".
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { UserDropdownMenu } from "@/components/host-dropdown-menu";
import CountBadge, { countLabel } from "@/components/nav/count-badge";
import { useUnreadCount } from "@/contexts/UnreadCountContext";
import { useMessagingEnabled } from "@/lib/use-messaging-enabled";
import { activeHref } from "@/lib/nav/active";
import { canGoBackInApp } from "@/lib/nav/back";
import { cn } from "@/lib/utils";
import { HOST_INBOX, HOST_TABS } from "@/components/host/host-nav";

const LABELS = {
  host: "Host",
  dashboard: "Dashboard",
  inbox: "Messages", // the tab's name (Airbnb: Messages)
  "bank-info": "Bank details",
  "add-listing": "Add listing",
  "edit-listing": "Edit listing",
  "booking-details": "Booking details",
  "active-bookings": "Active bookings",
  "review-guest": "Review guest",
  "current-stays": "Current stays",
  kyc: "KYC",
};

const isId = (seg) => /^[a-f0-9]{24}$/i.test(seg);
const label = (seg) =>
  LABELS[seg] || (isId(seg) ? "Details" : (seg.charAt(0).toUpperCase() + seg.slice(1)).replace(/-/g, " "));

function PhoneBar() {
  const pathname = usePathname();
  const router = useRouter();
  const tab = [...HOST_TABS, { name: "Messages", href: HOST_INBOX }].find((t) => t.href === pathname);
  const named = pathname.split("/").filter((seg) => seg && !isId(seg));
  const title = tab ? tab.name : label(named[named.length - 1] || "dashboard");
  return (
    <header className="z-10 flex h-16 w-full shrink-0 items-center gap-1 border-b bg-white px-2 md:hidden">
      {tab ? null : (
        <button
          type="button"
          aria-label="Back"
          // the previous page in the app, else the dashboard (opened from a link or a new tab)
          onClick={() => (canGoBackInApp() ? router.back() : router.push("/host/dashboard"))}
          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-absoluteDark transition-colors active:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
      )}
      <p className={cn("truncate text-base font-semibold text-absoluteDark", tab && "px-2")}>{title}</p>
    </header>
  );
}

export function Crumbs() {
  const pathname = usePathname();
  const segs = pathname.split("/").filter(Boolean);
  // /host/dashboard/... → Dashboard › …; /host/inbox → Inbox
  const start = segs[0] === "host" ? 1 : 0;
  const trail = segs.slice(start).map((seg, i) => ({ seg, href: "/" + segs.slice(0, start + i + 1).join("/") }));
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          return (
            <li key={c.href} className="flex min-w-0 items-center gap-1.5">
              {i > 0 ? <span aria-hidden="true" className="text-gray-400">›</span> : null}
              {last ? (
                <span aria-current="page" className="truncate font-medium text-absoluteDark">
                  {label(c.seg)}
                </span>
              ) : (
                <Link href={c.href} className="truncate rounded-md text-stone transition-colors [@media(hover:hover)]:hover:text-absoluteDark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen">
                  {label(c.seg)}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function HostHeader() {
  const pathname = usePathname();
  const { unreadCount } = useUnreadCount();
  const messagingOn = useMessagingEnabled();
  // Messaging switched off by an admin: no Messages tab.
  const tabs = HOST_TABS.filter((t) => messagingOn || t.href !== HOST_INBOX);
  const active = activeHref(pathname, tabs);

  return (
    <header className="z-10 hidden h-16 w-full shrink-0 border-b bg-white font-poppins md:block">
      {/* 1fr | tabs | 1fr: the tabs stay centred on the page, as in the guest header */}
      <div className="mx-auto grid h-full max-w-[1400px] grid-cols-[1fr_minmax(0,max-content)_1fr] items-center gap-4 px-4 lg:px-6">
        <Link
          href="/host/dashboard"
          aria-label="Majestic Escape hosting home"
          className="flex min-h-[44px] items-center justify-self-start rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
        >
          <Image className="hidden h-6 w-auto lg:block" width={200} height={40} src="/images/logo.svg" alt="" />
          <Image className="h-6 w-auto lg:hidden" width={200} height={40} src="/logo.png" alt="" />
        </Link>
        <nav aria-label="Hosting" className="min-w-0">
          <ul className="flex items-center gap-1">
            {tabs.map((t) => {
              const on = active === t.href;
              const count = t.href === HOST_INBOX ? unreadCount : 0;
              return (
                <li key={t.href} className={t.href === HOST_INBOX ? "msg-only" : undefined}>
                  <Link
                    href={t.href}
                    aria-current={on ? "page" : undefined}
                    aria-label={count > 0 ? `${t.name}, ${countLabel(count, 99)} unread` : undefined}
                    className={cn(
                      "relative inline-flex h-10 items-center whitespace-nowrap rounded-full px-4 text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen",
                      on ? "bg-gray-100 font-semibold text-absoluteDark" : "text-stone [@media(hover:hover)]:hover:bg-gray-50 [@media(hover:hover)]:hover:text-absoluteDark",
                    )}
                  >
                    {t.name}
                    <CountBadge count={count} className="-right-1 -top-1" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex items-center gap-2 justify-self-end">
          <Link
            href="/"
            className="hidden h-[44px] items-center whitespace-nowrap rounded-full px-4 text-sm font-medium text-stone transition-colors duration-200 [@media(hover:hover)]:hover:bg-gray-100 [@media(hover:hover)]:hover:text-absoluteDark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen lg:inline-flex"
          >
            Switch to travelling
          </Link>
          <UserDropdownMenu />
        </div>
      </div>
    </header>
  );
}

export default function HostTopBar() {
  return (
    <>
      <PhoneBar />
      <HostHeader />
    </>
  );
}

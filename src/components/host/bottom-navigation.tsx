"use client";

// Host tab bar for phones, Airbnb's hosting layout: Home · Bookings · Listings · Messages · Menu.
// Menu is a page (/host/dashboard/menu) like the guest Profile tab, so the bar stays on screen and
// marks where you are; it stays lit on the pages the Menu leads to (components/host/host-nav).
import { usePathname } from "next/navigation";
import { useUnreadCount } from "@/contexts/UnreadCountContext";
import { useMessagingEnabled } from "@/lib/use-messaging-enabled";
import { activeHref } from "@/lib/nav/active";
import { BottomTabBar, BottomTabItem } from "@/components/nav/bottom-tab-bar";
import { HOST_INBOX, HOST_MENU_TAB, HOST_TABS } from "@/components/host/host-nav";

export default function HostBottomNavigation() {
  const pathname = usePathname();
  const { unreadCount } = useUnreadCount();
  const messagingOn = useMessagingEnabled();

  // Messaging switched off by an admin: no Messages tab, and the bar re-divides.
  const tabs = [...HOST_TABS.filter((t) => messagingOn || t.href !== HOST_INBOX), HOST_MENU_TAB];
  const active = activeHref(pathname, tabs);

  return (
    // production's host bar: 4.5rem tall, medium-weight labels
    // auto columns (no `columns`): a Messages tab hidden by <html data-msg="off"> before
    // hydration then takes no slot either (globals.css .msg-only)
    <BottomTabBar label="Host" listClassName="h-[4.5rem]">
      {tabs.map((item) => (
        <BottomTabItem
          key={item.name}
          href={item.href}
          label={item.name}
          icon={item.icon}
          active={active === item.href}
          count={item.href === HOST_INBOX ? unreadCount : 0}
          labelClassName="font-medium"
          className={item.href === HOST_INBOX ? "msg-only" : undefined}
        />
      ))}
    </BottomTabBar>
  );
}

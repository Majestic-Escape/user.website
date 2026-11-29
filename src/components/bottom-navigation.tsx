"use client";

// Guest tab bar for phones, Airbnb's layout: Explore · Help · Log in signed
// out, Explore · Trips · Messages · Profile signed in. The old Menu sheet's
// links live on the Profile page (/profile), like Airbnb's Profile tab, so
// every tab is a real page: the bar stays visible and marks where you are.
// Shared nav parts (components/nav/*): green pill behind the active icon,
// aria-current, 44 px+ targets, safe-area aware.
import { usePathname } from "next/navigation";
import { CircleUserRound, HandHelping, Luggage, MessageSquare, Search } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useUnreadCount } from "@/contexts/UnreadCountContext";
import { useMessagingEnabled } from "@/lib/use-messaging-enabled";
import { loginHref } from "@/lib/auth-return";
import { activeHref, type NavMatch } from "@/lib/nav/active";
import { cn } from "@/lib/utils";
import { BottomTabBar, BottomTabItem } from "@/components/nav/bottom-tab-bar";

type Item = NavMatch & { name: string; icon: React.ComponentType<{ className?: string }> };

const explore: Item = { name: "Explore", href: "/", icon: Search, exact: true };

const signedOutTabs: Item[] = [
  explore,
  { name: "Help", href: "/help-center", icon: HandHelping },
  { name: "Log in", href: "/profile", icon: CircleUserRound, also: ["/login", "/register", "/login-options"] },
];

const signedInTabs: Item[] = [
  explore,
  { name: "Trips", href: "/manage-bookings", icon: Luggage, also: ["/booking-summary"] },
  { name: "Messages", href: "/messages", icon: MessageSquare },
  { name: "Profile", href: "/profile", icon: CircleUserRound, also: ["/account"] },
];

export function BottomNavigation() {
  const pathname = usePathname();
  const { user, authReady } = useAuth();
  const { unreadCount } = useUnreadCount();
  const messagingOn = useMessagingEnabled();

  const tab = (item: Item, active: string | null, className?: string) => (
    <BottomTabItem
      key={item.name}
      href={item.href}
      label={item.name}
      icon={item.icon}
      active={active === item.href}
      count={item.name === "Messages" ? unreadCount : 0}
      // remember this page: the Profile page's Log in brings the visitor back here
      onClick={item.name === "Log in" ? () => loginHref() : undefined}
      className={className}
    />
  );

  return (
    <BottomTabBar label="Main">
      {/* Until the stored session has been read (hydration), both variants are
          in the HTML and CSS shows the right one: <html data-auth / data-msg>
          is set before first paint (app/layout.tsx). No grey placeholders, and
          no signed-out tabs flashing for signed-in visitors. */}
      {!authReady ? (
        <>
          {tab(explore, activeHref(pathname, [explore]))}
          {signedOutTabs.slice(1).map((item) => tab(item, activeHref(pathname, signedOutTabs), "auth-out-only"))}
          {signedInTabs.slice(1).map((item) =>
            tab(item, activeHref(pathname, signedInTabs), cn("auth-in-only", item.href === "/messages" && "msg-only")),
          )}
        </>
      ) : (
        // Messaging switched off by an admin: no Messages tab, and the bar re-divides.
        (user ? signedInTabs : signedOutTabs)
          .filter((t) => messagingOn || t.href !== "/messages")
          .map((item, _i, list) => tab(item, activeHref(pathname, list)))
      )}
    </BottomTabBar>
  );
}

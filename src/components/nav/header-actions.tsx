"use client";

// Right-hand side of the desktop headers (stays header and the site header):
// "Switch to Hosting", Messages with its unread count, the account menu — or,
// signed out, "Become a Host" and "Login". One component so both headers look
// and behave the same: pill-shaped hover/focus, 44 px targets, the unread
// count in the Messages link's accessible name.
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useUnreadCount } from "@/contexts/UnreadCountContext";
import { useMessagingEnabled } from "@/lib/use-messaging-enabled";
import { UserDropdownMenu } from "@/components/user-dropdown-menu";
import AccountMenu from "@/components/nav/account-menu";
import { IconLink } from "@/components/nav/icon-button";
import { cn } from "@/lib/utils";

const textLink =
  "inline-flex h-[44px] items-center rounded-full px-4 text-sm font-medium text-stone transition-colors duration-200 " +
  "[@media(hover:hover)]:hover:bg-gray-100 [@media(hover:hover)]:hover:text-absoluteDark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen";

export default function HeaderActions({ showBecomeHost = false, className }: { showBecomeHost?: boolean; className?: string }) {
  const { user, returnUrl, authReady } = useAuth();
  const { unreadCount } = useUnreadCount();
  const messagingOn = useMessagingEnabled();
  const pathname = usePathname();

  // Until the stored session is read (hydration) both variants are in the
  // HTML and CSS shows the right one (<html data-auth / data-msg>, set before
  // first paint in app/layout.tsx): no grey placeholder, no "Login" flash.
  if (!authReady) {
    return (
      <>
        {signedIn(cn("auth-in-only", className), "msg-only")}
        {signedOut(cn("auth-out-only", className))}
      </>
    );
  }
  // msg-only also after hydration: a stored "off" hides it until the lookup agrees (no flash)
  return user ? signedIn(className, "msg-only") : signedOut(className);

  function signedIn(navClassName?: string, messagesClassName?: string) {
    return (
      <nav aria-label="Account" className={cn("ml-auto hidden items-center gap-1 md:flex", navClassName)}>
        <Link href="/host/dashboard" className={cn(textLink, "hidden lg:inline-flex")}>
          Switch to Hosting
        </Link>
        {messagingOn ? <IconLink href="/messages" label="Messages" icon={MessageSquare} count={unreadCount} active={pathname.startsWith("/messages")} iconClassName={pathname.startsWith("/messages") ? undefined : "text-muted-foreground"} className={messagesClassName} /> : null}
        <UserDropdownMenu />
      </nav>
    );
  }
  function signedOut(navClassName?: string) {
    return (
      <nav aria-label="Account" className={cn("ml-auto hidden items-center gap-2 md:flex", navClassName)}>
        {showBecomeHost ? (
          // the host landing first (Airbnb's "Airbnb your home"); it was /login, a dead end for someone new
          <Link href="/hosting" className={cn(textLink, "hidden text-base text-absoluteDark lg:inline-flex")}>
            Become a Host
          </Link>
        ) : null}
        {/* Airbnb's signed-out menu: Log in / Sign up first, then hosting and help */}
        <AccountMenu
          label="Menu"
          entries={[
            { type: "link", label: "Log in", href: returnUrl ? `/login?returnUrl=${encodeURIComponent(decodeURIComponent(returnUrl))}` : "/login", strong: true },
            { type: "link", label: "Sign up", href: "/register" },
            { type: "separator" },
            { type: "link", label: "Become a Host", href: "/hosting" },
            { type: "link", label: "Help Centre", href: "/help-center" },
            { type: "link", label: "FAQ", href: "/faq" },
          ]}
        />
      </nav>
    );
  }
}

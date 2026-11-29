"use client";

// Guest account menu in the desktop headers (components/nav/account-menu).
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import AccountMenu from "@/components/nav/account-menu";
import { useMessagingEnabled } from "@/lib/use-messaging-enabled";

export function UserDropdownMenu() {
  const { logout, user } = useAuth();
  const messagingOn = useMessagingEnabled();
  const router = useRouter();
  const initial = String(user?.name || user?.firstName || "").trim().charAt(0).toUpperCase();

  const handleLogout = () => {
    logout();
    // Same destination as the host menu and the mobile navigation; without
    // it the account pages stayed on screen with the signed-out data.
    router.push("/login");
  };

  return (
    // Grouped like Airbnb's menu: your trips and messages first (bold), then
    // settings and help, then Log out.
    <AccountMenu
      initial={initial}
      entries={[
        { type: "link", label: "Trips", href: "/manage-bookings", strong: true },
        ...(messagingOn ? [{ type: "link", label: "Messages", href: "/messages", strong: true }] : []),
        { type: "link", label: "Profile", href: "/profile", strong: true },
        { type: "separator" },
        { type: "link", label: "Account settings", href: "/account/personal-info" },
        { type: "link", label: "Help Centre", href: "/help-center" },
        // the header shows "Switch to Hosting" itself from lg up
        { type: "link", label: "Switch to hosting", href: "/host/dashboard", className: "lg:hidden" },
        { type: "separator" },
        { type: "action", label: "Log out", onSelect: handleLogout },
      ]}
    />
  );
}

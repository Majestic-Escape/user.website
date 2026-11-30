"use client";

// Host menu pill in the md+ host header (components/nav/account-menu): the
// hosting pages the header tabs have no room for, grouped as on the phone
// Menu page (components/host/host-nav), then the account and Log out.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import AccountMenu from "@/components/nav/account-menu";
import { HOST_MENU_SECTIONS } from "@/components/host/host-nav";

export function UserDropdownMenu() {
  const { user, logout, authReady } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    localStorage.clear();
    sessionStorage.clear();
    router.push("/login");
  };

  // Signed out once the stored session is known → login. Never during render
  // (the session is read in an effect, so the first render has no user yet).
  useEffect(() => {
    if (authReady && !user) router.push("/login");
  }, [authReady, user, router]);

  if (!user) {
    return <span className="h-[44px] w-[78px] shrink-0 animate-pulse rounded-full bg-gray-200 motion-reduce:animate-none" aria-hidden="true" />;
  }
  const initial = (String(user.name || user.firstName || "").trim()[0] || "").toUpperCase();
  return (
    <AccountMenu
      label="Menu"
      initial={initial || undefined}
      entries={[
        // the first group in bold, as in Airbnb's menu
        ...HOST_MENU_SECTIONS.flatMap((s, i) => [
          ...(i > 0 ? [{ type: "separator" }] : []),
          ...s.rows.map((r) => ({ type: "link", label: r.label, href: r.href, strong: i === 0 })),
        ]),
        { type: "separator" },
        { type: "link", label: "Account", href: "/account/personal-info" },
        // last seen & online; a messaging setting, gone while messaging is off
        { type: "link", label: "Privacy", href: "/account/privacy", className: "msg-only" },
        // md: the header has no room for the "Switch to travelling" link
        { type: "link", label: "Switch to travelling", href: "/", className: "lg:hidden" },
        { type: "separator" },
        { type: "action", label: "Log out", onSelect: handleLogout },
      ]}
    />
  );
}

"use client";

// The host Menu tab (Airbnb's hosting Menu): your account, the way back to travelling, the hosting
// pages the tab bar has no room for, and Log out. Same parts as the guest Profile page; the md+
// header's menu pill lists the same pages (components/host/host-nav).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Luggage } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, PRIVACY_ROW, Section, cardCls } from "@/components/nav/profile-hub";
import { HOST_MENU_SECTIONS } from "@/components/host/host-nav";

export default function HostMenuHub() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const name = String(user?.name || user?.firstName || "").trim();

  const handleLogout = () => {
    logout();
    localStorage.clear();
    sessionStorage.clear();
    router.push("/login");
  };

  return (
    <div className="mx-auto w-full max-w-2xl font-poppins">
      <h1 className="font-bricolage text-[28px] font-semibold leading-tight text-absoluteDark">Menu</h1>

      <div className="mt-6 space-y-4">
        <Link href="/account/personal-info" className={cardCls}>
          <Avatar name={name} src={user?.avatar || undefined} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-semibold text-absoluteDark">{name || "Your account"}</span>
            <span className="block text-sm text-stone">Show profile</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-stone" aria-hidden="true" />
        </Link>
        <Link href="/" className={cardCls}>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-absoluteDark">Switch to travelling</span>
            <span className="block text-sm text-stone">Find and book stays as a guest.</span>
          </span>
          <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primaryGreen/10 text-primaryGreen">
            <Luggage className="h-6 w-6" />
          </span>
        </Link>
      </div>

      {/* like the guest Profile: Account right after the cards. The whole section goes while
          messaging is off (its only row, last seen & online, is a messaging setting). */}
      <div className="msg-only">
        <Section title="Account" rows={[PRIVACY_ROW]} />
      </div>

      {HOST_MENU_SECTIONS.map((s) => (
        <Section key={s.title} title={s.title} rows={s.rows} />
      ))}

      <div className="mt-8">
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[44px] items-center rounded-lg px-1 text-base font-semibold text-absoluteDark underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
        >
          Log out
        </button>
      </div>
    </div>
  );
}

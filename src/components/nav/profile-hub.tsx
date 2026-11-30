"use client";

// The Profile tab (Airbnb's layout): who you are, a way into hosting, then the
// account, help, legal and info pages in short groups, and Log out. Signed out
// it offers Log in / Sign up instead of the account card. Replaces the old
// Menu sheet, so the tab bar stays on screen and marks Profile as the page.
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  ChevronRight,
  CircleHelp,
  FileText,
  Handshake,
  Info,
  Lock,
  Newspaper,
  ReceiptText,
  Scale,
  Shield,
  ShieldCheck,
  Undo2,
  User,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountProfile } from "@/lib/account-profile";
import { cn } from "@/lib/utils";

// Shared with the host Menu page (components/host/host-menu-hub.tsx). `className` goes on the row
// (e.g. "msg-only": hidden while messaging is off, see globals.css).
export type Row = { label: string; href: string; icon: React.ComponentType<{ className?: string }>; className?: string };

// Only pages that exist: /account has no security, payments or taxes pages (they were 404s here).
// Privacy (last seen & online) is a messaging setting, so it goes when messaging does.
export const PRIVACY_ROW: Row = { label: "Privacy", href: "/account/privacy", icon: Lock, className: "msg-only" };
const ACCOUNT: Row[] = [{ label: "Personal information", href: "/account/personal-info", icon: User }, PRIVACY_ROW];
const SUPPORT: Row[] = [
  { label: "Help Centre", href: "/help-center", icon: CircleHelp },
  { label: "FAQ", href: "/faq", icon: FileText },
  { label: "Safety tips", href: "/safety-tips", icon: Shield },
];
// the host landing first, like the header's link (was /login: a dead end for someone new)
const HOSTING_SIGNED_OUT: Row[] = [{ label: "Become a Host", href: "/hosting", icon: Building2 }];
const HOSTING_SIGNED_IN: Row[] = [{ label: "Host FAQ", href: "/host-faq", icon: FileText }];
const LEGAL: Row[] = [
  { label: "Terms of Service", href: "/terms-of-service", icon: Scale },
  { label: "Privacy Policy", href: "/privacy-policy", icon: ShieldCheck },
  { label: "Cancellation Policy", href: "/cancellation-policy", icon: ReceiptText },
  { label: "Refund Policy", href: "/refund-policy", icon: Undo2 },
];
const MORE: Row[] = [
  { label: "About", href: "/about", icon: Info },
  { label: "Blogs", href: "/blogs", icon: Newspaper },
  { label: "Partners", href: "/partners", icon: Handshake },
];

export const cardCls =
  "flex items-center gap-4 rounded-2xl bg-white p-5 shadow-[0_6px_20px_rgba(0,0,0,0.10)] ring-1 ring-black/5 transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen motion-reduce:active:scale-100";

export function Section({ title, rows }: { title: string; rows: Row[] }) {
  const router = useRouter();
  // 18 secondary pages: not all prefetched on every Profile visit, but each one as soon as a
  // finger lands on it / the pointer hovers / it gets focus, so the tap itself rarely waits.
  const warm = (href: string) => () => router.prefetch(href);
  return (
    <section className="mt-8">
      <h2 className="font-bricolage text-lg font-semibold text-absoluteDark">{title}</h2>
      <ul className="mt-1">
        {rows.map(({ label, href, icon: Icon, className }) => (
          <li key={href + label} className={className}>
            <Link
              href={href}
              prefetch={false}
              onPointerEnter={warm(href)}
              onPointerDown={warm(href)}
              onFocus={warm(href)}
              className="flex min-h-[56px] items-center gap-4 border-b border-gray-100 px-1 text-[15px] text-absoluteDark transition-colors duration-150 active:bg-gray-50 [@media(hover:hover)]:hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primaryGreen"
            >
              <Icon className="h-6 w-6 shrink-0 text-graphite" aria-hidden="true" />
              <span className="min-w-0 flex-1">{label}</span>
              <ChevronRight className="h-5 w-5 shrink-0 text-stone" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Avatar({ name, src }: { name: string; src?: string }) {
  const initial = (name.trim()[0] || "").toUpperCase();
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- profile photos come from the account, any host
    <img src={src} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-absoluteDark text-xl font-semibold text-white">
      {initial || <User className="h-6 w-6" />}
    </span>
  );
}

export default function ProfileHub() {
  const { user, authReady, logout } = useAuth();
  const router = useRouter();
  // The stored session usually holds only the e-mail: the name and photo come from the account
  // (the same cached query as Personal information). Airbnb's card shows the first name.
  const { data: profile, isError: profileFailed } = useAccountProfile(user?.email);
  const name = String(profile?.firstName || user?.firstName || user?.name || "").trim();
  const photo = profile?.profilePicture || user?.avatar || undefined;
  const nameLoading = !name && !!user?.email && !profileFailed;

  // same as the old Menu sheet's Logout
  const handleLogout = () => {
    logout();
    localStorage.clear();
    sessionStorage.clear();
    router.push("/login");
  };

  // Until the stored session is read, both variants are in the HTML and CSS
  // shows the right one (<html data-auth>, set before first paint): no flash.
  const showIn = authReady ? !!user : true;
  const showOut = authReady ? !user : true;
  const inCls = authReady ? undefined : "auth-in-only";
  const outCls = authReady ? undefined : "auth-out-only";

  return (
    <div className="mx-auto w-full max-w-2xl px-5 pb-[calc(var(--guest-tab-bar-h)+32px)] pt-24 font-poppins md:pb-16 md:pt-32">
      <h1 className="font-bricolage text-[28px] font-semibold leading-tight text-absoluteDark">Profile</h1>

      {showIn ? (
        <div className={cn("mt-6 space-y-4", inCls)}>
          <Link href="/account/personal-info" className={cardCls}>
            <Avatar name={name} src={photo} />
            <span className="min-w-0 flex-1">
              {nameLoading ? (
                // the name is on its way: a quiet bar, not a generic "Your account"
                <span className="block py-1" aria-label="Your profile">
                  <span aria-hidden="true" className="block h-5 w-32 animate-pulse rounded-md bg-gray-200 motion-reduce:animate-none" />
                </span>
              ) : (
                <span className="block truncate text-lg font-semibold text-absoluteDark">{name || "Your profile"}</span>
              )}
              <span className="block text-sm text-stone">Show profile</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-stone" aria-hidden="true" />
          </Link>
          <Link href="/host/dashboard" className={cardCls}>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-absoluteDark">Switch to hosting</span>
              <span className="block text-sm text-stone">Manage your listings, bookings and payouts.</span>
            </span>
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primaryGreen/10 text-primaryGreen">
              <Building2 className="h-6 w-6" />
            </span>
          </Link>
        </div>
      ) : null}

      {showOut ? (
        <div className={cn("mt-3", outCls)}>
          <p className="text-base text-stone">Log in to start planning your next trip.</p>
          <Link
            href="/login"
            className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-full bg-primaryGreen px-6 font-bricolage text-base font-semibold text-white shadow-sm transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-brightGreen active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-absoluteDark focus-visible:ring-offset-2 motion-reduce:active:scale-100"
          >
            Log in
          </Link>
          <p className="mt-4 text-sm text-graphite">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="font-semibold text-absoluteDark underline underline-offset-2">
              Sign up
            </Link>
          </p>
        </div>
      ) : null}

      {showIn ? (
        <div className={inCls}>
          <Section title="Account" rows={ACCOUNT} />
        </div>
      ) : null}
      <Section title="Help" rows={SUPPORT} />
      {showIn ? (
        <div className={inCls}>
          <Section title="Hosting" rows={HOSTING_SIGNED_IN} />
        </div>
      ) : null}
      {showOut ? (
        <div className={outCls}>
          <Section title="Hosting" rows={HOSTING_SIGNED_OUT} />
        </div>
      ) : null}
      <Section title="Legal" rows={LEGAL} />
      <Section title="More" rows={MORE} />

      {showIn ? (
        <div className={cn("mt-8", inCls)}>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[44px] items-center rounded-lg px-1 text-base font-semibold text-absoluteDark underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
          >
            Log out
          </button>
        </div>
      ) : null}
    </div>
  );
}

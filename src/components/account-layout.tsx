"use client";

import { ReactNode, useEffect, useState } from "react";
import AccountHeader from "./account-header";
import { readStoredToken } from "@/lib/session";
import NotAuthorized from "@/components/not-authorized";

interface LayoutProps {
  children: ReactNode;
  /** The breadcrumb's last item (md+); phones show it in the top bar (pushed-pages). */
  title?: string;
}

// Account pages (Personal information): white page right under the header. On phones the top bar is
// the page's own Back + title (components/nav/guest-phone-bar, lib/nav/pushed-pages), so the
// "Profile › Personal information" breadcrumb is only drawn from md up.
export default function AccountLayout({ children, title }: LayoutProps) {
  const [isAuth, setIsAuth] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    // Presence check only (the API enforces auth). Before it ran, a spinner used to fill the screen
    // for a frame; the page now stays blank that frame and paints its own skeleton.
    setIsAuth(!!readStoredToken());
    setChecked(true);
  }, []);

  if (checked && !isAuth) {
    return <NotAuthorized />;
  }
  return (
    <div className="min-h-screen bg-white pt-12 font-poppins md:pt-[76px]">
      <div className="hidden md:block">
        <div className="mx-auto max-w-[1400px]">
          <AccountHeader title={title} />
        </div>
      </div>
      {/* min-w-0: a long e-mail must wrap, never widen the page. A div: the (landing) layout's
          <main> already wraps this page (two main landmarks confuse screen readers). */}
      <div className="min-w-0">{checked ? children : null}</div>
    </div>
  );
}

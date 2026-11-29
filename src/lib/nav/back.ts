"use client";
// Airbnb-style Back on pages that drop the site header (the stay page on phones):
// the previous page in this app, or home when the page was opened directly (a
// shared link, a new tab), where history.back() would leave the site or do
// nothing at all.
//
// Every history entry gets its depth in history.state, next to Next's own state
// (spread through untouched, like lib/ui/layers). A reload keeps the entry's
// state, so the depth survives it. If a router.replace ever drops the key, Back
// falls back to home rather than guessing.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const KEY = "meDepth";
let current = -1; // depth of the entry on screen; -1 before this load's first page

/** Mounted once (root layout). */
export function NavDepth() {
  const pathname = usePathname();
  useEffect(() => {
    const state = window.history.state ?? {};
    if (typeof state[KEY] === "number") {
      current = state[KEY]; // back / forward / reload onto a known entry
      return;
    }
    current += 1; // a new entry (0 on a fresh load)
    try {
      window.history.replaceState({ ...state, [KEY]: current }, "");
    } catch {
      // history unavailable (sandboxed frame): Back goes home
    }
  }, [pathname]);
  return null;
}

export function canGoBackInApp(): boolean {
  if (typeof window === "undefined") return false;
  const depth = window.history.state?.[KEY];
  return typeof depth === "number" && depth > 0;
}

export function goBack(router: { back: () => void; push: (href: string) => void }) {
  if (canGoBackInApp()) router.back();
  else router.push("/");
}

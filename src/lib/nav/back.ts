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
let first = -1; // depth of this page load's first entry: older entries belong to earlier loads
let replacing = false; // the next page change replaces the entry on screen (no new history entry)

/** Mounted once (root layout). */
export function NavDepth() {
  const pathname = usePathname();
  useEffect(() => {
    const state = window.history.state;
    if (typeof state?.[KEY] === "number") {
      current = state[KEY]; // back / forward / reload onto a known entry
      if (first < 0) first = current;
      replacing = false;
      return;
    }
    if (replacing) {
      replacing = false; // same depth as the entry it replaced
    } else if (current < 0) {
      // A fresh document. It still has an in-app page behind it when it was
      // reached from this site in the same tab: a full page load between our
      // own pages (Next falls back to one when its data request fails, as seen
      // on staging), not a shared link, a search result or a new tab.
      let fromApp = false;
      try {
        fromApp = !!document.referrer && new URL(document.referrer).origin === window.location.origin && window.history.length > 1;
      } catch {
        fromApp = false;
      }
      current = fromApp ? 1 : 0;
      first = current;
    } else {
      current += 1; // a new entry of a client-side navigation
    }
    // Only next to Next's own state: a state without it makes Next reload the
    // page when Back lands on that entry.
    if (!state || typeof state !== "object") return;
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

/** router.replace to another page without counting it as a step (a redirect
 * after sign-in would otherwise give the page a Back that leaves the site). */
export function replaceTo(router: { replace: (href: string) => void }, href: string) {
  try {
    replacing = new URL(href, window.location.href).pathname !== window.location.pathname;
  } catch {
    replacing = false;
  }
  router.replace(href);
}

export function goBack(router: { back: () => void; push: (href: string) => void }) {
  if (canGoBackInApp()) router.back();
  else router.push("/");
}

/** Depth of the entry on screen (-1 before the first page has mounted). */
export function navDepth(): number {
  return current;
}

/** Steps back to the entry at `depth` (1..max) when it and every entry after
 * it were rendered by this page load, so going back is an in-app step and not
 * a page load; else 0. */
export function stepsBackTo(depth: number, max = 2): number {
  const steps = current - depth;
  return first >= 0 && depth >= first && steps >= 1 && steps <= max ? steps : 0;
}

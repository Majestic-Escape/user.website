"use client";

// Every tap that leaves the page answers at once, and the network's state is said out loud:
//  - a thin bar at the very top starts with the tap on a link (not when the next page's data lands)
//    and finishes when the address changes. Only drawn if that takes over ~100 ms, so a prefetched,
//    instant page never flashes it. 8 s without a change: it stops quietly (a link that did not go).
//  - still loading after 6 s: "Still loading. Your connection seems slow."
//  - offline: "You're offline", and a tap on a link stays on this page (no browser error page);
//    the pill says so again. Back online: "Back online" for 2 s.
// Mounted once in app/layout.tsx; reads no router hooks besides usePathname (no Suspense needed).
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

const SHOW_AFTER_MS = 100;
const SLOW_AFTER_MS = 6000;
const GIVE_UP_AFTER_MS = 8000;

type Pill = null | "offline" | "offline-tap" | "online" | "slow";

export function NavFeedback() {
  const pathname = usePathname();
  const [bar, setBar] = useState<"off" | "run" | "done">("off");
  const [pill, setPill] = useState<Pill>(null);
  const nav = useRef<{ from: string; timers: number[]; poll: number } | null>(null);
  const offline = useRef(false);

  const finish = (shown: boolean) => {
    const n = nav.current;
    if (!n) return;
    n.timers.forEach((t) => window.clearTimeout(t));
    window.clearInterval(n.poll);
    nav.current = null;
    setPill((p) => (p === "slow" ? null : p));
    if (shown) {
      setBar("done");
      window.setTimeout(() => setBar((b) => (b === "done" ? "off" : b)), 250);
    } else setBar("off");
  };

  useEffect(() => {
    // the address changed: the new page is on its way to the screen
    if (nav.current && nav.current.from !== window.location.href) finish(true);
  }, [pathname]);

  useEffect(() => {
    offline.current = typeof navigator !== "undefined" && navigator.onLine === false;
    if (offline.current) setPill("offline");
    let onlineTimer = 0;
    const goOffline = () => {
      offline.current = true;
      window.clearTimeout(onlineTimer);
      setPill("offline");
    };
    const goOnline = () => {
      offline.current = false;
      setPill("online");
      onlineTimer = window.setTimeout(() => setPill((p) => (p === "online" ? null : p)), 2000);
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page / #hash
      if (offline.current || navigator.onLine === false) {
        // nothing to load it with: stay here instead of the browser's offline error page
        e.preventDefault();
        e.stopPropagation();
        setPill("offline-tap");
        return;
      }
      if (nav.current) finish(false);
      const from = window.location.href;
      const n = { from, timers: [] as number[], poll: 0 };
      nav.current = n;
      n.timers.push(window.setTimeout(() => nav.current === n && setBar("run"), SHOW_AFTER_MS));
      n.timers.push(window.setTimeout(() => nav.current === n && setPill((p) => p ?? "slow"), SLOW_AFTER_MS));
      n.timers.push(window.setTimeout(() => nav.current === n && finish(false), GIVE_UP_AFTER_MS));
      // a search-only change (?location=…) keeps the pathname: watch the address itself
      n.poll = window.setInterval(() => {
        if (nav.current === n && window.location.href !== n.from) finish(true);
      }, 100);
    };
    // capture on document: runs before React's handlers, so an offline tap never starts a navigation
    document.addEventListener("click", onClick, true);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
      window.clearTimeout(onlineTimer);
    };
  }, []);

  const pillText =
    pill === "offline"
      ? "You're offline"
      : pill === "offline-tap"
        ? "You're offline. Try again when you're back online."
        : pill === "online"
          ? "Back online"
          : pill === "slow"
            ? "Still loading. Your connection seems slow."
            : "";

  return (
    <>
      <div
        aria-hidden="true"
        data-nav-progress={bar}
        className={cn(
          "pointer-events-none fixed inset-x-0 top-0 z-[10001] h-[3px] overflow-hidden transition-opacity duration-200",
          bar === "off" ? "opacity-0" : "opacity-100",
        )}
      >
        <div
          className={cn(
            "h-full bg-primaryGreen",
            bar === "run" ? "me-nav-progress-run" : bar === "done" ? "w-full transition-[width] duration-200" : "w-0",
          )}
        />
      </div>
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+60px)] z-[10001] flex justify-center px-4 md:top-[92px]"
      >
        {pill ? (
          <span
            key={pill}
            data-net-pill={pill}
            className={cn(
              "inline-flex max-w-full items-center gap-2 rounded-full px-4 py-2 font-poppins text-sm font-medium shadow-lg me-fade-in",
              pill === "online" ? "bg-primaryGreen text-white" : "bg-absoluteDark text-white",
            )}
          >
            {pill === "online" ? <Wifi className="h-4 w-4 shrink-0" aria-hidden="true" /> : pill === "slow" ? null : <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span className="min-w-0">{pillText}</span>
          </span>
        ) : null}
      </div>
    </>
  );
}

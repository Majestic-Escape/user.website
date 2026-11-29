"use client";

import ProtectedRoute from "@/components/protected-route";
import HostBottomNavigation from "@/components/host/bottom-navigation";
import HostTopBar from "@/components/host/host-top-bar";
import { MessagingRouteGuard } from "@/components/messaging-route-guard";
import RouteLoading from "@/components/route-loading";

// `messagingEnabled` is the server's read of the admin Messaging switch for this
// request (see ./layout.jsx); while it is off the inbox page is not rendered.
export default function InboxLayoutClient({ children, messagingEnabled = true }) {
  return (
    <ProtectedRoute optimistic>
      {/* One tree for every width — the same shape as the dashboard layout
          (8d1605f). The mobile header and the bottom navigation are md:hidden,
          the md+ header (64 px, which the heights below assume) is md-only,
          and the inbox page itself is mounted exactly once. Rendering it twice
          (a hidden mobile copy beside the desktop copy) doubled the page's
          socket handlers, its conversation/property fetches and every event
          it processed. */}
      <div className="relative flex min-h-svh w-full min-w-0 flex-col overflow-hidden bg-background">
        <HostTopBar />

        {/* Phones: the top bar (h-16) and the bottom navigation leave the
            visible screen minus both for the page; md+: the header (h-16)
            leaves the visible screen minus 4rem and the page scrolls inside
            (the list and the thread are their own scrollers). Visible
            screen, not 100vh: with the URL bar showing, 100vh is taller
            than the screen and the list's last rows ended up under the
            bottom navigation. md:flex-none: as a flex-1 item of the
            column wrapper its flex-basis overrode that height, so a
            long list or thread stretched the whole page (5000px+) and the
            page scrolled instead of the panes. */}
        <main className="min-h-[calc(var(--visible-vh)_-_4rem_-_var(--host-tab-bar-h))] flex-1 bg-muted/50 md:min-h-0 md:flex-none md:h-[calc(var(--visible-vh)_-_4rem)] md:bg-white md:overflow-hidden">
          <MessagingRouteGuard
            serverEnabled={messagingEnabled}
            home="/host/dashboard"
            homeLabel="Back to dashboard"
            fallback={<RouteLoading className="min-h-[60vh] pt-4" />}
          >
            {children}
          </MessagingRouteGuard>
        </main>
        <div className="md:hidden">
          <HostBottomNavigation />
        </div>
      </div>
    </ProtectedRoute>
  );
}

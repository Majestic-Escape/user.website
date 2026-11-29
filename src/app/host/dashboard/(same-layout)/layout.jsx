"use client";

import ProtectedRoute from "@/components/protected-route";
import HostBottomNavigation from "@/components/host/bottom-navigation";
import HostTopBar, { Crumbs } from "@/components/host/host-top-bar";

export default function DashboardLayout({ children }) {
  return (
    <ProtectedRoute>
      {/* One tree for every width. The phone header and tab bar and the md+
          header switch on `md:`; the page itself (`children`) is mounted
          exactly once. Rendering it twice (a hidden mobile copy and a hidden
          desktop copy) doubled every page's effects and network calls. */}
      <div className="flex min-h-svh min-w-0 flex-col bg-background">
        <HostTopBar />

        {/* phones: the fixed host tab bar (4.5rem + home indicator) must not
            cover the end of the page, so the bottom padding clears it */}
        <main className="min-h-[100vh] min-w-0 max-w-full flex-1 rounded-xl bg-muted/50 md:min-h-min p-8 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-8">
          <div className="mx-auto w-full max-w-[1280px]">
            {/* md+: the header holds the navigation, so the breadcrumb is the page's title line */}
            <div className="mb-6 hidden md:block">
              <Crumbs />
            </div>
            {children}
          </div>
        </main>
        <div className="md:hidden">
          <HostBottomNavigation />
        </div>
      </div>
    </ProtectedRoute>
  );
}

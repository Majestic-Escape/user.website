"use client";

import Navbar from "@/components/ui/nav-stays";
import Oldbar from "@/components/ui/navbar";
import FooterWrapper from "@/components/footer-wrapper";
import { BottomNavigation } from "@/components/bottom-navigation";
import { MobileNavbar } from "@/components/stays-mobile-navbar";
import { useAuth } from "@/contexts/AuthContext";
import { Toaster } from "sonner";
import FilterModal from "@/components/ui/modal";
import { PriceNavigation } from "@/components/ui/price-navigation";
import { GuestPhoneBar } from "@/components/nav/guest-phone-bar";
import { pushedPage } from "@/lib/nav/pushed-pages";
import { usePathname } from "next/navigation";
import { useMediaQuery } from "@/hooks/use-media-query";

export default function Layout({ children }) {
  const { modalFilter, setModalFilter, openModal, closeModal, toggleModal, stayBookable } =
    useAuth();
  const pathname = usePathname();

  // The search/filters sheet (components/ui/modal.tsx) freezes and restores
  // the page scroll itself. A second lock here ran after it, read the frozen
  // position as 0 and scrolled to the top when the sheet closed.
  // Check if current path is a stay detail page
  const isStayDetailPage =
    pathname.startsWith("/stay/") && pathname !== "/stay";

  // Checkout: no tab bar on phones (Airbnb's too), one tap away from leaving a payment.
  const isCheckout = pathname.startsWith("/book/");
  // A page opened from a tab (Personal information, Help pages, Legal, Trip details…): on phones
  // Back + title on top and no tab bar, like a pushed screen in Airbnb's app (lib/nav/pushed-pages).
  const pushed = pushedPage(pathname);
  const mainPage = pathname == "/";
  const isFilter = pathname.startsWith("/filter");
  const isLocation = pathname.startsWith("/location/");

  // Same breakpoint as the bars' own CSS (md = 768px): 641–767px used to get
  // neither the desktop header (hidden below md) nor the phone one.
  const isMobile = useMediaQuery("(max-width: 767px)");
  return (
    <>
      <div className="font-poppins">
        <div>
          {isStayDetailPage || mainPage || isFilter || isLocation ? (
            !isMobile ? (
              <Navbar />
            ) : null
          ) : (
            <Oldbar phoneHidden={!!pushed} />
          )}
          {pushed ? <GuestPhoneBar title={pushed.title} parent={pushed.parent} /> : null}
          {/* Stay pages on phones: the photos start at the top under the page's
              own Back / Share (components/stay/stay-hero), like Airbnb's listing
              page, so CSS hides this header while a hero is on the page
              (globals.css, .stay-phone-header). Unavailable / error / not-found
              views have no hero and keep it. It and the price bar hide
              themselves from md up, so both render from the first paint. */}
          {isStayDetailPage ? (
            <div className="stay-phone-header">
              <MobileNavbar />
            </div>
          ) : null}
          {/* {children} */}
          <main className={modalFilter ? "md:blur-sm" : ""}>
            {children}
          </main>
          <FilterModal isOpen={modalFilter} onClose={closeModal} />
          <FooterWrapper />
          {/* no price / Reserve bar on a stay that is not publicly bookable */}
          {isCheckout || pushed ? null : !isStayDetailPage ? <BottomNavigation /> : stayBookable ? <PriceNavigation /> : null}
        </div>
      </div>
    </>
  );
}

/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";

import { useEffect, useState } from "react";
import { useWishlist } from "./wishlist-context";
import MediaImage from "@/components/ui/media-image";
import { WishlistDialog } from "./WishlistDialog";
import ShareDialog from "./stay-share-dialog";
import { PropertyBookingDialog } from "./booking-dialog";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselApi,
} from "@/components/ui/carousel";
import { Heart, MapPin, Share, Star } from "lucide-react";
import { BookingPopup } from "@/components/booking-popup";
import { useAuth } from "@/contexts/AuthContext";
import Link from "next/link";
import { formatINR, parseFiniteNumber } from "@/lib/format";
import { dotWindow } from "@/lib/ui/dot-window";

// Navigation is done with real <Link> anchors (one behind each photo, one on
// the text block) instead of a div onClick + router.push: they prefetch when
// scrolled into view, support middle/ctrl-click and keyboard, and the
// carousel arrows / dots no longer accidentally open the listing.
// `priority`: the first card of the catalogue is the page's LCP element on
// phones — its first slide is preloaded (eager, high fetch priority).
// distanceLabel: "12 km away" in nearby / near-me results (from the public
// approximate point, formatted by the results page).
export default function StayCard({ property, includeTaxes, priority = false, distanceLabel }) {
  const { isInWishlist, wishlists } = useWishlist();
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const [isWishlistDialogOpen, setIsWishlistDialogOpen] = useState(false);
  const [isHighlighted, setIsHighlighted] = useState(false);
  const [isBookingDialogOpen, setIsBookingDialogOpen] = useState(false);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [api, setApi] = useState(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const { user } = useAuth();
  const stayHref = `/stay/${property?._id}`;
  // Incomplete listings can arrive without a basePrice; never show ₹NaN.
  const basePrice = parseFiniteNumber(property?.basePrice);
  // ★ 4.67 (12), like Airbnb's cards; only once a stay has reviews (the listing
  // keeps both numbers up to date, no extra request).
  const reviewCount = parseFiniteNumber(property?.reviewCount);
  const avgRating = parseFiniteNumber(property?.averageRating);
  const rating =
    reviewCount && reviewCount > 0 && avgRating && avgRating > 0
      ? { value: avgRating.toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 2 }), count: reviewCount }
      : null;
  // Some hosts saved the state as the city ("Goa, Goa"); their locality is in
  // the district field then ("Caranzalem, Goa").
  const addr = property?.address || {};
  const cityShown =
    addr.city && addr.state && addr.district && String(addr.city).trim().toLowerCase() === String(addr.state).trim().toLowerCase()
      ? String(addr.district).trim()
      : addr.city;
  const calculatePrice = (basePrice) => {
    const serviceFee = Math.round((basePrice * 14) / 100);
    const priceWithServiceFee = basePrice + serviceFee;

    let gstRate = 0;
    if (priceWithServiceFee >= 7500) {
      gstRate = 18;
    } else if (priceWithServiceFee >= 1000) {
      gstRate = 12;
    }

    const gstAmount = Math.round((priceWithServiceFee * gstRate) / 100);
    const totalPrice = priceWithServiceFee + gstAmount;

    // Format number in Indian style
    return totalPrice.toLocaleString("en-IN");
  };
  const openBookingDialog = () => {
    if (user) {
      setIsBookingDialogOpen(true);
    } else {
      setIsPopupOpen(true);

      // toast.error("Login to your account to book the stay")
    }
  };

  const isLiked =
    isInWishlist(property?._id, "stays") ||
    isInWishlist(property?._id, "experiences") ||
    Object.keys(wishlists.folders).some((folderId) =>
      isInWishlist(property?._id, folderId),
    );

  const handleWishlist = (e) => {
    setIsWishlistDialogOpen(true);
  };
  useEffect(() => {
    if (!api) return;

    const onSelect = () => {
      setCurrentImageIndex(api.selectedScrollSnap());
    };

    api.on("select", onSelect);

    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const hash = window.location.hash;
      if (hash === `#property-${property?._id}`) {
        const element = document.getElementById(`property-${property?._id}`);
        if (element) {
          element.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
          setIsHighlighted(true);
          setTimeout(() => {
            setIsHighlighted(false);
          }, 2000);
        }
      }
    }
  }, [property?._id]);
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log(property);
  }

  // Listings can arrive with missing text fields (incomplete or legacy
  // documents); never let one bad card take down the whole grid.
  function convertToUpperCase(item) {
    if (typeof item !== "string" || item.length === 0) return "";
    return item[0].toUpperCase() + item.slice(1);
  }
  const photos = Array.isArray(property?.photos) ? property.photos : [];
  return (
    <div
      id={`property-${property?._id}`}
      className={`w-full font-poppins mt-8 transition-all duration-300 ease-in-out
        ${
          isHighlighted
            ? "scale-[1.02] shadow-lg shadow-brightGreen ring-2 ring-brightGreen-500 ring-opacity-50"
            : ""
        }
      `}
    >
      <div
        className="relative cursor-pointer"
        // Disable booking
      >
        <Carousel className="w-full" setApi={setApi}>
          <CarouselContent>
            {photos.map((image, idx) => (
              <CarouselItem key={idx}>
                {/* Duplicate of the text link below; hidden from AT/tab order. */}
                <Link
                  href={stayHref}
                  tabIndex={-1}
                  aria-hidden="true"
                  draggable={false}
                  className="block"
                >
                  {/* Batch P: only the visible slide and its neighbours carry an
                      image — a card with 14 photos used to request all 14 on
                      load. Empty slides keep embla's snaps and dots stable. */}
                  {Math.abs(idx - currentImageIndex) <= 1 ? (
                    <MediaImage
                      src={image}
                      width={400}
                      height={400}
                      priority={priority && idx === 0}
                      // sizes = the width the PHOTO is drawn at, not the card: the
                      // box is square and object-cover, so a 3:2 photo is drawn
                      // 1.5× the card width. Card widths come from the grid in
                      // stays-properties.jsx (px-4 | sm:px-6, 2 cols, gap-6 |
                      // lg:px-[72px], 4 cols, max-w-[1760px] → 386 px max).
                      // 3× phones get 2× density (100vw = 1.5 × 66.67vw), enough
                      // to look sharp and keeps the first card light for LCP.
                      // The old hint (card width, 310 px max) sent w320 to 1920 px
                      // screens: photos were drawn ~2× upscaled (soft).
                      sizes="(min-resolution: 2.5dppx) and (max-width: 639px) 100vw, (-webkit-min-device-pixel-ratio: 2.5) and (max-width: 639px) 100vw, (max-width: 639px) 150vw, (max-width: 1023px) calc(75vw - 54px), (max-width: 1759px) calc(37.5vw - 81px), 580px"
                      alt={`${property?.title} - Image ${idx + 1}`}
                      className="aspect-square w-full h-auto object-cover object-center rounded-lg"
                      draggable={false}
                    />
                  ) : (
                    <div aria-hidden="true" className="aspect-square w-full rounded-lg bg-gray-100" />
                  )}
                </Link>
              </CarouselItem>
            ))}
          </CarouselContent>
          {/* touch screens swipe (dots show the position), as on Airbnb; the 30 px arrows were too small to tap */}
          <CarouselPrevious className="absolute left-2 top-1/2 -translate-y-1/2 [@media(hover:none)]:hidden" />
          <CarouselNext className="absolute right-2 top-1/2 -translate-y-1/2 [@media(hover:none)]:hidden" />
        </Carousel>

        {/* <div className="absolute top-2 left-2 bg-white rounded-3xl text-absoluteDark text-sm px-3  shadow-lg py-1.5 font-medium">
          {"New"}
        </div> */}

        {/* position dots, not controls: swipe or the arrows move the photos */}
        {photos.length > 1 ? (
          <div aria-hidden="true" className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1">
            {dotWindow(photos.length, currentImageIndex).map((idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full bg-white shadow-[0_0_2px_rgba(0,0,0,0.35)] transition-[width,opacity] duration-200 motion-reduce:transition-none ${
                  currentImageIndex === idx ? "w-4" : "w-1.5 opacity-60"
                }`}
              />
            ))}
          </div>
        ) : null}
      </div>
      <Link
        href={stayHref}
        className="block mt-1 sm:mt-2 cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
      >
        <div className="flex items-center justify-between mb-1">
          <div className="w-full min-w-0">
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <h3 className="min-w-0 font-medium text-graphite">
                <span className="block truncate text-ellipsis whitespace-nowrap">
                  {/* "Villa in Panaji"; a stay without a type read "in Panaji" */}
                  {[convertToUpperCase(property?.propertyType), convertToUpperCase(cityShown)].filter(Boolean).join(" in ") ||
                    property?.title ||
                    "Stay"}
                </span>
              </h3>
              {rating ? (
                <span className="flex shrink-0 items-center gap-1 text-sm text-absoluteDark">
                  <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span className="sr-only">Rated</span>
                  {rating.value}
                  <span className="text-stone">
                    ({rating.count}
                    <span className="sr-only"> {rating.count === 1 ? "review" : "reviews"}</span>)
                  </span>
                </span>
              ) : null}
            </div>
            <p className="text-sm mb-0.5 flex justify-start gap-x-1 items-center text-stone">
              <MapPin className="w-4 h-auto  inline-block mr-1 align-middle hover:text-stone text-stone" />
              <span className="text-stone text-sm truncate">
                {convertToUpperCase(cityShown)},{" "}
                {convertToUpperCase(property?.address?.state)}
                {distanceLabel ? (
                  <span className="text-graphite"> · {distanceLabel}</span>
                ) : null}
              </span>
            </p>
            <p className="text-gray-600">
              <span className="text-absoluteDark text-base font-semibold">
                {basePrice === null ? "Price on request" : formatINR(basePrice)}
                &nbsp;
              </span>
              {/* <Link href={`/stay/${property?._id}`}> */}
              {basePrice === null ? null : "per night"}
              {/* </Link> */}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* <button
              onClick={(e) => {
                e.stopPropagation();
                handleWishlist();
              }}
              className={`${
                isLiked ? "text-red-500" : "text-solidGray"
              } hover:text-absoluteDark`}
            >
              <Heart className="w-4 h-4" />
            </button> */}

            {/* <button
              className="text-solidGray inline-flex h-8 w-8 items-center justify-center rounded-md hover:text-gray-600"
              onClick={(e) => {
                e.stopPropagation();
                setIsShareDialogOpen(true);
              }}
            >
              <Share
                width={6}
                height={6}
                alt="Share Icon"
                className="w-4 h-4 text-stone hover:text-absoluteDark font-normal justify-center"
              />
            </button> */}
          </div>
        </div>
      </Link>

      <ShareDialog
        isOpen={isShareDialogOpen}
        onClose={(e) => {
          setIsShareDialogOpen(false);
        }}
        property={property}
      />

      <WishlistDialog
        isOpen={isWishlistDialogOpen}
        onClose={(e) => setIsWishlistDialogOpen(false)}
        property={property}
      />
      <PropertyBookingDialog
        isOpen={isBookingDialogOpen}
        onClose={() => setIsBookingDialogOpen(false)}
        property={property}
      />
      <BookingPopup
        isOpen={isPopupOpen}
        onClose={() => setIsPopupOpen(false)}
      />
    </div>
  );
}

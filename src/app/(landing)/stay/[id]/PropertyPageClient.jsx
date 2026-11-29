"use client";
import "../../../booking.css";
import { useParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { LIVE, PUBLIC } from "@/lib/query-presets";
import { queryKeys } from "@/lib/query-keys";
import { fetchLatestAvailability, fetchProperty } from "@/lib/api/property";
import { useMemo, useEffect, useState } from "react"; // Added useMemo and useEffect
import Head from "next/head";
// Import your components
import ImageGallery from "./components/image-gallery";
import PropertyListing from "./components/property-listing";
import Location from "./components/location";
import ThingsToKnow from "./components/things-to-know";
import HostProfile from "./components/host-profile"; // Assuming this is the refactored component
import ReviewSection from "./components/review-section";
import StayUnavailable from "./components/stay-unavailable";
import RelatedStays from "@/components/related-stays";
import { Share } from "lucide-react";
import { StayHero } from "@/components/stay/stay-hero";
import { PhotoTour } from "@/components/stay/photo-tour";
import { useShareStay } from "@/components/stay/share-stay";
import { useAuth } from "@/contexts/AuthContext";
// Import the skeleton for HostProfile if you want a more granular loading state,
// but the refactored HostProfile handles its own skeleton.
// import { HostProfileSkeleton } from "./components/host-profile";
const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
// One shared empty list: a fresh `[]` default on every render (dates still
// loading, failed or disabled) re-ran the booking widget's [unavailableDates]
// effect, whose setDate re-rendered again: an endless loop that a click on
// the dates turned into React #185 ("Error loading property").
const NO_DATES = [];

// --- API Fetching Functions ---

// Property data comes from the shared fetcher in lib/api/property.js so the
// stay page and checkout read the same cache entry.

// Function to fetch host data (moved here from HostProfile)
// const fetchHostData = async (hostIdStr) => {
//   if (!hostIdStr) {
//     throw new Error("Host ID is missing");
//   }
//   const getLocalData = await localStorage.getItem("token");
//   const data = JSON.parse(getLocalData);
//   // const response = await fetch(`${API_URL}/hostData/${hostIdStr}`);
//   const response = await fetch(`${API_URL}/hostData/${hostIdStr}`, {
//     method: "GET",
//     headers: {
//       "Content-Type": "application/json",
//       Authorization: `Bearer ${data}`,
//     },
//   });
//   if (!response.ok) {
//     console.error(
//       "Failed to fetch host:",
//       response.status,
//       await response.text()
//     );
//     throw new Error(`Failed to fetch host data (status: ${response.status})`);
//   }
//   const result = await response.json();
//   return result.data;
// };

// --- The Main Page Component --
const fetchReview = async (propertyId, limit, skip) => {
  if (!propertyId) {
    throw new Error("Host ID is missing");
  }

  const response = await fetch(
    `${API_URL}/review/${propertyId}?limit=${limit}&skip=${skip}`,
  );
  if (!response.ok) {
    console.error(
      "Failed to fetch host:",
      response.status,
      await response.text(),
    );
    throw new Error(`Failed to fetch host data (status: ${response.status})`);
  }
  const result = await response.json();

  return result;
};

// `initialProperty` is the server-fetched listing (see page.jsx). It seeds the
// query as placeholder data so the page renders immediately on navigation
// instead of showing a full-screen spinner while the client re-fetches; the
// background refetch still runs, so data freshness is unchanged.
// `initialRelated`: the related-stays rows rendered with the page (validated,
// or null when the server could not get them — see components/related-stays).
export default function PropertyPageClient({ initialProperty, initialRelated = null }) {
  const params = useParams();
  const propertyId = params.id;
  // The first 20 reviews (the section shows 6; "Show all" loads the rest itself).
  const limit = 20;
  const skip = 0;
  // The listing is cached per viewer (queryKeys.property): a listing that
  // is not public reads differently for its host / an admin / a booked
  // guest. The server-rendered copy is the ANONYMOUS view, so it seeds only
  // the anonymous entry; a signed-in viewer sees it as a placeholder while
  // their own copy loads (never stored under their key). The query waits for
  // the session to be known (one render) so key and token always match.
  const { user, authReady } = useAuth();
  const viewer = user?._id ?? "anon";
  const anonymous = viewer === "anon";
  const {
    data: propertyData,
    isLoading: isPropertyLoading, // Renamed for clarity
    error: propertyError, // Renamed for clarity
    isFetching: isPropertyFetching,
    isError: isPropertyError,
    isPlaceholderData: isPropertyPlaceholder,
  } = useQuery({
    queryKey: queryKeys.property(propertyId, viewer),
    queryFn: ({ signal }) => fetchProperty(propertyId, { viewer, signal }),
    enabled: !!propertyId && authReady, // Only run if propertyId exists
    // The server-rendered listing seeds the cache (no skeleton), but it is
    // marked stale so one background revalidation still runs on a cold
    // visit — the ISR page can be up to an hour old. Revisits within
    // staleTime paint from the cache with no request.
    initialData: anonymous ? initialProperty ?? undefined : undefined,
    initialDataUpdatedAt: 0,
    placeholderData: anonymous ? undefined : initialProperty ?? undefined,
    ...PUBLIC,
  });

  // An empty or missing photo entry would be a blank slide in the hero and tour.
  const photos = useMemo(
    () => (propertyData?.photos || []).filter((p) => typeof p === "string" && p.trim()),
    [propertyData?.photos],
  );

  // Who this listing is shown to: the API's access marker, present only for
  // a listing that is not public (with an older API that sends no marker,
  // any non-active status reads as "not available"). null = public listing.
  const listingAccess =
    propertyData?.access ??
    (typeof propertyData?.status === "string" && propertyData.status !== "active" ? "public" : null);
  const isLive = !listingAccess;
  const isPreview = listingAccess === "owner" || listingAccess === "admin";
  // The phone price / Reserve bar (rendered by the layout) only for a stay
  // that can be booked; restored when this page goes away.
  const { setStayBookable } = useAuth();
  useEffect(() => {
    setStayBookable(isLive);
  }, [isLive, setStayBookable]);
  useEffect(() => () => setStayBookable(true), [setStayBookable]);

  // Availability is LIVE: a cached list paints the calendar instantly on a
  // revisit, but it is never treated as fresh — it always revalidates (and
  // again on tab focus). Payment re-checks it over the network regardless.
  // `loading` drives the calendar spinner: true only until the first list
  // arrives (a cached revisit paints the calendar immediately). A listing
  // that is not public has no public calendar to show.
  const { data: unavailableDates = NO_DATES, isPending: loading } = useQuery({
    queryKey: queryKeys.checkDates(propertyId),
    // Signed in: the server leaves this guest's own unpaid checkout hold out
    // (they can come back and pay for those dates); everyone else sees it held.
    queryFn: () => fetchLatestAvailability(propertyId),
    enabled: !!propertyId && isLive,
    ...LIVE,
  });

  // --- Derive Host ID and Normalize ---
  const hostId = propertyData?.host; // Get host ID from property data

  const hostIdStr = useMemo(() => {
    if (!hostId) return null;
    return typeof hostId === "object"
      ? hostId._id
        ? hostId._id.toString()
        : JSON.stringify(hostId) // Less ideal fallback
      : typeof hostId === "string"
        ? hostId
        : String(hostId);
  }, [hostId]); // Recalculate only if hostId changes

  // --- Query 2: Fetch Host Data ---
  // const {
  //   data: hostData,
  //   isLoading: isHostLoading, // Renamed for clarity
  //   error: hostError, // Renamed for clarity
  //   isFetching: isHostFetching,
  //   isError: isHostError,
  // } = useQuery({
  //   queryKey: ["hostProfile", hostIdStr], // Use normalized hostIdStr in key
  //   queryFn: () => fetchHostData(hostIdStr),
  //   // Enable only when we have a valid, non-empty string hostIdStr
  //   enabled:
  //     !!hostIdStr && typeof hostIdStr === "string" && hostIdStr.length > 0,
  //   // Optional: Configure caching/retries differently for host data if needed
  //   // staleTime: 15 * 60 * 1000, // 15 minutes
  // });

  const {
    data: reviewData,
    isLoading: isReviewLoading, // Renamed for clarity
    error: reviewError, // Renamed for clarity
    isFetching: isReviewFetching,
    isError: isReviewError,
    refetch: refetchReview,
  } = useQuery({
    queryKey: queryKeys.reviews(propertyId, limit, skip),
    queryFn: () => fetchReview(propertyId, limit, skip),
    enabled: !!propertyId && (isLive || isPreview), // Only run if propertyId exists
    ...PUBLIC,
    // Paging keeps the previous reviews on screen instead of a skeleton.
    placeholderData: keepPreviousData,
  });
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("rev", unavailableDates);
  }
  // Photo tour (null = closed, else the photo to bring into view) and Share,
  // shared by the phone hero, the desktop grid and the tour's own header.
  const [tourAt, setTourAt] = useState(null);
  const { share, sheet: shareSheet } = useShareStay({
    title: propertyData?.title,
    photo: photos[0],
  });
  // --- Log states for debugging ---
  // useEffect(() => {
  //   // process.env.ENV === 'dev' && if (process.env.NEXT_PUBLIC_ENV === "dev") {
  //   console.log("Property Query:", { propertyId, isPropertyLoading, isPropertyFetching, isPropertyError, propertyError: propertyError?.message });
  // }
  // }, [
  //   propertyId,
  //   isPropertyLoading,
  //   isPropertyFetching,
  //   isPropertyError,
  //   propertyError,
  // ]);

  // useEffect(() => {
  //   // process.env.ENV === 'dev' && if (process.env.NEXT_PUBLIC_ENV === "dev") {
  //   console.log("Host Query:", { hostIdStr, isHostLoading, isHostFetching, isHostError, hostError: hostError?.message });
  // }
  // }, [hostIdStr, isHostLoading, isHostFetching, isHostError, hostError]);

  // --- Handle Main Property Loading/Error State ---
  // Show loading indicator if the main property data is loading
  // A signed-in viewer whose own copy of a not-public listing is still
  // loading: wait for it rather than flash the anonymous "unavailable"
  // panel at the listing's own host.
  if (isPropertyLoading || (!anonymous && isPropertyPlaceholder && propertyData?.access === "public")) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center">
        <div className="h-20 w-20 animate-spin rounded-full border-b-2 border-current"></div>
        <p className="pt-8 text-xl text-gray-600">
          Loading Property Details...
        </p>
      </div>
    );

    // return (
    //   <div className="min-h-screen flex items-center justify-center pt-32">
    //     {/* You might want a more sophisticated page-level skeleton here */}

    //   </div>
    // );
  }

  // Show error message if the main property fetch failed
  if (propertyError) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-32">
        <div className="text-center p-8 bg-red-50 rounded-lg shadow">
          <h2 className="text-2xl font-bold text-red-700 mb-2">
            Error loading property
          </h2>
          <p className="text-red-600">Try refreshing</p>
          <button
            onClick={() => window.location.reload()} // Simple refresh action
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // A listing that is not public: anyone but its host / an admin gets the
  // "not available" page; a guest with a confirmed, paid booking gets what
  // they booked under (the API never sends them the host's current text).
  if (listingAccess === "public" || listingAccess === "bookedGuest") {
    return (
      <StayUnavailable
        property={propertyData}
        variant={listingAccess === "bookedGuest" ? "bookedGuest" : "public"}
      />
    );
  }
  const previewLabel =
    propertyData?.status === "processing"
      ? "Pending review"
      : propertyData?.status === "incomplete"
        ? "Draft"
        : propertyData?.status === "inactive"
          ? "Delisted"
          : "Not public";

  // If property data exists, derive necessary values
  // Note: Put this *after* the loading/error checks for propertyData
  const hostFirstName = propertyData?.host?.name?.split(" ")[0] || "Host";
  const locationInfo = {
    lat: propertyData?.address?.latitude,
    long: propertyData?.address?.longitude,
    address:
      propertyData?.address?.city &&
      propertyData?.address?.state &&
      propertyData?.address?.country
        ? `${propertyData.address.city}, ${propertyData.address.state}, ${propertyData.address.country}`
        : "Location not fully specified",
  };
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("new prop", propertyData?.host);
  }
  const getMetaTags = () => {
    if (!propertyData) return null;

    const siteUrl = process.env.NEXTAUTH_URL;
    const propertyUrl = `${siteUrl}/properties/${propertyId}`;
    const propertyImage = propertyData?.photos?.[0] || "/default-property.jpg";
    const absoluteImageUrl = propertyImage.startsWith("http")
      ? propertyImage
      : `${siteUrl}${propertyImage}`;

    const ogImageUrl = `${siteUrl}/api/og?title=${encodeURIComponent(propertyData.title)}&description=${encodeURIComponent(propertyData.description?.substring(0, 200) || "")}&price=${propertyData.basePrice}&location=${encodeURIComponent(propertyData.address?.city || "Goa")}&image=${encodeURIComponent(absoluteImageUrl)}`;

    return {
      title: `${propertyData.title} | Majestic Escape`,
      description:
        propertyData.description ||
        `Book ${propertyData.title} in ${propertyData.address?.city || "Goa"}. ${propertyData.basePrice ? `₹${propertyData.basePrice} per night` : ""}`,
      ogImageUrl,
      propertyUrl,
    };
  };
  const metaTags = getMetaTags();
  // --- Render the Page Content ---
  return (
    <>
      <Head>
        <title>{metaTags?.title || "Property | Majestic Escape"}</title>
        <meta
          name="description"
          content={
            metaTags?.description ||
            "Discover amazing properties on Majestic Escape"
          }
        />

        {metaTags && (
          <>
            {/* Open Graph Tags */}
            <meta property="og:title" content={metaTags.title} />
            <meta property="og:description" content={metaTags.description} />
            <meta property="og:image" content={metaTags.ogImageUrl} />
            <meta property="og:url" content={metaTags.propertyUrl} />
            <meta property="og:type" content="website" />
            <meta property="og:site_name" content="Majestic Escape" />
            <meta property="og:locale" content="en_IN" />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />

            {/* Twitter Tags */}
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={metaTags.title} />
            <meta name="twitter:description" content={metaTags.description} />
            <meta name="twitter:image" content={metaTags.ogImageUrl} />

            {/* Additional OG Properties */}
            <meta
              property="og:price:amount"
              content={propertyData?.basePrice?.toString() || ""}
            />
            <meta property="og:price:currency" content="INR" />
          </>
        )}
      </Head>
      <main className="min-h-screen md:pt-52 desktop:pt-56 bg-white booking-widget me-fade-in">
        {/* phones: the photos first, edge to edge, under the page's own Back / Share */}
        <StayHero
          images={photos}
          loading={isPropertyLoading}
          onOpenTour={setTourAt}
          onShare={share}
        />
        {/* phones: a white card over the photos' bottom edge (Airbnb's sheet look).
            `relative` paints it over the (positioned) hero by DOM order; no z-index,
            so the booking card inside keeps its own stacking; desktop as before. */}
        <div className="relative -mt-[24px] rounded-t-[24px] bg-white pt-[24px] md:static md:mt-0 md:rounded-none md:pt-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {isPreview ? (
            <p
              role="status"
              data-stay-unbookable
              className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              <span className="font-semibold">Preview · {previewLabel}.</span>{" "}
              This stay isn&apos;t publicly listed or bookable. Guests can&apos;t
              find or book it until it&apos;s live.
            </p>
          ) : null}
          {/* Property Title (+ Share on the title row from 768 px, like Airbnb) */}
          <div className="md:flex md:items-end md:justify-between md:gap-6 lg:mt-4 mb-4 md:mb-6">
            <h1 className="text-center text-[26px] leading-8 md:text-left md:text-2xl font-bricolage font-semibold">
              {propertyData?.title || "Property Title"}
            </h1>
            <button
              type="button"
              onClick={share}
              className="hidden md:inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold underline underline-offset-2 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
            >
              <Share className="h-4 w-4" aria-hidden="true" />
              Share
            </button>
          </div>

          {/* Image Gallery (from 768 px; phones have the hero above) */}
          <div className="hidden md:block">
            <ImageGallery
              images={photos}
              isLoading={isPropertyLoading}
              title={propertyData?.title}
              onOpen={setTourAt}
            />
          </div>
          <PhotoTour
            images={photos}
            open={tourAt !== null}
            onOpenChange={(o) => {
              if (!o) setTourAt(null);
            }}
            startAt={tourAt ?? 0}
            title={propertyData?.title}
            onShare={share}
          />
          {shareSheet}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 mt-0 md:mt-8">
            {" "}
            {/* Added grid layout */}
            {/* Left Column (Listing Details) */}
            <div className="lg:col-span-2 space-y-8">
              {" "}
              {/* Takes 2/3 width on large screens */}
              {/* Property Listing Details */}
              {/* Pass isPropertyLoading if PropertyListing needs it */}
              <PropertyListing
                propertyDetails={propertyData}
                isLoading={isPropertyLoading}
                unavailableDates={unavailableDates}
                loading={loading}
                bookable={!isPreview}
              />
              {/* Review Section */}
              {/* Pass relevant review data and potentially property ID */}
              <ReviewSection
                reviews={reviewData}
                property={propertyData}
                isLoading={isReviewLoading}
                error={isReviewError}
              />
            </div>
          </div>

          {/* Sections below the main grid */}
          <div className="mt-12 space-y-12">
            {" "}
            {/* Add spacing */}
            {/* Location Map */}
            <Location
              locationInfo={locationInfo}
              isLoading={isPropertyLoading} // Map depends on property location data
            />
            {/* Host Profile */}
            {/* Pass data/loading/error states from the *host* query */}
            <HostProfile
              propertyData={propertyData}
              // isLoading={isPropertyLoading}
              // error={propertyError}
            />
            {/* More from this host / similar stays nearby: live stays only
                (never under a preview or a booked-guest view). */}
            {isLive ? (
              <RelatedStays
                key={propertyId}
                propertyId={propertyId}
                initialRelated={initialRelated}
                host={propertyData?.host}
              />
            ) : null}
            {/* Things To Know */}
            {/* Pass isPropertyLoading if ThingsToKnow depends on it */}
            {/* <ThingsToKnow thingsToKnow={propertyData?.thingsToKnow || {}} isLoading={isPropertyLoading} /> */}
          </div>
        </div>
      </main>
    </>
  );
}

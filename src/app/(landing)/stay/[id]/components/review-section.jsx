/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { StarIcon } from "lucide-react";
import Link from "next/link";
import { useInfiniteQuery } from "@tanstack/react-query";
import { formatDate, parseFiniteNumber } from "@/lib/format";
import { BookingSheet } from "@/components/booking/booking-sheet";

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
const PAGE = 20;

// Star count for a rating: `Array(NaN)` / `Array(4.5)` throw RangeError, so
// clamp to a whole number in 0..5 (ratings may be missing or fractional).
const starCount = (rating) => {
  const n = Math.round(Number(rating));
  return Number.isFinite(n) ? Math.min(5, Math.max(0, n)) : 0;
};
// Module-level on purpose: a component defined inside another component is a
// new type on every render, so React unmounted and remounted it each time the
// parent re-rendered.
const ReviewSkeleton = () => (
  <div className="animate-pulse">
    <div className="flex items-center gap-4 mb-4">
      <div className="w-12 h-12 bg-gray-200 rounded-full"></div>
      <div className="flex-1">
        <div className="h-4 bg-gray-200 rounded w-1/4 mb-2"></div>
        <div className="h-3 bg-gray-200 rounded w-1/3"></div>
      </div>
    </div>
    <div className="h-3 bg-gray-200 rounded w-full mb-2"></div>
    <div className="h-3 bg-gray-200 rounded w-full mb-2"></div>
    <div className="h-3 bg-gray-200 rounded w-3/4"></div>
  </div>
);

const CategorySkeleton = () => (
  <div className="animate-pulse bg-gray-100 rounded-md p-4 h-24">
    <div className="w-8 h-8 bg-gray-200 rounded-full mx-auto mb-2"></div>
    <div className="h-4 bg-gray-200 rounded w-8 mx-auto mb-1"></div>
    <div className="h-3 bg-gray-200 rounded w-16 mx-auto"></div>
  </div>
);

const EmptyState = () => (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <div className="w-16 h-16 mb-4 text-gray-300">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
        />
      </svg>
    </div>
    <h3 className="text-xl font-semibold mb-2">No reviews yet</h3>
    <p className="text-gray-500 max-w-md">
      This property hasn't received any reviews yet. Be the first to share
      your experience!
    </p>
  </div>
);

export default function ReviewSection({ reviews, isLoading, error, property }) {
  // "Show all N reviews" sheet (it replaced a Back / Next pager made of divs)
  const [allOpen, setAllOpen] = useState(false);
  // Modify the useEffect to allow for testing the empty state
  // Update the fetchReviews function in the useEffect hook

  // Category ratings
  // const categoryRatings: CategoryRating[] = [
  //   {
  //     name: "Cleanliness",
  //     rating: 5.0,
  //     icon: (
  //       <div className="w-8 h-8 flex items-center justify-center">
  //         <svg
  //           width="24"
  //           height="24"
  //           viewBox="0 0 24 24"
  //           fill="none"
  //           xmlns="http://www.w3.org/2000/svg"
  //         >
  //           <path
  //             d="M12 21C16.9706 21 21 16.9706 21 12C21 7.02944 16.9706 3 12 3C7.02944 3 3 7.02944 3 12C3 16.9706 7.02944 21 12 21Z"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //           <path
  //             d="M12 6V12L16 14"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //         </svg>
  //       </div>
  //     ),
  //   },
  //   {
  //     name: "Accuracy",
  //     rating: 4.7,
  //     icon: (
  //       <div className="w-8 h-8 flex items-center justify-center">
  //         <svg
  //           width="24"
  //           height="24"
  //           viewBox="0 0 24 24"
  //           fill="none"
  //           xmlns="http://www.w3.org/2000/svg"
  //         >
  //           <path
  //             d="M20 6L9 17L4 12"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //         </svg>
  //       </div>
  //     ),
  //   },
  //   {
  //     name: "Check-in",
  //     rating: 5.0,
  //     icon: (
  //       <div className="w-8 h-8 flex items-center justify-center">
  //         <svg
  //           width="24"
  //           height="24"
  //           viewBox="0 0 24 24"
  //           fill="none"
  //           xmlns="http://www.w3.org/2000/svg"
  //         >
  //           <path
  //             d="M21 21L15 15M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10Z"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //         </svg>
  //       </div>
  //     ),
  //   },
  //   {
  //     name: "Communication",
  //     rating: 5.0,
  //     icon: (
  //       <div className="w-8 h-8 flex items-center justify-center">
  //         <svg
  //           width="24"
  //           height="24"
  //           viewBox="0 0 24 24"
  //           fill="none"
  //           xmlns="http://www.w3.org/2000/svg"
  //         >
  //           <path
  //             d="M21 15C21 15.5304 20.7893 16.0391 20.4142 16.4142C20.0391 16.7893 19.5304 17 19 17H7L3 21V5C3 4.46957 3.21071 3.96086 3.58579 3.58579C3.96086 3.21071 4.46957 3 5 3H19C19.5304 3 20.0391 3.21071 20.4142 3.58579C20.7893 3.96086 21 4.46957 21 5V15Z"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //         </svg>
  //       </div>
  //     ),
  //   },
  //   {
  //     name: "Location",
  //     rating: 5.0,
  //     icon: (
  //       <div className="w-8 h-8 flex items-center justify-center">
  //         <svg
  //           width="24"
  //           height="24"
  //           viewBox="0 0 24 24"
  //           fill="none"
  //           xmlns="http://www.w3.org/2000/svg"
  //         >
  //           <path
  //             d="M3 9L12 2L21 9V20C21 20.5304 20.7893 21.0391 20.4142 21.4142C20.0391 21.7893 19.5304 22 19 22H5C4.46957 22 3.96086 21.7893 3.58579 21.4142C3.21071 21.0391 3 20.5304 3 20V9Z"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //           <path
  //             d="M9 22V12H15V22"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //         </svg>
  //       </div>
  //     ),
  //   },
  //   {
  //     name: "Value",
  //     rating: 5.0,
  //     icon: (
  //       <div className="w-8 h-8 flex items-center justify-center">
  //         <svg
  //           width="24"
  //           height="24"
  //           viewBox="0 0 24 24"
  //           fill="none"
  //           xmlns="http://www.w3.org/2000/svg"
  //         >
  //           <path
  //             d="M20 7H4C2.89543 7 2 7.89543 2 9V19C2 20.1046 2.89543 21 4 21H20C21.1046 21 22 20.1046 22 19V9C22 7.89543 21.1046 7 20 7Z"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //           <path
  //             d="M16 21V5C16 4.46957 15.7893 3.96086 15.4142 3.58579C15.0391 3.21071 14.5304 3 14 3H10C9.46957 3 8.96086 3.21071 8.58579 3.58579C8.21071 3.96086 8 4.46957 8 5V21"
  //             stroke="currentColor"
  //             strokeWidth="2"
  //             strokeLinecap="round"
  //             strokeLinejoin="round"
  //           />
  //         </svg>
  //       </div>
  //     ),
  //   },
  // ];

  // Render stars based on rating
  // const renderStars = (rating: number) => {
  //   return (
  //     <div className="flex">
  //       {[...Array(5)].map((_, i) => (
  //         <Star
  //           key={i}
  //           className={`w-4 h-4 ${
  //             i < rating
  //               ? "fill-primary text-primary"
  //               : "fill-muted text-muted-foreground"
  //           }`}
  //         />
  //       ))}
  //     </div>
  //   );
  // };

  // Skeleton loading for reviews

  if (isLoading) {
    return <ReviewSkeleton />;
  }
  // Skeleton loading for category ratings
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("glanter", reviews);
  }
  if (reviews?.data?.length == 0) {
    return <EmptyState />;
  }
  if (error) {
    // You might want to pass the error object to display a more specific message
    return (
      <div className="text-center text-red-500 py-10">
        Error loading review data. Please try again later.
      </div>
    );
  }
  // Truncate text and add "Show more" button
  // const TruncatedText = ({ text }: { text: string }) => {
  //   const [isExpanded, setIsExpanded] = useState(false);
  //   const shouldTruncate = text.length > 100;

  //   return (
  //     <div>
  //       {isExpanded || !shouldTruncate ? text : `${text.substring(0, 100)}...`}
  //       {shouldTruncate && (
  //         <button
  //           onClick={() => setIsExpanded(!isExpanded)}
  //           className="block text-black font-semibold mt-1 hover:underline"
  //         >
  //           {isExpanded ? "Show less" : "Show more"}
  //         </button>
  //       )}
  //     </div>
  //   );
  // };

  // Add an EmptyState component after the TruncatedText component
  // Add this component before the return statement

  // return (
  //   <div className="max-w-7xl mx-auto py-8 px-4 md:px-0">
  //     <div className="mb-8">
  //       {/* Update the header section to handle empty reviews */}
  //       {/* Replace the header section with this: */}
  //       <div className="flex items-center gap-2 mb-6">
  //         <Star className="w-6 h-6 fill-black" />
  //         <h2 className="text-2xl font-bricolage font-semibold">
  //           {isLoading ? (
  //             <div className="h-8 bg-gray-200 rounded w-40 animate-pulse"></div>
  //           ) : reviews && reviews.length > 0 ? (
  //             <>
  //               {averageRating.toFixed(1)} · {reviews.length} reviews
  //             </>
  //           ) : (
  //             "0 reviews"
  //           )}
  //         </h2>
  //       </div>

  //       {/* Category ratings */}
  //       {(isLoading || (reviews && reviews.length > 0)) && (
  //         <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
  //           {isLoading ? (
  //             <>
  //               {[...Array(6)].map((_, i) => (
  //                 <div
  //                   key={i}
  //                   className="animate-pulse bg-gray-100 rounded-md p-4 h-24"
  //                 ></div>
  //               ))}
  //             </>
  //           ) : (
  //             reviews.map((category, index) => (
  //               <div
  //                 key={index}
  //                 className="flex flex-col items-center justify-center bg-gray-50 rounded-md p-4 h-24"
  //               >
  //                 {category.icon}
  //                 <span className="font-medium text-lg mt-2">
  //                   {category.rating.toFixed(1)}
  //                 </span>
  //                 <span className="text-sm text-gray-500">{category.name}</span>
  //               </div>
  //             ))
  //           )}
  //         </div>
  //       )}
  //     </div>

  //     {/* Divider */}
  //     <hr className="my-8 border-gray-200" />

  //     {/* Update the return statement to include the empty state */}
  //     {/* Replace the entire Reviews section with this: */}
  //     {/* Reviews */}
  //     <div>
  //       {isLoading ? (
  //         <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
  //           {[...Array(4)].map((_, i) => (
  //             <div key={i} className="mb-8">
  //               <ReviewSkeleton />
  //             </div>
  //           ))}
  //         </div>
  //       ) : reviews && reviews.length > 0 ? (
  //         <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
  //           {reviews.map((review) => (
  //             <div key={review.id} className="mb-4">
  //               <div className="flex items-start gap-4 mb-3">
  //                 <div className="w-12 h-12 rounded-full overflow-hidden">
  //                   <img
  //                     src={review.author.image || "/placeholder.svg"}
  //                     alt={review.author.name}
  //                     className="w-full h-full object-cover"
  //                   />
  //                 </div>
  //                 <div>
  //                   <h3 className="font-semibold">{review.author.name}</h3>
  //                   <p className="text-sm text-gray-500">
  //                     {review.author.yearsOnPlatform} years on Airbnb
  //                   </p>
  //                 </div>
  //               </div>
  //               <div className="flex items-center gap-2 mb-2">
  //                 {renderStars(review.rating)}
  //                 <span className="text-sm text-gray-500">· {review.date}</span>
  //               </div>
  //               <div className="text-sm">
  //                 <TruncatedText text={review.comment} />
  //               </div>
  //             </div>
  //           ))}
  //         </div>
  //       ) : (
  //         <EmptyState />
  //       )}
  //     </div>
  //   </div>
  // );
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("nice ma", property);
  }
  const list = Array.isArray(reviews?.data) ? reviews.data : [];
  const total = parseFiniteNumber(property?.reviewCount) ?? list.length;
  const avg = parseFiniteNumber(property?.averageRating);
  const shown = list.slice(0, 6);
  return (
    // id: the overview's "★ 4.8 · 12 reviews" link lands here (below the fixed bars)
    <section id="reviews" className="scroll-mt-20 border-t pt-8 md:scroll-mt-48">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 className="flex items-center gap-2 font-bricolage text-xl font-semibold md:text-2xl">
          {avg !== null ? (
            <>
              <StarIcon className="h-5 w-5 fill-current" aria-hidden="true" />
              {avg.toFixed(1)} ·
            </>
          ) : null}{" "}
          {total} {total === 1 ? "review" : "reviews"}
        </h2>
        <Link
          href="/manage-bookings"
          className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-absoluteDark px-4 text-sm font-semibold transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
        >
          Write a review
        </Link>
      </div>
      {/* phones: a swipeable row of cards (Airbnb); from 768 px a two-column list */}
      <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:gap-x-12 md:gap-y-8 md:overflow-visible md:px-0">
        {shown.map((r, i) => (
          <li
            key={r?._id ?? i}
            className="w-[85%] shrink-0 snap-start rounded-xl border border-gray-200 p-4 md:w-auto md:rounded-none md:border-0 md:p-0"
          >
            <ReviewCard review={r} clamp />
          </li>
        ))}
      </ul>
      {/* also when a shown review is long enough to be cut at 4 lines: the sheet shows it whole */}
      {total > shown.length || shown.some((r) => String(r?.content ?? "").length > 200) ? (
        <button
          type="button"
          onClick={() => setAllOpen(true)}
          className="mt-6 w-full rounded-lg border border-absoluteDark px-6 py-3 text-[15px] font-semibold transition-colors hover:bg-gray-50 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen md:w-auto"
        >
          Show all {total} reviews
        </button>
      ) : null}
      <ReviewsSheet
        open={allOpen}
        onOpenChange={setAllOpen}
        propertyId={property?._id}
        first={list}
        total={total}
        avg={avg}
      />
    </section>
  );
}

function ReviewCard({ review, clamp = false }) {
  // real data can carry a missing or non-text name, date or rating: omit, never crash
  const first = review?.user?.firstName;
  const name = (typeof first === "string" && first.trim()) || "Guest";
  const when = formatDate(review?.createdAt, { month: "long", year: "numeric" }, "");
  const stars = starCount(review?.rating);
  return (
    <article>
      <div className="flex items-center gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primaryGreen text-sm font-semibold text-white"
          aria-hidden="true"
        >
          {name[0].toUpperCase()}
        </span>
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-absoluteDark">{name}</h3>
          {when ? <p className="text-sm text-stone">{when}</p> : null}
        </div>
      </div>
      {stars > 0 ? (
        <div className="mt-2 flex" aria-label={`${stars} out of 5 stars`} role="img">
          {Array.from({ length: stars }).map((_, i) => (
            <StarIcon key={i} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ))}
        </div>
      ) : null}
      <p className={`mt-2 whitespace-pre-line text-[15px] leading-6 text-gray-800 ${clamp ? "line-clamp-4" : ""}`}>
        {review?.content}
      </p>
    </article>
  );
}

// Every review, 20 at a time from the same endpoint as the page's first 20.
function ReviewsSheet({ open, onOpenChange, propertyId, first, total, avg }) {
  const q = useInfiniteQuery({
    queryKey: ["reviewsAll", propertyId],
    queryFn: async ({ pageParam }) => {
      const res = await fetch(`${API_URL}/review/${propertyId}?limit=${PAGE}&skip=${pageParam}`);
      if (!res.ok) throw new Error(`Failed to fetch reviews (status: ${res.status})`);
      const json = await res.json();
      return Array.isArray(json?.data) ? json.data : [];
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.length, 0);
      return last.length === PAGE && loaded < total ? loaded : undefined;
    },
    // the page already holds the first 20: start from them (no second request for them)
    initialData: first.length ? { pages: [first.slice(0, PAGE)], pageParams: [0] } : undefined,
    enabled: open && !!propertyId,
    staleTime: 5 * 60 * 1000,
  });
  const all = q.data ? q.data.pages.flat() : first;
  return (
    <BookingSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`${total} ${total === 1 ? "review" : "reviews"}`}
      subtitle={avg !== null ? `Rated ${avg.toFixed(1)} out of 5` : undefined}
      variant="full"
      size="wide"
      largeTitle
      footer={
        q.hasNextPage ? (
          <button
            type="button"
            onClick={() => q.fetchNextPage()}
            disabled={q.isFetchingNextPage}
            className="w-full rounded-lg border border-absoluteDark px-6 py-3 text-[15px] font-semibold transition-colors hover:bg-gray-50 disabled:opacity-60"
          >
            {q.isFetchingNextPage ? "Loading…" : "Show more reviews"}
          </button>
        ) : undefined
      }
    >
      <ul className="divide-y divide-gray-200">
        {all.map((r, i) => (
          <li key={r?._id ?? i} className="py-5">
            <ReviewCard review={r} />
          </li>
        ))}
      </ul>
      {q.isError ? (
        <p className="py-4 text-sm text-red-600">
          Couldn&apos;t load more reviews.{" "}
          <button
            type="button"
            className="font-semibold underline"
            // retry the page that failed, not every page already shown
            onClick={() => (q.isFetchNextPageError ? q.fetchNextPage() : q.refetch())}
          >
            Try again
          </button>
        </p>
      ) : null}
    </BookingSheet>
  );
}

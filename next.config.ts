import type { NextConfig } from "next";

// The admin-managed homepage banner (src/lib/hero.js, server.me
// docs/site-hero.md) is served from this domain: the LCP image reuses the
// page's connection instead of opening one to the CDN first. Only the exact
// shape of a banner rendition is forwarded — never any other object of the
// bucket — to the media host (2026-12: Cloudflare R2, MEDIA_HOST in
// src/lib/spaces-image.js; immutable objects). Same prefix rules as
// heroSource() in src/lib/hero.js (scripts/check-hero.mjs holds the two together).
const MEDIA_HOST = "media.majesticescape.in";
const HERO_PREFIX =
  !process.env.VERCEL && /^_qa\/site\/hero\/[a-z0-9-]{1,40}\/$/.test(process.env.SITE_HERO_PREFIX || "")
    ? (process.env.SITE_HERO_PREFIX as string)
    : "site/hero/";
const HERO_REWRITE = {
  source:
    "/_hero/:slot(desktop|mobile)/:file([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.jpg)/v1/:variant(w[0-9]{2,4}\\.avif|w[0-9]{2,4}\\.webp)",
  destination: `https://${MEDIA_HOST}/${HERO_PREFIX}:slot/:file/v1/:variant`,
};

const nextConfig: NextConfig = {
  images: {
    // /_next/image runs on our own servers and caches every rendition on disk,
    // so it only takes a finite set: the site's own static files, no query
    // string, one quality, these widths (scripts/check-image-loader.mjs).
    // Listing photos and profile pictures never reach it: they are served as
    // pre-generated variants from the media host (src/lib/spaces-image.js,
    // MediaImage). 160–3840 are exactly those variant widths, so a photo
    // srcset names each variant at its true width; 32 and 64 are for the
    // small static icons.
    deviceSizes: [640, 960, 1280, 1600, 1920, 2560, 3840],
    imageSizes: [32, 64, 160, 320],
    qualities: [75],
    // Batch P: optimised static images stay cached for 31 days instead of
    // the 60-second default → fewer re-transformations of the same image.
    minimumCacheTTL: 2678400,
    localPatterns: [{ pathname: "/**", search: "" }],
    // Our bucket only while the variants are switched off
    // (NEXT_PUBLIC_IMAGE_VARIANTS=off, the rollback in src/lib/spaces-image.js);
    // otherwise the optimizer fetches no remote image at all.
    remotePatterns:
      process.env.NEXT_PUBLIC_IMAGE_VARIANTS === "off"
        ? [
            { protocol: "https", hostname: MEDIA_HOST, search: "" },
            // links still stored on the Space (copied to R2 key for key, 2026-12)
            { protocol: "https", hostname: "majestic-escape-host-properties.blr1.digitaloceanspaces.com", search: "" },
            { protocol: "https", hostname: "majestic-escape-host-properties.blr1.cdn.digitaloceanspaces.com", search: "" },
          ]
        : [],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  async rewrites() {
    const backendUrl =
      process.env.BACKEND_URL || "http://localhost:5005/api/v1";
    return [
      HERO_REWRITE,
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl}/:path*`,
      },
    ];
  },

  async redirects() {
    return [
      // The legacy /chat/[propertyId] page (a third, unmaintained copy of the
      // messaging UI that nothing linked to) was removed; old bookmarks land
      // on the real inbox.
      {
        source: "/chat/:propertyId",
        destination: "/messages",
        permanent: false,
      },

      // Legacy host dashboard pages (old copies, stubs and a mock receipt)
      // were removed; old bookmarks land on the page that replaced them.
      {
        source: "/host/dashboard/listings-old",
        destination: "/host/dashboard/listings",
        permanent: false,
      },
      {
        source: "/host/dashboard/listings-alt",
        destination: "/host/dashboard/listings",
        permanent: false,
      },
      {
        source: "/host/dashboard/add-listing-prev",
        destination: "/host/dashboard/add-listing",
        permanent: false,
      },
      {
        source: "/host/dashboard/sync-calendar",
        destination: "/host/dashboard/calendar",
        permanent: false,
      },
      {
        source: "/host/dashboard/reciept",
        destination: "/host/dashboard/bookings",
        permanent: false,
      },

      // The old /property/[id] page (static placeholders, no link-preview
      // metadata) was removed. Share dialogs used to hand out /property/<id>
      // links, so those shared links land on the canonical /stay/<id> page.
      {
        source: "/property/:id",
        destination: "/stay/:id",
        permanent: false,
      },

      // The client-only ID-capture prototype was removed; KYC lives in the
      // host dashboard.
      {
        source: "/verification",
        destination: "/host/dashboard/kyc",
        permanent: false,
      },

      // Pages that showed made-up content (sample reviews, expired coupon
      // codes, an invented host profile, mock host queries / complaints /
      // invoices) and that nothing linked to were removed; their URLs land on
      // the real page for the same job.
      { source: "/reviews", destination: "/manage-bookings", permanent: false },
      { source: "/write-a-review", destination: "/manage-bookings", permanent: false },
      { source: "/offers", destination: "/stays", permanent: false },
      { source: "/host-profile/:id", destination: "/stays", permanent: false },
      { source: "/host/dashboard/queries", destination: "/host/dashboard/support", permanent: false },
      { source: "/host/dashboard/complaints", destination: "/host/dashboard/support", permanent: false },
      { source: "/host/dashboard/invoices", destination: "/host/dashboard/bookings", permanent: false },

      // 1. Redirect www to non-www (HTTPS version)
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "www.majesticescape.in",
          },
        ],
        destination: "https://majesticescape.in/:path*",
        permanent: true, // 301 redirect
      },

      // 2. HTTP to HTTPS redirect (if not handled automatically)
      // This catches both majesticescape.in and www.majesticescape.in on HTTP
      {
        source: "/:path*",
        has: [
          {
            type: "header",
            key: "x-forwarded-proto",
            value: "http",
          },
        ],
        destination: "https://majesticescape.in/:path*",
        permanent: true,
      },
    ];
  },

  /* config options here */
};

export default nextConfig;

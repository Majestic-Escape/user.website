// Guest pages that are "pushed" on phones, like a screen opened from a tab in Airbnb's app: a top bar
// with Back + the page's title, and no tab bar (components/nav/guest-phone-bar.tsx, app/(landing)/layout.jsx).
// `parent` is where Back goes when there is no in-app page to go back to (a deep link, a new tab).
// Tab pages (/, /manage-bookings, /messages, /profile) and /help-center (the signed-out Help tab) are not here.
export type PushedPage = { title: string; parent: string };

const EXACT: Record<string, PushedPage> = {
  "/account/personal-info": { title: "Personal information", parent: "/profile" },
  "/account/privacy": { title: "Privacy", parent: "/profile" },
  "/faq": { title: "FAQ", parent: "/profile" },
  "/safety-tips": { title: "Safety tips", parent: "/profile" },
  "/host-faq": { title: "Host FAQ", parent: "/profile" },
  "/terms-of-service": { title: "Terms of Service", parent: "/profile" },
  "/privacy-policy": { title: "Privacy Policy", parent: "/profile" },
  "/cancellation-policy": { title: "Cancellation Policy", parent: "/profile" },
  "/refund-policy": { title: "Refund Policy", parent: "/profile" },
  "/about": { title: "About", parent: "/profile" },
  "/blogs": { title: "Blogs", parent: "/profile" },
  "/partners": { title: "Partners", parent: "/profile" },
  "/company-details": { title: "Company details", parent: "/profile" },
  "/host-agreement": { title: "Host agreement", parent: "/profile" },
  "/partner-agreement": { title: "Partner agreement", parent: "/profile" },
  "/rules-for-goa": { title: "Rules for Goa", parent: "/help-center" },
  "/booking-summary": { title: "Trip details", parent: "/manage-bookings" },
  "/rating": { title: "Write a review", parent: "/manage-bookings" },
};

const PREFIXES: [string, PushedPage][] = [
  ["/blog/", { title: "Blog", parent: "/blogs" }],
  ["/help-center/local-rules/", { title: "Local rules", parent: "/help-center" }],
];

export function pushedPage(pathname: string | null | undefined): PushedPage | null {
  if (!pathname) return null;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (EXACT[path]) return EXACT[path];
  for (const [prefix, page] of PREFIXES) if (path.startsWith(prefix)) return page;
  return null;
}

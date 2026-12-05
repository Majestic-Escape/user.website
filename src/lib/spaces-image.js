// Listing photos and profile pictures live in DigitalOcean Spaces as a
// sanitised master plus a fixed set of WebP display sizes that the server
// renders at upload time (server.me services/storage.js — the naming below
// mirrors it and is held in step by scripts/check-image-loader.mjs against
// the shared vectors file). The site derives the variant URL from the master
// URL it already holds, so a photo is shown straight from the Spaces CDN:
// no /_next/image, no Vercel image transformation, no request to server.me,
// no database read.
//
//   master   https://<bucket>.<region>.digitaloceanspaces.com/<key>
//   variant  https://<bucket>.<region>.cdn.digitaloceanspaces.com/<key>/v1/w<width>.webp
//
// Variants are never wider than the master (a narrower master is stored at
// its own width under every key), so asking for a width the master cannot
// fill is safe; the loader never returns the master itself.

//
// 2026-12: the bucket moved to Cloudflare R2 and is served from MEDIA_HOST
// (masters and variants on the same host, Cloudflare's cache in front). Links
// still stored on the Spaces hosts keep working: same keys, variants come from
// MEDIA_HOST once DigitalOcean is gone.

export const VARIANT_SET = "v1";
export const VARIANT_WIDTHS = [160, 320, 640, 960, 1280, 1600, 1920, 2560, 3840];
export const MEDIA_HOST = "media.majesticescape.in";
// Dev and staging keep their uploads in their own bucket, served from NEXT_PUBLIC_MEDIA_HOST, while their
// seeded listings still show live photos from MEDIA_HOST. Unset on live: nothing changes there.
const ENV_MEDIA_HOST = (process.env.NEXT_PUBLIC_MEDIA_HOST || "").trim().toLowerCase();
export const MEDIA_HOSTS = ENV_MEDIA_HOST && ENV_MEDIA_HOST !== MEDIA_HOST ? [MEDIA_HOST, ENV_MEDIA_HOST] : [MEDIA_HOST];
/** Where this build's own uploads live (bare bucket keys resolve here). */
export const OWN_MEDIA_HOST = MEDIA_HOSTS[MEDIA_HOSTS.length - 1];
const OUR_SPACE = "majestic-escape-host-properties.blr1";

const HOST_RE = /^([a-z0-9][a-z0-9-]*)\.([a-z0-9]+)(\.cdn)?\.digitaloceanspaces\.com$/i;
// WebP for listing photos; the homepage banner also has AVIF renditions.
const VARIANT_PATH_RE = /^(.+)\/v[0-9]+\/w[0-9]{2,4}\.(?:webp|avif)$/;

// The rollback switch: NEXT_PUBLIC_IMAGE_VARIANTS=off puts every media image
// back on the default next/image path (our servers' /_next/image; next.config.ts
// lets it fetch our bucket only then) at the next build.
export const VARIANTS_ENABLED = process.env.NEXT_PUBLIC_IMAGE_VARIANTS !== "off";

/**
 * Bucket, region and master path (percent-encoded, no leading slash) of a
 * Spaces object URL — origin or CDN host, master or variant — or null for
 * anything else (other hosts, http, blob:/data: URLs, query strings).
 */
export function parseSpacesUrl(src) {
  if (typeof src !== "string" || !src.startsWith("https://")) return null;
  let url;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  const hostname = url.hostname.toLowerCase();
  const media = MEDIA_HOSTS.includes(hostname) && !url.port && !url.username && !url.password ? hostname : null;
  const host = media ? null : url.hostname.match(HOST_RE);
  if ((!media && !host) || url.search || url.hash) return null;
  const path = url.pathname.slice(1);
  if (!path || path.endsWith("/") || path.includes("//")) return null;
  const master = path.replace(VARIANT_PATH_RE, "$1");
  if (media) return { bucket: null, region: null, cdnHost: media, originHost: media, path: master };
  // Our own Space was copied to R2 key for key: its stored links are served from MEDIA_HOST too.
  if (`${host[1]}.${host[2]}`.toLowerCase() === OUR_SPACE) return { bucket: host[1], region: host[2], cdnHost: MEDIA_HOST, originHost: MEDIA_HOST, path: master };
  return {
    bucket: host[1],
    region: host[2],
    cdnHost: `${host[1]}.${host[2]}.cdn.digitaloceanspaces.com`,
    originHost: `${host[1]}.${host[2]}.digitaloceanspaces.com`,
    path: master,
  };
}

export function isSpacesUrl(src) {
  return parseSpacesUrl(src) !== null;
}

/** The variant width a display width maps to: the smallest at least as wide, else the largest. */
export function variantWidthFor(width) {
  const w = Number(width) || 0;
  return VARIANT_WIDTHS.find((v) => v >= w) || VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1];
}

/** CDN URL of the display variant for `width` (WebP, or AVIF where stored), or null when `src` is not a Spaces object. */
export function variantUrl(src, width, ext = "webp") {
  const p = parseSpacesUrl(src);
  if (!p) return null;
  return `https://${p.cdnHost}/${p.path}/${VARIANT_SET}/w${variantWidthFor(width)}.${ext === "avif" ? "avif" : "webp"}`;
}

/** The master URL of a Spaces object (a variant URL → its master on the origin host). */
export function masterUrl(src) {
  const p = parseSpacesUrl(src);
  if (!p) return src;
  return `https://${p.originHost}/${p.path}`;
}

/** A srcset of variants for a raw <img>: 1x and 2x of the rendered width. */
export function variantSrcSet(src, width) {
  const one = variantUrl(src, width);
  if (!one) return undefined;
  const two = variantUrl(src, width * 2);
  return two === one ? `${one} 1x` : `${one} 1x, ${two} 2x`;
}

/** next/image loader: the CDN variant for the requested width (quality is fixed at encode time). */
export function spacesLoader({ src, width }) {
  return variantUrl(src, width) || src;
}

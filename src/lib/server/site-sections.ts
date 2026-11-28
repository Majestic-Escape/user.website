import "server-only";
// Which optional sections (Experiences / Services) the admin has switched on,
// read at page generation and never per visitor: the root layout (header
// tabs), the sections' pages (404 while off) and sitemap.xml.
//
// Cached under the `site-sections` tag: every admin save purges it (POST
// /api/revalidate), so the next request regenerates with the new value. The
// one-day revalidate only bounds staleness when a purge is lost; it is long
// on purpose because the root layout reads this, so it sets the regeneration
// period of every page that is otherwise fully static. Like the catalogue
// and the banner it carries the fresh bypass, so a regeneration after a
// purge is never refilled from a stale edge copy of the API response.
//
// Never throws (after a purge Next renders in the foreground, and a throw
// there would be a 500 for every page). A failed read is retried once with a
// five-minute revalidate: Next gives a render the lowest revalidate of the
// fetches it issues, so a page generated from the fallback is regenerated a
// few minutes after the backend answers instead of keeping it for a day.
// Fallback: the last value this server process read, else BOTH SECTIONS OFF:
// while the switches are unknown a section is hidden, never shown (a section
// the admin switched off must not come back during a backend outage).
// Each read is bounded by its own timer too: when Next refetches a stale
// entry while regenerating a page it drops the fetch's signal.
import { notFound } from "next/navigation";
import { backendBase } from "@/lib/server/catalogue";
import { parseSiteSections, type SiteSections } from "@/lib/site-sections";

export const SITE_SECTIONS_REVALIDATE_SECONDS = 86400;
const ATTEMPTS: [revalidate: number, timeoutMs: number][] = [
  [SITE_SECTIONS_REVALIDATE_SECONDS, 4000],
  [300, 2000],
];
const UNKNOWN: Readonly<SiteSections> = Object.freeze({ experiences: false, services: false });

let lastGood: SiteSections | null = null;

async function read(base: string, revalidate: number, timeoutMs: number): Promise<SiteSections> {
  const headers: Record<string, string> = {};
  if (process.env.CATALOGUE_FRESH_SECRET) headers["x-catalogue-fresh"] = process.env.CATALOGUE_FRESH_SECRET;
  const res = await fetch(`${base}/site/sections?fresh=1`, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
    next: { revalidate, tags: ["site-sections"] },
  });
  if (!res.ok) throw new Error(`/site/sections → ${res.status}`);
  const sections = parseSiteSections(await res.json());
  if (!sections) throw new Error("/site/sections → payload refused");
  return sections;
}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`/site/sections → no answer in ${ms} ms`)), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

export async function fetchSiteSections(): Promise<SiteSections> {
  const base = backendBase();
  if (!base) return lastGood ?? UNKNOWN;
  for (const [revalidate, timeoutMs] of ATTEMPTS) {
    try {
      lastGood = await within(read(base, revalidate, timeoutMs), timeoutMs);
      return lastGood;
    } catch (err) {
      console.error(`[site-sections] read failed (${err instanceof Error ? err.message : String(err)})`);
    }
  }
  console.error(`[site-sections] using ${lastGood ? "the last value read" : "both sections hidden"} until the backend answers`);
  return lastGood ?? UNKNOWN;
}

// In a section's page: it answers 404 while the section is off (or unknown).
export async function requireSection(key: keyof SiteSections): Promise<void> {
  if (!(await fetchSiteSections())[key]) notFound();
}

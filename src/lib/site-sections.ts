// Which optional sections of the site the admin has switched on (admin
// Settings: Experiences / Services; server.me services/siteSections.js).
// Shared by the server read (lib/server/site-sections.ts) and the header tabs.
export type SiteSections = { experiences: boolean; services: boolean };

// Never saved, or unknown: the same defaults as the backend.
export const SITE_SECTIONS_DEFAULTS: Readonly<SiteSections> = Object.freeze({ experiences: true, services: false });

// The API payload is untrusted: exactly the two booleans, or null.
export function parseSiteSections(body: unknown): SiteSections | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { experiences, services } = body as Record<string, unknown>;
  if (typeof experiences !== "boolean" || typeof services !== "boolean") return null;
  return { experiences, services };
}

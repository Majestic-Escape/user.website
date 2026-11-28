"use client";

// Which optional sections are switched on (lib/server/site-sections.ts): read
// once by the root layout when the page is generated and handed to the
// header tabs, so they are right from the first paint.
import { createContext, useContext, type ReactNode } from "react";
import { SITE_SECTIONS_DEFAULTS, type SiteSections } from "@/lib/site-sections";

const SiteSectionsContext = createContext<SiteSections>(SITE_SECTIONS_DEFAULTS);

export function SiteSectionsProvider({ value, children }: { value: SiteSections; children: ReactNode }) {
  return <SiteSectionsContext.Provider value={value}>{children}</SiteSectionsContext.Provider>;
}

export function useSiteSections(): SiteSections {
  return useContext(SiteSectionsContext);
}

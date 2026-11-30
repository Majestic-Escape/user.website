"use client";

// Phones: the top bar of a page opened from a tab (lib/nav/pushed-pages.ts), like a pushed screen in
// Airbnb's app: Back + the page's title in place of the logo header, and no tab bar under the page.
// Same height as the logo header (h-12 + border), so the pages' own top spacing is unchanged.
// Back = the previous page in this visit, else the page's parent (opened from a link or a new tab).
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { canGoBackInApp } from "@/lib/nav/back";
import type { PushedPage } from "@/lib/nav/pushed-pages";

export function GuestPhoneBar({ title, parent }: PushedPage) {
  const router = useRouter();
  return (
    <header className="fixed inset-x-0 top-0 z-[1002] flex h-12 items-center gap-1 border-b bg-white px-2 font-poppins md:hidden">
      <button
        type="button"
        aria-label="Back"
        onClick={() => (canGoBackInApp() ? router.back() : router.push(parent))}
        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-absoluteDark transition-colors active:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
      >
        <ChevronLeft className="h-6 w-6" aria-hidden="true" />
      </button>
      <p className="min-w-0 truncate text-base font-semibold text-absoluteDark">{title}</p>
    </header>
  );
}

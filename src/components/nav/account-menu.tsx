"use client";

// Account dropdown for the desktop headers (guest and host variants share it):
// a 44 px round avatar trigger with a real label, rounded items that are ≥ 40
// px (44 px on touch), the current page marked, proper separators, and the
// same focus / hover language as the rest of the navigation.
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { activeHref } from "@/lib/nav/active";
import { cn } from "@/lib/utils";

export type AccountMenuEntry =
  // strong: the first group in bold, as in Airbnb's menu
  | { type: "link"; label: string; href: string; className?: string; strong?: boolean }
  | { type: "separator" }
  | { type: "action"; label: string; onSelect: () => void; tone?: "danger" };

const itemCls =
  "min-h-[40px] cursor-pointer rounded-xl px-3 text-[15px] text-graphite focus:bg-gray-100 focus:text-absoluteDark [@media(pointer:coarse)]:min-h-[44px]";

// Trigger: Airbnb's pill, a menu icon next to the avatar (the account's
// initial when known), so it reads as "menu" signed in or out.
export default function AccountMenu({ entries, label = "Account menu", initial }: { entries: AccountMenuEntry[]; label?: string; initial?: string }) {
  const pathname = usePathname();
  const current = activeHref(
    pathname,
    entries.flatMap((e) => (e.type === "link" ? [{ href: e.href }] : [])),
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="group inline-flex h-[44px] shrink-0 items-center gap-2.5 rounded-full border border-gray-200 bg-white pl-3.5 pr-1.5 text-absoluteDark outline-none transition-[box-shadow,transform] duration-200 [@media(hover:hover)]:hover:shadow-md active:scale-[0.97] data-[state=open]:shadow-md focus-visible:ring-2 focus-visible:ring-primaryGreen motion-reduce:active:scale-100"
        >
          <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
          <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-absoluteDark text-sm font-semibold text-white">
            {initial ? initial : <User className="h-[18px] w-[18px]" />}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="z-[1100] w-60 rounded-2xl border-0 bg-white p-1.5 font-poppins shadow-[0_12px_40px_rgba(0,0,0,0.16)] ring-1 ring-black/5 motion-reduce:animate-none"
      >
        {entries.map((e, i) => {
          if (e.type === "separator") return <DropdownMenuSeparator key={`s${i}`} className="mx-1 my-1.5 bg-gray-100" />;
          if (e.type === "action")
            return (
              <DropdownMenuItem key={e.label} onSelect={e.onSelect} className={cn(itemCls, e.tone === "danger" && "text-red-700 focus:text-red-700")}>
                {e.label}
              </DropdownMenuItem>
            );
          const on = current === e.href;
          return (
            <DropdownMenuItem key={e.href + e.label} asChild className={cn(itemCls, e.strong && "font-semibold text-absoluteDark", on && "font-medium text-primaryGreen", e.className)}>
              <Link href={e.href} aria-current={on ? "page" : undefined}>
                {e.label}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

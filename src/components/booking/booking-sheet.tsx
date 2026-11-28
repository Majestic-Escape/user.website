"use client";

// The booking flow's sheet (Airbnb-style): on phones a bottom sheet (or a
// full-screen page for the date picker and forms), from 768 px a centred
// dialog. Radix Dialog underneath (focus trap, Escape, outside tap, scroll
// lock, aria); the phone's Back closes it like a page (lib/ui/layers) and the
// floating chat launcher steps aside while it is open.
//
// Motion is transform/opacity only: a spring-like slide up on phones, a short
// rise + fade from 768 px, quicker on the way out; none with reduced motion.
// Centring uses inset + auto margins (no translate), so the enter/exit
// transforms never fight the layout.
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBackToClose, useOverlayFlag } from "@/lib/ui/layers";

export type BookingSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  /** a line under the title; also the dialog's description */
  subtitle?: React.ReactNode;
  /** "sheet": bottom sheet on phones; "full": full screen on phones */
  variant?: "sheet" | "full";
  /** shown at the header's far end (e.g. "Clear dates") */
  headerAction?: React.ReactNode;
  /** pinned under the scrolling body */
  footer?: React.ReactNode;
  /** content above the scrolling body that must stay put (e.g. weekday row) */
  pinned?: React.ReactNode;
  bodyRef?: React.Ref<HTMLDivElement>;
  bodyClassName?: string;
  /** large title block under the close row (Airbnb's "Price details") */
  largeTitle?: boolean;
  onOpenAutoFocus?: (e: Event) => void;
  onCloseAutoFocus?: (e: Event) => void;
  /** where focus goes on close when the opener is gone (e.g. replaced by Reserve) */
  returnFocus?: () => HTMLElement | null;
  /** "wide": room for two months side by side from 768 px */
  size?: "default" | "wide";
  /** false: no history entry (Back leaves the page). For a sheet that hands
   *  over to Razorpay: closing it must never pop the payment window's entry. */
  history?: boolean;
  children: React.ReactNode;
};

export const darkButtonCls =
  "inline-flex h-12 items-center justify-center rounded-xl bg-absoluteDark px-6 text-base font-semibold text-white transition-[background-color,transform,opacity] duration-150 [@media(hover:hover)]:hover:bg-black active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100 motion-reduce:active:scale-100";

export const textButtonCls =
  "inline-flex min-h-[40px] items-center rounded-lg px-2 text-sm font-semibold text-absoluteDark underline underline-offset-2 transition-colors [@media(hover:hover)]:hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen disabled:cursor-not-allowed disabled:text-gray-300 disabled:no-underline disabled:hover:bg-transparent";

export const closeButtonCls =
  "flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full text-absoluteDark transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-gray-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen motion-reduce:active:scale-100";

export function BookingSheet({
  open,
  onOpenChange,
  title,
  subtitle,
  variant = "sheet",
  headerAction,
  footer,
  pinned,
  bodyRef,
  bodyClassName,
  largeTitle = false,
  onOpenAutoFocus,
  onCloseAutoFocus,
  returnFocus,
  history = true,
  size = "default",
  children,
}: BookingSheetProps) {
  const close = React.useCallback(() => onOpenChange(false), [onOpenChange]);
  useBackToClose(open && history, close);
  useOverlayFlag(open);
  // Radix returns focus only to a Dialog.Trigger; these sheets open from
  // plain buttons, so the opener is remembered here (keyboard users land
  // back where they were instead of at the top of the page).
  const opener = React.useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (open) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [open]);
  const restoreFocus = (e: Event) => {
    onCloseAutoFocus?.(e);
    if (e.defaultPrevented) return; // the caller decided (e.g. Razorpay has it)
    e.preventDefault();
    const el = opener.current?.isConnected ? opener.current : (returnFocus?.() ?? null);
    el?.focus({ preventScroll: true });
  };
  const full = variant === "full";
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-[1004] bg-black/40 motion-reduce:!animate-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:duration-300",
            "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-200",
          )}
        />
        <DialogPrimitive.Content
          // no description element → no dangling aria-describedby (Radix warns otherwise)
          {...(subtitle ? {} : { "aria-describedby": undefined })}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={restoreFocus}
          // spring-like settle in, quick ease-in out (iOS sheet feel)
          style={{ animationTimingFunction: open ? "cubic-bezier(0.32, 0.72, 0, 1)" : "cubic-bezier(0.4, 0, 1, 1)" }}
          className={cn(
            "fixed z-[1005] flex flex-col bg-white font-poppins text-absoluteDark outline-none",
            full
              ? "inset-x-0 top-0 h-[var(--visible-vh)] pb-[env(safe-area-inset-bottom)]"
              : "inset-x-0 bottom-0 max-h-[calc(var(--visible-vh)-16px)] rounded-t-[28px] shadow-[0_-8px_28px_rgba(0,0,0,0.18)] pb-[env(safe-area-inset-bottom)]",
            // from 768 px: a centred dialog
            "md:inset-0 md:m-auto md:h-fit md:max-h-[min(88vh,860px)] md:rounded-3xl md:pb-0 md:shadow-[0_8px_28px_rgba(0,0,0,0.28)]",
            size === "wide" ? "md:w-[min(720px,calc(100vw-48px))]" : "md:w-[min(568px,calc(100vw-48px))]",
            "motion-reduce:!animate-none",
            // (arbitrary duration/ease values are ambiguous with tailwindcss-animate and
            // get dropped: named durations here, the spring curve in `style`)
            "data-[state=open]:animate-in data-[state=open]:duration-500 md:data-[state=open]:duration-300",
            "data-[state=closed]:animate-out data-[state=closed]:duration-200",
            full
              ? "data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-8 data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-bottom-8"
              : "data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom",
            "md:data-[state=open]:fade-in-0 md:data-[state=open]:slide-in-from-bottom-4 md:data-[state=open]:zoom-in-[0.98]",
            "md:data-[state=closed]:fade-out-0 md:data-[state=closed]:slide-out-to-bottom-4 md:data-[state=closed]:zoom-out-[0.98]",
          )}
        >
          <div
            className={cn(
              "flex shrink-0 items-center gap-2 px-4 md:px-6",
              full ? "pt-[max(0.5rem,env(safe-area-inset-top))] pb-1 md:pt-4" : "pt-3 md:pt-4",
              !largeTitle && "border-b border-gray-100 pb-3",
            )}
          >
            <DialogPrimitive.Close className={cn(closeButtonCls, "-ml-2")}>
              <X className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
            {largeTitle ? (
              <span className="flex-1" />
            ) : (
              <DialogPrimitive.Title className="min-w-0 flex-1 truncate text-center font-bricolage text-base font-semibold">
                {title}
              </DialogPrimitive.Title>
            )}
            {headerAction ? <div className="-mr-2 flex shrink-0 items-center">{headerAction}</div> : <span className="h-[40px] w-[40px] shrink-0" aria-hidden="true" />}
          </div>
          {largeTitle ? (
            <div className="shrink-0 px-6 pb-2 pt-1">
              <DialogPrimitive.Title className="font-bricolage text-[22px] font-semibold leading-tight">{title}</DialogPrimitive.Title>
              {subtitle ? <DialogPrimitive.Description className="mt-1 text-sm text-stone">{subtitle}</DialogPrimitive.Description> : null}
            </div>
          ) : subtitle ? (
            <DialogPrimitive.Description className="sr-only">{subtitle}</DialogPrimitive.Description>
          ) : null}
          {pinned}
          <div ref={bodyRef} className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-6", bodyClassName)}>
            {children}
          </div>
          {footer ? <div className="shrink-0 border-t border-gray-100 px-6 py-3 md:py-4">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

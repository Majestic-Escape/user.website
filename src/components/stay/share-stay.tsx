"use client";
// Share a stay (Airbnb's Share button). On a touch device with a system share
// sheet (Android Chrome, iOS Safari) that sheet opens: WhatsApp and every other
// app the guest uses are already there. Elsewhere (desktop, or the system sheet
// failed) our own sheet: Copy link, WhatsApp, Email.
import * as React from "react";
import { toast } from "sonner";
import { Copy, Mail, MessageCircle, Share } from "lucide-react";
import MediaImage from "@/components/ui/media-image";
import { BookingSheet } from "@/components/booking/booking-sheet";

// The page as it is (dates and guests ride along, like Airbnb's link), minus any #fragment.
function stayUrl() {
  const u = new URL(window.location.href);
  u.hash = "";
  return u.toString();
}

export function useShareStay({ title, photo }: { title?: string; photo?: string }) {
  const [open, setOpen] = React.useState(false);
  const name = title || "A stay on Majestic Escape";
  const share = React.useCallback(async () => {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    if (coarse && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: name, url: stayUrl() });
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return; // the guest closed the system sheet
      }
    }
    setOpen(true);
  }, [name]);
  const sheet = <ShareStaySheet open={open} onOpenChange={setOpen} title={name} photo={photo} />;
  return { share, sheet };
}

const optionCls =
  "flex min-h-[56px] items-center gap-3 rounded-xl border border-gray-300 px-4 text-left text-[15px] font-semibold transition-colors [@media(hover:hover)]:hover:bg-gray-50 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen";

function ShareStaySheet({
  open,
  onOpenChange,
  title,
  photo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  photo?: string;
}) {
  const [url, setUrl] = React.useState("");
  const [manual, setManual] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setUrl(stayUrl());
      setManual(false);
    }
  }, [open]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
      onOpenChange(false);
    } catch {
      setManual(true); // no clipboard access: show the link to copy by hand
    }
  };
  const more = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <BookingSheet open={open} onOpenChange={onOpenChange} title="Share this place" largeTitle bodyClassName="pb-6">
      <div className="mb-5 flex items-center gap-3">
        {photo ? (
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gray-100">
            <MediaImage src={photo} alt="" fill sizes="64px" className="object-cover" />
          </div>
        ) : null}
        <p className="line-clamp-2 text-[15px] font-medium">{title}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button type="button" className={optionCls} onClick={copy}>
          <Copy className="h-5 w-5" aria-hidden="true" />
          Copy link
        </button>
        <a
          className={optionCls}
          href={`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onOpenChange(false)}
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          WhatsApp
        </a>
        <a
          className={optionCls}
          href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`}
          onClick={() => onOpenChange(false)}
        >
          <Mail className="h-5 w-5" aria-hidden="true" />
          Email
        </a>
        {more ? (
          <button
            type="button"
            className={optionCls}
            onClick={() => navigator.share({ title, url }).then(() => onOpenChange(false), () => {})}
          >
            <Share className="h-5 w-5" aria-hidden="true" />
            More options
          </button>
        ) : null}
      </div>
      {manual ? (
        <label className="mt-4 block text-sm">
          <span className="text-stone">Copy this link:</span>
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            autoFocus
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
          />
        </label>
      ) : null}
    </BookingSheet>
  );
}

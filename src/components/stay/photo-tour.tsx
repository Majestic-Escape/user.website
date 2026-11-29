"use client";
// Airbnb's photo tour: every photo of the stay in one scrolling grid (one wide,
// two side by side, repeat), so a guest scans 20+ photos at a glance instead of
// paging the black viewer one by one. Tapping a photo opens that viewer
// (PhotoLightbox) on it; closing the viewer comes back here, then to the page.
// Our photos carry no room names, so there are no room sections (Airbnb's
// "Living room", "Bedroom"): that needs the host to tag photos.
import * as React from "react";
import { Share } from "lucide-react";
import { cn } from "@/lib/utils";
import MediaImage from "@/components/ui/media-image";
import PhotoLightbox from "@/components/ui/photo-lightbox";
import { BookingSheet } from "@/components/booking/booking-sheet";
import { closeButtonCls } from "@/components/booking/styles";

export function PhotoTour({
  images,
  open,
  onOpenChange,
  startAt = 0,
  title,
  onShare,
}: {
  images: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** photo to bring into view on open (the one tapped on the page) */
  startAt?: number;
  title?: string;
  onShare?: () => void;
}) {
  const [viewerAt, setViewerAt] = React.useState<number | null>(null);
  const body = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) {
      setViewerAt(null);
      return;
    }
    if (!startAt) return;
    const id = requestAnimationFrame(() =>
      body.current?.querySelector(`[data-tour-photo="${startAt}"]`)?.scrollIntoView({ block: "center" }),
    );
    return () => cancelAnimationFrame(id);
  }, [open, startAt]);
  const closeViewer = (index: number | null) => {
    setViewerAt(null);
    // the viewer opens from a plain button, so Radix can't return focus itself
    if (index !== null)
      requestAnimationFrame(() =>
        body.current?.querySelector<HTMLElement>(`[data-tour-photo="${index}"]`)?.focus({ preventScroll: true }),
      );
  };
  return (
    <BookingSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Photo tour"
      variant="full"
      size="page"
      largeTitle
      bodyRef={body}
      bodyClassName="px-2 pb-8 md:px-6"
      headerAction={
        onShare ? (
          <button type="button" onClick={onShare} className={cn(closeButtonCls, "h-[44px] w-[44px]")} aria-label="Share">
            <Share className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : undefined
      }
    >
      <ul className="mx-auto grid max-w-3xl grid-cols-2 gap-2" aria-label={title ? `${title} photos` : "Photos"}>
        {images.map((src, i) => {
          const wide = i % 3 === 0;
          return (
            <li key={`${i}-${src}`} className={wide ? "col-span-2" : undefined}>
              <button
                type="button"
                data-tour-photo={i}
                onClick={() => setViewerAt(i)}
                aria-label={`Photo ${i + 1} of ${images.length}`}
                className={cn(
                  "relative block w-full overflow-hidden rounded-lg bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen focus-visible:ring-offset-2",
                  wide ? "aspect-[3/2]" : "aspect-square",
                )}
              >
                <MediaImage
                  src={src}
                  alt=""
                  fill
                  sizes={wide ? "(max-width: 767px) 100vw, 768px" : "(max-width: 767px) 50vw, 384px"}
                  className="object-cover transition-transform duration-300 motion-reduce:transition-none [@media(hover:hover)]:hover:scale-[1.02]"
                />
              </button>
            </li>
          );
        })}
      </ul>
      {/* inside the sheet's React tree: taps in the viewer don't count as "outside" the tour */}
      <PhotoLightbox
        images={images}
        open={viewerAt !== null}
        onOpenChange={(o) => {
          if (!o) closeViewer(viewerAt);
        }}
        initialIndex={viewerAt ?? 0}
        title={title}
      />
    </BookingSheet>
  );
}

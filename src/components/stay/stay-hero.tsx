"use client";
// The stay page's top on phones, Airbnb-style: the photos edge to edge (swipe
// through them right here, "3 / 12"), round Back and Share buttons floating on
// them, and a plain white bar with the same two buttons once the photos have
// scrolled away. Tapping a photo opens the photo tour on it. Below 768 px only;
// from there the page keeps its header and photo grid.
import * as React from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Share } from "lucide-react";
import { cn } from "@/lib/utils";
import MediaImage from "@/components/ui/media-image";
import { goBack } from "@/lib/nav/back";

const round =
  "flex h-[44px] w-[44px] items-center justify-center rounded-full transition-transform active:scale-95 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen focus-visible:ring-offset-2";

// `hidden`: the set that is out of view (floating ones scrolled away, or the bar before it shows)
// leaves the tab order and the accessibility tree, so Back / Share are never there twice
function Buttons({ floating, hidden, onShare }: { floating: boolean; hidden: boolean; onShare: () => void }) {
  const router = useRouter();
  const cls = cn(round, floating ? "bg-white/95 shadow-[0_2px_8px_rgba(0,0,0,0.18)]" : "[@media(hover:hover)]:hover:bg-gray-100");
  const off = hidden ? { tabIndex: -1, "aria-hidden": true } : {};
  return (
    <>
      <button type="button" className={cls} aria-label="Back" onClick={() => goBack(router)} {...off}>
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <button type="button" className={cls} aria-label="Share" onClick={onShare} {...off}>
        <Share className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
    </>
  );
}

export function StayHero({
  images,
  loading,
  onOpenTour,
  onShare,
}: {
  images: string[];
  loading: boolean;
  onOpenTour: (index: number) => void;
  onShare: () => void;
}) {
  const [emblaRef, embla] = useEmblaCarousel({ loop: false });
  const [index, setIndex] = React.useState(0);
  React.useEffect(() => {
    if (!embla) return;
    const onSelect = () => {
      const i = embla.selectedScrollSnap();
      setIndex(i);
      // keyboard: focus follows the photo (Enter then opens the tour on the one shown)
      const slides = embla.slideNodes();
      if (slides.some((s) => s === document.activeElement)) (slides[i] as HTMLElement | undefined)?.focus({ preventScroll: true });
    };
    onSelect();
    embla.on("select", onSelect);
    embla.on("reInit", onSelect);
    return () => {
      embla.off("select", onSelect);
      embla.off("reInit", onSelect);
    };
  }, [embla]);
  // browsers without :has() (Firefox before 121, old Android WebViews) hide the
  // layout's phone header through this class instead (globals.css)
  React.useEffect(() => {
    if (typeof CSS !== "undefined" && CSS.supports?.("selector(:has(*))")) return;
    const root = document.documentElement;
    root.classList.add("stay-hero-on");
    return () => root.classList.remove("stay-hero-on");
  }, []);
  // the white bar shows once the photos are (almost) out of view
  const hero = React.useRef<HTMLDivElement>(null);
  const [past, setPast] = React.useState(false);
  React.useEffect(() => {
    const el = hero.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setPast(!e.isIntersecting), { rootMargin: "-64px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const n = images.length;
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") embla?.scrollNext();
    else if (e.key === "ArrowLeft") embla?.scrollPrev();
  };
  return (
    <div className="md:hidden" data-stay-hero>
      {/* 4:3, at most 60% of the screen (phones held sideways) */}
      {/* nearly square, as Airbnb's (427 x 406 at 427 px); 4:3 showed ~25% less photo above the sheet than the
          old inline photo did. At most 60% of the screen (phones held sideways). */}
      <div ref={hero} className="relative aspect-[20/19] max-h-[60svh] w-full bg-gray-100">
        {loading ? (
          <div className="absolute inset-0 animate-pulse bg-gray-200 motion-reduce:animate-none" aria-hidden="true" />
        ) : n ? (
          <div
            ref={emblaRef}
            className="h-full overflow-hidden"
            role="region"
            aria-roledescription="carousel"
            aria-label="Photos"
            onKeyDown={onKeyDown}
          >
            <div className="flex h-full touch-pan-y touch-pinch-zoom">
              {images.map((src, i) => (
                <button
                  key={`${i}-${src}`}
                  type="button"
                  className="relative h-full min-w-0 flex-[0_0_100%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primaryGreen"
                  aria-label={`Photo ${i + 1} of ${n}. Open the photo tour`}
                  tabIndex={i === index ? 0 : -1}
                  // Embla swallows the click that ends a swipe, so this is a real tap
                  onClick={() => onOpenTour(i)}
                >
                  {/* the photo on screen and its neighbours only */}
                  {Math.abs(i - index) <= 1 ? (
                    // 1px from 768 px: this strip is hidden there, so desktops fetch only the smallest variant;
                    // neighbours load at once so a swipe never shows a grey slide
                    <MediaImage src={src} alt="" fill priority={i === 0} loading={i === 0 ? undefined : "eager"} sizes="(min-width: 768px) 1px, 100vw" className="object-cover" />
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <MediaImage src="/placeholder.svg" alt="" fill sizes="100vw" className="object-cover" />
        )}
        {n > 1 ? (
          <span
            className="pointer-events-none absolute bottom-10 right-4 rounded-md bg-black/60 px-2.5 py-1 text-xs font-medium tabular-nums text-white"
            aria-hidden="true"
          >
            {index + 1} / {n}
          </span>
        ) : null}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between px-4 pt-[max(12px,env(safe-area-inset-top))] [&>*]:pointer-events-auto">
          <Buttons floating hidden={past} onShare={onShare} />
        </div>
      </div>
      <div
        className={cn(
          "fixed inset-x-0 top-0 z-50 flex items-center justify-between bg-white px-2 pb-1 pt-[max(4px,env(safe-area-inset-top))] shadow-[0_1px_0_rgba(0,0,0,0.08)] transition-[opacity,visibility] duration-200 motion-reduce:transition-none",
          past ? "visible opacity-100" : "invisible opacity-0",
        )}
      >
        <Buttons floating={false} hidden={!past} onShare={onShare} />
      </div>
    </div>
  );
}

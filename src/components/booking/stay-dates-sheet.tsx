"use client";

// Phone date picker for a stay (Airbnb-style full-screen sheet): months
// stacked vertically under a weekday row that stays put, "Clear dates" at the
// top, the price for the picked nights and Save at the bottom. Picks are a
// draft until Save; closing (X, Back, Escape) keeps the dates the guest had.
import * as React from "react";
import { differenceInCalendarMonths, startOfMonth, startOfToday } from "date-fns";
import { Loader2 } from "lucide-react";
import StayCalendar from "@/components/search/stay-calendar";
import { BookingSheet } from "@/components/booking/booking-sheet";
import { saveButtonCls, textButtonCls } from "@/components/booking/styles";
import { formatINR } from "@/lib/format";
import { acceptablePick, CHECKOUT_ONLY_NOTE, formatStayDay, formatStayRange, hasBookedNight, isCheckoutOnly, isFullRange, nightsOf, nightsText, stayDayDisabled, type StayRange } from "@/lib/booking/stay-dates";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
// From 768 px, read at first render (this sheet renders nothing until opened,
// so there is no server markup to disagree with): no phone layout flashing
// for a frame in the desktop dialog.
function useWide() {
  const query = "(min-width: 768px)";
  const [wide, setWide] = React.useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  React.useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}
// The stay page renders on the server too, where useLayoutEffect warns.
const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
// Opening cost scales with the months on screen (each day cell is DOM the
// dialog must style before it shows): 3 to start, 3 more per "Load more".
const FIRST_MONTHS = 3;
const MORE_MONTHS = 3;
const MAX_MONTHS = 24;

export default function StayDatesSheet({
  open,
  onOpenChange,
  value,
  booked,
  loading,
  pricePerNight,
  onSave,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: StayRange;
  booked: ReadonlySet<string>;
  loading: boolean;
  /** null: no price on the listing ("Price on request") */
  pricePerNight: number | null;
  onSave: (range: { from: Date; to: Date }) => void;
  /** focus target on close when the opener was replaced */
  returnFocus?: () => HTMLElement | null;
}) {
  const [draft, setDraft] = React.useState<StayRange>(value);
  // why the last tap did nothing (a check-out-only day tapped as a check-in)
  const [note, setNote] = React.useState<string | null>(null);
  const [months, setMonths] = React.useState(FIRST_MONTHS);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  // From 768 px it is a dialog: two months side by side with arrows (Airbnb
  // desktop); phones get the stacked months under a fixed weekday row.
  const wide = useWide();
  // The months mount one frame after the sheet: opening a dialog makes the
  // browser restyle the whole page a few times (focus, scroll lock), and the
  // ~100 nodes per month made each of those passes slower. The sheet is
  // still sliding in when they appear, so nothing visibly waits.
  const [monthsReady, setMonthsReady] = React.useState(false);
  React.useEffect(() => {
    if (!open) {
      setMonthsReady(false);
      return;
    }
    let inner = 0;
    const show = () => setMonthsReady(true);
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(show);
    });
    // a tab or engine that pauses frames (hidden page, some headless runs) still gets its months
    const fallback = window.setTimeout(show, 120);
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
      window.clearTimeout(fallback);
    };
  }, [open]);

  // Every open starts from the guest's current dates (before paint: no flash
  // of the previous draft), with their month scrolled into view.
  useIsoLayoutEffect(() => {
    if (!open) return;
    setDraft({ from: value.from, to: value.to });
    setNote(null);
    const at = value.from ? differenceInCalendarMonths(startOfMonth(value.from), startOfMonth(startOfToday())) : 0;
    setMonths(Math.min(MAX_MONTHS, Math.max(FIRST_MONTHS, at + 2)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // …and once the months are in, the guest's month is scrolled into view.
  useIsoLayoutEffect(() => {
    if (!open || !monthsReady || !value.from) return;
    const at = differenceInCalendarMonths(startOfMonth(value.from), startOfMonth(startOfToday()));
    if (at <= 0 || window.matchMedia("(min-width: 768px)").matches) return;
    let frame = 0;
    let tries = 0;
    const scroll = () => {
      const body = bodyRef.current;
      const month = body?.querySelectorAll('[role="grid"]')[at]?.parentElement;
      if (body && month) body.scrollTop += month.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
      else if (++tries < 6) frame = requestAnimationFrame(scroll); // the portal mounts a frame later
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, monthsReady]);

  const disabled = React.useMemo(() => stayDayDisabled(draft, booked), [draft, booked]);
  const checkoutOnly = React.useMemo(() => (d: Date) => isCheckoutOnly(d, booked), [booked]);
  const nights = nightsOf(draft);
  const full = isFullRange(draft);
  // picked while the booked nights were still loading, then found taken
  const clash = hasBookedNight(draft, booked);
  const title = full ? nightsText(nights) : draft.from ? "Select check-out date" : "Select dates";
  const subtitle = clash
    ? "Some of those nights are booked. Pick other dates."
    : full
    ? formatStayRange(draft.from, draft.to)
    : note
      ? note
      : draft.from
        ? `${formatStayDay(draft.from)} – add check-out`
        : "Add your travel dates for exact pricing";

  return (
    <BookingSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="full"
      returnFocus={returnFocus}
      size={wide ? "wide" : "default"}
      largeTitle
      title={title}
      subtitle={<span aria-live="polite">{subtitle}</span>}
      headerAction={
        <button
          type="button"
          className={textButtonCls}
          disabled={!draft.from}
          onClick={() => {
            setNote(null);
            setDraft({ from: undefined, to: undefined });
          }}
        >
          Clear dates
        </button>
      }
      pinned={
        wide ? null : <div aria-hidden="true" className="grid shrink-0 grid-cols-7 border-b border-gray-200 px-6 pb-2 pt-3 text-center text-xs font-medium text-stone">
          {WEEKDAYS.map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>
      }
      bodyRef={bodyRef}
      bodyClassName="relative pt-4 pb-6"
      footer={
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            {pricePerNight === null ? (
              <p className="font-semibold">Price on request</p>
            ) : full ? (
              <>
                <p className="text-base font-semibold tabular-nums">{formatINR(pricePerNight * nights)}</p>
                <p className="text-xs text-stone">For {nightsText(nights)}</p>
              </>
            ) : (
              <>
                <p className="text-base font-semibold tabular-nums">{formatINR(pricePerNight)}</p>
                <p className="text-xs text-stone">per night</p>
              </>
            )}
          </div>
          <button
            type="button"
            className={saveButtonCls}
            disabled={!full || loading || clash}
            onClick={() => {
              if (!isFullRange(draft) || clash) return;
              onSave({ from: draft.from, to: draft.to });
            }}
          >
            Save
          </button>
        </div>
      }
    >
      <div aria-busy={loading || !monthsReady || undefined} className={loading ? "pointer-events-none" : undefined}>
        {monthsReady ? (
        <StayCalendar
          range={draft}
          onChange={(r) => {
            if (acceptablePick(r, booked)) {
              setNote(null);
              setDraft(r);
            } else if (r.from && isCheckoutOnly(r.from, booked)) setNote(CHECKOUT_ONLY_NOTE);
          }}
          disabled={disabled}
          checkoutOnly={checkoutOnly}
          layout={wide ? "pages" : "list"}
          months={wide ? 2 : months}
          toMonth={null}
        />
        ) : (
          <div className={wide ? "h-[360px]" : "h-[1100px]"} aria-hidden="true" />
        )}
      </div>
      {monthsReady && !wide && months < MAX_MONTHS ? (
        <button
          type="button"
          onClick={() => setMonths((m) => Math.min(MAX_MONTHS, m + MORE_MONTHS))}
          className="mt-6 flex h-12 w-full items-center justify-center rounded-xl bg-gray-100 text-sm font-semibold text-absoluteDark transition-colors [@media(hover:hover)]:hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
        >
          Load more dates
        </button>
      ) : null}
      {loading ? (
        <div role="status" className="absolute inset-0 z-10 flex items-start justify-center bg-white/80 pt-24">
          <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm text-graphite shadow-md">
            <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            Loading dates…
          </span>
        </div>
      ) : null}
    </BookingSheet>
  );
}

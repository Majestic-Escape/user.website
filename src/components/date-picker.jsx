'use client'

import * as React from "react"
import { X } from "lucide-react"
import StayCalendar from "@/components/search/stay-calendar"
import { closeButtonCls, saveButtonCls } from "@/components/booking/styles"
import { cn } from "@/lib/utils"

// "When's your trip?" for the contact-host form. Same calendar as search and the
// stay page (round days, range band, past days off); Save hands back { from, to }.
/**
 * @param {object} props
 * @param {(dates: any) => void} props.onSelect called with { from, to }
 * @param {() => void} [props.onClose]
 * @param {{ from?: Date, to?: Date } | undefined} [props.initialDates]
 * @param {number} [props.numberOfMonths]
 * @param {React.ElementType} [props.titleAs] what renders the heading (a dialog passes its Title)
 */
export function DatePicker({ onSelect, onClose, initialDates = undefined, numberOfMonths = 1, titleAs: Title = "h2" }) {
  const [range, setRange] = React.useState({ from: initialDates?.from, to: initialDates?.to })

  const hasFullRange = Boolean(range.from && range.to)
  const hasOnlyStart = Boolean(range.from && !range.to)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <Title className="text-xl font-semibold text-absoluteDark">When&apos;s your trip?</Title>
        {onClose && (
          <button type="button" onClick={onClose} className={cn(closeButtonCls, "-mr-2")} aria-label="Close date picker">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <StayCalendar range={range} onChange={setRange} months={numberOfMonths} />

      <div className="flex w-full items-center justify-between gap-3 border-t border-gray-200 pt-4">
        <p className="min-w-0 flex-1 truncate text-sm text-stone" aria-live="polite">
          {hasOnlyStart ? "Now pick check-out date" : hasFullRange ? "Looks good, tap Save" : "Pick check-in & check-out"}
        </p>
        <button
          type="button"
          onClick={() => {
            if (hasFullRange) onSelect({ from: range.from, to: range.to })
          }}
          disabled={!hasFullRange}
          className={cn(saveButtonCls, "shrink-0")}
        >
          Save
        </button>
      </div>
    </div>
  )
}

// One "Dates / Guests" row of a booking summary: label, value, optional action.
import type { ReactNode } from "react";

export function SummaryRow({ label, value, action }: { label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-absoluteDark">{label}</p>
        <div className="mt-0.5 text-sm text-graphite">{value}</div>
      </div>
      {action}
    </div>
  );
}

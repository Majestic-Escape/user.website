// Which photo dots a listing card shows (Airbnb-style position dots): at most
// `max`, a window that keeps the current photo in the middle where it can.
export function dotWindow(count: number, current: number, max = 5): number[] {
  const n = Math.max(0, Math.min(count, max));
  const start = Math.min(Math.max(current - Math.floor(max / 2), 0), count - n);
  return Array.from({ length: n }, (_, i) => start + i);
}

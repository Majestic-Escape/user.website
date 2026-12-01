// Online / last seen for the chat headers (WhatsApp's line under the name).
// The chat server answers a watch with the other person's state and then
// pushes changes (majestic-chat CLAUDE.md, "Presence"). Pure helpers: no
// window/document access, so check-ux can run them in Node.

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * "Last seen today at 4:32 pm" / "... yesterday at ..." / "... 27 Nov at ..."
 * / "Last seen 27 Nov 2025" (an older year drops the time, like WhatsApp).
 * `locale` defaults to the browser's, like every other time on the site.
 * A time a little ahead of this device's clock still reads "today".
 */
export function formatLastSeen(at, now = new Date(), locale = undefined) {
  if (at === null || at === undefined || at === "") return null;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  // "at 11:45 pm" is joined by no-break spaces: a narrow phone wraps the line before it, never inside the time
  const atTime = `at\u00a0${d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, "\u00a0")}`;
  const days = Math.round((startOfDay(now) - startOfDay(d)) / DAY_MS);
  if (days <= 0) return `Last seen today ${atTime}`;
  if (days === 1) return `Last seen yesterday ${atTime}`;
  if (d.getFullYear() === now.getFullYear()) {
    return `Last seen ${d.toLocaleDateString(locale, { day: "numeric", month: "short" })} ${atTime}`;
  }
  return `Last seen ${d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`;
}

/**
 * The next state for the watched person, from a watch answer (`ack`) or a
 * live report. State: null (unknown) | { userId, visible:false } |
 * { userId, visible:true, online, at }.
 * - An answer replaces everything; a failed or missing one means unknown.
 * - A report counts only for the same person, only once a visible answer
 *   came, and only if it is not older than what is shown (reports from two
 *   server instances can arrive out of order).
 */
export function applyPresence(cur, msg, { ack = false } = {}) {
  if (ack) {
    if (!msg || msg.success !== true) return null;
    // pending: only because they have not written here yet (asked again on their first message)
    if (msg.visible !== true) return { userId: msg.userId ?? null, visible: false, ...(msg.pending === true ? { pending: true } : {}) };
    return { userId: msg.userId ?? null, visible: true, online: msg.online === true, at: msg.at ?? null };
  }
  if (!msg || !cur || cur.visible !== true || msg.visible !== true || msg.userId !== cur.userId) return cur;
  const next = Date.parse(msg.at);
  if (Number.isNaN(next)) return cur;
  if (cur.at && next < Date.parse(cur.at)) return cur;
  return { userId: cur.userId, visible: true, online: msg.online === true, at: msg.at };
}

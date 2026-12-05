// A tab opened before a deploy can ask for page files (chunks) of its own build that the new release no
// longer serves. The route error boundary reloads the page once instead of showing "Something went wrong".
// Checked by scripts/check-stale-chunk.mjs.

const STALE_CHUNK = /Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

/** True for a failed load of a page file (webpack ChunkLoadError or a failed dynamic import). */
export function isStaleChunkError(error) {
  if (!error || typeof error !== "object") return false;
  return error.name === "ChunkLoadError" || STALE_CHUNK.test(String(error.message || ""));
}

const KEY = "me:stale-chunk-reload";
const WINDOW_MS = 30_000;

/**
 * True at most once per 30 s per tab, so a page file that is missing for real cannot reload the page in a loop.
 * Without readable storage there is no guard, so it never reloads.
 */
export function shouldReloadForStaleChunk(getStorage = () => window.sessionStorage, now = Date.now()) {
  try {
    const storage = getStorage();
    const last = Number(storage.getItem(KEY)) || 0;
    if (now - last < WINDOW_MS) return false;
    storage.setItem(KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

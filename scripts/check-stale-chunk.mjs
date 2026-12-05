// Stale-page-file guard (run: node scripts/check-stale-chunk.mjs).
//
// A tab opened before a deploy can ask for page files (chunks) its build had and the new release no longer
// serves. The route error boundary then reloads the page once (fresh build) instead of showing "Something went
// wrong". This checks which errors count as a stale chunk and that the reload happens at most once per 30 s,
// so a file that is really missing cannot loop the page.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { isStaleChunkError, shouldReloadForStaleChunk } = await import(
  pathToFileURL(path.join(root, "src/lib/stale-chunk.js")).href
);
const problems = [];
const expect = (ok, what) => ok || problems.push(what);
const err = (message, name = "Error") => Object.assign(new Error(message), { name });

// Which errors are stale chunks
expect(isStaleChunkError(err("Loading chunk 6984 failed.\n(error: https://majesticescape.in/_next/static/chunks/6984-f7d1.js)", "ChunkLoadError")), "webpack ChunkLoadError");
expect(isStaleChunkError(err("Loading chunk 6984 failed.")), "webpack message without the name");
expect(isStaleChunkError(err("Loading CSS chunk 512 failed.\n(/_next/static/css/a.css)")), "CSS chunk");
expect(isStaleChunkError(err("Failed to fetch dynamically imported module: https://x/_next/static/chunks/a.js", "TypeError")), "Chrome dynamic import");
expect(isStaleChunkError(err("Importing a module script failed.", "TypeError")), "Safari dynamic import");
expect(isStaleChunkError(err("error loading dynamically imported module", "TypeError")), "Firefox dynamic import");
expect(!isStaleChunkError(err("Cannot read properties of undefined (reading 'id')", "TypeError")), "an ordinary TypeError is not a stale chunk");
expect(!isStaleChunkError(err("Network error")), "a plain network error is not a stale chunk");
expect(!isStaleChunkError(undefined) && !isStaleChunkError(null) && !isStaleChunkError("ChunkLoadError"), "missing or non-error values");

// At most one reload per 30 s
const store = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const s = store();
expect(shouldReloadForStaleChunk(() => s, 1_000_000) === true, "first stale chunk reloads");
expect(shouldReloadForStaleChunk(() => s, 1_010_000) === false, "a second one within 30 s does not reload again");
expect(shouldReloadForStaleChunk(() => s, 1_031_000) === true, "after 30 s it may reload again");
expect(shouldReloadForStaleChunk(() => { throw new Error("SecurityError"); }, 1) === false, "no storage: never reload (cannot guard a loop)");
const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => {} };
expect(shouldReloadForStaleChunk(() => broken, 1) === false, "storage that throws: never reload");

if (problems.length) {
  console.error("check-stale-chunk: FAILED\n - " + problems.join("\n - "));
  process.exit(1);
}
console.log("check-stale-chunk: all checks passed");

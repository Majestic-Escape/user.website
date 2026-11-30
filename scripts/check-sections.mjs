// Checks the website sections switches (admin Settings: Experiences /
// Services) without a test runner:
//   - src/lib/site-sections.ts reads the untrusted API payload: exactly two
//     booleans or nothing
//   - src/lib/server/site-sections.ts never throws: a failed, refused or
//     invalid read uses the last value read, else the defaults (Experiences
//     on, Services off); the fetch is bounded, tagged and carries the fresh
//     bypass; requireSection() is a 404 while the section is off
//   - the wiring keeps its contract: the header tabs, the sections' routes,
//     sitemap.xml and the revalidate allow-list
// The TypeScript source is transpiled in memory (no build step).
//
// Usage: node scripts/check-sections.mjs   (npm run check:sections)
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const projectRequire = createRequire(join(root, "package.json"));
const ts = projectRequire("typescript");
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");

function loadTs(file, stubs = {}) {
  const out = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  const req = (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : projectRequire(id));
  new Function("module", "exports", "require", out)(mod, mod.exports, req);
  return mod.exports;
}

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL ${name}\n     ${e.message.split("\n").join("\n     ")}`);
  }
}

const LIB = "src/lib/site-sections.ts";
const SERVER = "src/lib/server/site-sections.ts";
const DEFAULTS = { experiences: true, services: false };

await check("parser: exactly the two booleans, extra fields dropped", () => {
  const L = loadTs(LIB);
  assert.deepEqual(L.SITE_SECTIONS_DEFAULTS, DEFAULTS);
  assert.ok(Object.isFrozen(L.SITE_SECTIONS_DEFAULTS), "defaults can't be mutated by a consumer");
  assert.deepEqual(L.parseSiteSections({ experiences: false, services: true }), { experiences: false, services: true });
  assert.deepEqual(L.parseSiteSections({ experiences: true, services: true, version: 4, success: true }), { experiences: true, services: true });
});

await check("parser: anything else is refused (null)", () => {
  const L = loadTs(LIB);
  const bad = [null, undefined, "x", 1, true, [], [true, false], {}, { experiences: true }, { services: false }, { experiences: "true", services: false }, { experiences: 1, services: 0 }, { experiences: null, services: false }, { experiences: true, services: "false" }];
  for (const b of bad) assert.equal(L.parseSiteSections(b), null, JSON.stringify(b));
});

function serverModule({ base = "https://api.test/api/v1" } = {}) {
  const lib = loadTs(LIB);
  const state = { base, calls: [], answers: [] };
  const notFound = () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_NOT_FOUND" });
  };
  const mod = loadTs(SERVER, {
    "server-only": {},
    "next/navigation": { notFound },
    "@/lib/server/catalogue": { backendBase: () => state.base },
    "@/lib/site-sections": lib,
  });
  globalThis.fetch = async (url, init) => {
    state.calls.push({ url, init });
    const next = state.answers.shift();
    if (!next) throw new Error("unexpected fetch");
    if (next instanceof Error) throw next;
    return { ok: next.status >= 200 && next.status < 300, status: next.status, json: async () => next.body };
  };
  return { mod, state };
}
async function quietly(fn) {
  const orig = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = orig;
  }
}

await check("server read: bounded, tagged, fresh bypass; a good answer is used and remembered", async () => {
  process.env.CATALOGUE_FRESH_SECRET = "fresh-test";
  const { mod, state } = serverModule();
  state.answers.push({ status: 200, body: { experiences: false, services: true } });
  assert.deepEqual(await mod.fetchSiteSections(), { experiences: false, services: true });
  const [{ url, init }] = state.calls;
  assert.equal(url, "https://api.test/api/v1/site/sections?fresh=1");
  assert.deepEqual(init.next, { revalidate: 86400, tags: ["site-sections"] });
  assert.ok(init.signal instanceof AbortSignal, "the fetch is bounded");
  assert.equal(init.headers["x-catalogue-fresh"], "fresh-test");
  assert.equal(mod.SITE_SECTIONS_REVALIDATE_SECONDS, 86400);
  assert.equal(state.calls.length, 1, "one fetch when it works");
  // failures after a good read (first attempt + its retry): the last value read, never a throw
  const bad = [new Error("ECONNREFUSED"), { status: 503, body: {} }, { status: 400, body: { code: "FRESH_NOT_ALLOWED" } }, { status: 200, body: { experiences: "no" } }, { status: 200, body: null }];
  for (const [i, b] of bad.entries()) {
    state.calls.length = 0;
    state.answers.push(b, b);
    assert.deepEqual(await quietly(() => mod.fetchSiteSections()), { experiences: false, services: true }, `failure ${i}`);
    assert.equal(state.calls.length, 2, `failure ${i}: retried once`);
    assert.deepEqual(state.calls[1].init.next, { revalidate: 300, tags: ["site-sections"] }, "the retry caps this render's revalidate at five minutes");
    assert.ok(state.calls[1].init.signal instanceof AbortSignal);
  }
  // the retry's answer is used when it works
  state.answers.push(new Error("cold start"), { status: 200, body: { experiences: true, services: true } });
  assert.deepEqual(await quietly(() => mod.fetchSiteSections()), { experiences: true, services: true });
  state.answers.push(new Error("down"), new Error("down"));
  assert.deepEqual(await quietly(() => mod.fetchSiteSections()), { experiences: true, services: true }, "the retry's answer became the last value read");
  delete process.env.CATALOGUE_FRESH_SECRET;
});

await check("server read: nothing read yet + failure (or no backend) = both sections hidden (fail closed)", async () => {
  const HIDDEN = { experiences: false, services: false };
  const { mod, state } = serverModule();
  state.answers.push(new Error("timeout"), new Error("timeout"));
  assert.deepEqual(await quietly(() => mod.fetchSiteSections()), HIDDEN);
  state.answers.push({ status: 200, body: { experiences: true } }, { status: 200, body: { experiences: true } });
  assert.deepEqual(await quietly(() => mod.fetchSiteSections()), HIDDEN);
  const offline = serverModule({ base: null });
  assert.deepEqual(await quietly(() => offline.mod.fetchSiteSections()), HIDDEN);
  assert.equal(offline.state.calls.length, 0, "no fetch without a backend base");
  const noSecret = serverModule();
  noSecret.state.answers.push({ status: 200, body: { experiences: true, services: true } });
  await noSecret.mod.fetchSiteSections();
  assert.equal(noSecret.state.calls[0].init.headers["x-catalogue-fresh"], undefined, "no secret header when unset");
});

await check("server read: bounded by its own timer even when the fetch ignores its signal", async () => {
  // Next drops the signal when it refetches a stale entry while regenerating a page
  const { mod } = serverModule();
  globalThis.fetch = () => new Promise(() => {}); // never settles, ignores the signal
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, ms >= 1000 ? 5 : ms, ...rest); // 4 s / 2 s bounds -> 5 ms
  try {
    const t0 = Date.now();
    assert.deepEqual(await quietly(() => mod.fetchSiteSections()), { experiences: false, services: false });
    assert.ok(Date.now() - t0 < 1000, "returned on the bound, not on the fetch");
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
});

await check("requireSection: 404 while off, nothing while on", async () => {
  const { mod, state } = serverModule();
  state.answers.push({ status: 200, body: { experiences: true, services: false } });
  await assert.rejects(() => mod.requireSection("services"), /NEXT_NOT_FOUND/);
  state.answers.push({ status: 200, body: { experiences: true, services: false } });
  await mod.requireSection("experiences");
  state.answers.push({ status: 200, body: { experiences: false, services: true } });
  await assert.rejects(() => mod.requireSection("experiences"), /NEXT_NOT_FOUND/);
  state.answers.push({ status: 200, body: { experiences: false, services: true } });
  await mod.requireSection("services");
});

await check("each section's pages are guarded by their own switch, in the page itself", () => {
  // A layout's notFound() is not enough: Next renders a layout and its page in
  // parallel, so the page's content was still prerendered into the payload,
  // and the route was stored as a 200.
  for (const [route, key, file, content] of [
    ["services", "services", "page.jsx", null],
    ["experiences", "experiences", "page.jsx", "experiences-page.jsx"],
    ["experience", "experiences", "page.tsx", "experience-page.tsx"],
  ]) {
    const dir = `src/app/(landing)/${route}`;
    const src = read(`${dir}/${file}`);
    assert.ok(!/^["']use client["']/m.test(src), `${dir}/${file} is a server component`);
    assert.match(src, /^import \{ requireSection \} from "@\/lib\/server\/site-sections";/m);
    assert.match(src, new RegExp(`export default async function \\w+\\(\\) \\{\\n(?:\\s*//[^\\n]*\\n)*\\s*await requireSection\\("${key}"\\);`), `${dir}/${file}: the switch is checked first`);
    for (const l of ["layout.jsx", "layout.tsx", "layout.js"]) assert.ok(!existsSync(join(root, dir, l)), `${dir}/${l}: no layout guard (it leaks)`);
    if (content) {
      assert.match(read(`${dir}/${content}`), /^["']use client["'];?$/m, `${content} keeps the client page`);
      assert.match(src, new RegExp(`from "\\./${content.replace(/\.(jsx|tsx)$/, "")}";`), `${file} renders ${content}`);
    }
  }
});

await check("no per-visit work: the sections stay in (landing), the middleware is the /stay rule only", () => {
  // Measured alternatives for a 404 status, both rejected: middleware needs a
  // backend read on every section visit; a route group without loading.tsx
  // gives a 404 whose HTML is an empty error shell (UI only after the JS
  // loads) and a timer regeneration of that 404 keeps noindex. Inside
  // (landing) a switched-off page is the not-found UI with noindex, status
  // 200 (it streams), the same as an unknown stay id.
  assert.ok(!existsSync(join(root, "src/app/(sections)")), "no (sections) group");
  const mw = read("src/middleware.ts");
  assert.ok(!/site\/sections|fetch\(/.test(mw), "middleware makes no backend request");
  assert.match(mw, /matcher: \["\/stay\/:id"\],/);
});

await check("header tabs: Stays always, Experiences and Services follow their switches", () => {
  const src = read("src/components/nav/category-nav.tsx");
  assert.match(src, /\{ label: "Stays", href: "\/stays", icon: "[^"]+" \}/, "Stays has no switch");
  assert.match(src, /label: "Experiences", href: "\/experiences", [^}]*section: "experiences"/);
  assert.match(src, /label: "Services", href: "\/services", [^}]*section: "services"/);
  assert.match(src, /useSiteSections\(\)/);
  assert.match(src, /CATEGORIES\.filter\(\(c\) => !c\.section \|\| sections\[c\.section\]\)/);
  assert.ok(!/grid-cols-3/.test(src.replace(/\[[^\]]*"grid-cols-3"[^\]]*\]/, "")), "column count follows the visible tabs");
  const layout = read("src/app/layout.tsx");
  assert.match(layout, /export default async function RootLayout/);
  assert.match(layout, /await fetchSiteSections\(\)/);
  assert.match(layout, /<SiteSectionsProvider value=\{sections\}>/);
});

await check("sitemap.xml leaves switched-off sections out; revalidate accepts the tag", () => {
  const sitemap = read("src/app/sitemap.js");
  assert.match(sitemap, /export default async function sitemap/);
  assert.match(sitemap, /await fetchSiteSections\(\)/);
  assert.match(sitemap, /!sections\.experiences && `\$\{BASE_URL\}\/experiences`/);
  assert.match(sitemap, /!sections\.services && `\$\{BASE_URL\}\/services`/);
  assert.match(sitemap, /\]\.filter\(\(entry\) => !off\.has\(entry\.url\)\);/);
  const route = read("src/app/api/revalidate/route.ts");
  const literal = route.match(/^const TAG = \/(.+)\/;$/m);
  assert.ok(literal, "TAG allow-list found");
  const TAG = new RegExp(literal[1]);
  for (const ok of ["site-sections", "site-hero", "listings", "listing:0123456789abcdef01234567"]) assert.ok(TAG.test(ok), ok);
  for (const no of ["site-sections2", "site", "xsite-sections", "site-sections\n"]) assert.ok(!TAG.test(no), JSON.stringify(no));
});

await check("no optional section on: no category strip at all, and the phone pages below it move up", () => {
  const nav = read("src/components/nav/category-nav.tsx");
  assert.match(nav, /if \(items\.length < 2\) return null;/, "Stays alone draws no strip");
  const layout = read("src/app/layout.tsx");
  assert.match(layout, /const noCategories = !sections\.experiences && !sections\.services;/);
  assert.match(layout, /data-cats=\{noCategories \? "none" : undefined\}/);
  const css = read("src/app/globals.css");
  assert.match(css, /@media \(max-width: 767px\) \{\n\s*html\[data-cats="none"\] \.below-phone-cats \{\n\s*margin-top: calc\(-3rem - 38px\);/, "phone-only rule, from the strip's own sizes");
  for (const [file, el] of [["src/components/hero-section.jsx", "div"], ["src/app/(stays)/stays/page.jsx", "main"], ["src/components/filter-properties.jsx", "header"]]) {
    assert.match(read(file), new RegExp(`<${el} className="below-phone-cats `), `${file}: the element right below the phone header`);
  }
});

await check("sign-in / sign-up pages send an already signed-in visitor on (decided at load, session confirmed first)", () => {
  const hook = read("src/hooks/use-signed-in-redirect.tsx");
  assert.match(hook, /if \(authReady && signedInAtLoad === null\) setSignedInAtLoad\(!!user && !!readStoredToken\(\)\);/, "decided once, at load");
  assert.match(hook, /runVerificationOnce\("check-token"/, "shares AuthContext's check");
  // replaceTo (lib/nav/back): the redirect is not a Back step (7f724e8)
  assert.match(hook, /if \(isRecentlyVerified\(token\)\) replaceTo\(router, destination\(\)\);\r?\n\s*else setSignedInAtLoad\(false\);/, "confirmed -> on, otherwise the form");
  assert.match(hook, /await Promise\.race\(\[[\s\S]*?new Promise\(\(resolve\) => setTimeout\(resolve, VERIFY_WAIT_MS\)\),\n\s*\]\);/, "the wait is capped");
  assert.match(hook, /const VERIFY_WAIT_MS = 8000;/);
  const lo = read("src/app/(landing)/login-options/page.jsx");
  assert.match(lo, /<SignedInRedirectGate fallback="\/">[\s\S]*<\/SignedInRedirectGate>/, "login-options (phone tab bar Login) is gated too");
  for (const [file, dest] of [
    ["src/app/login/components/login-form.jsx", 'takeReturnPath(safeReturnPath(returnUrl) ?? "/")'],
    ["src/components/register-form.jsx", 'takeReturnPath("/stays")'],
    ["src/app/host/register/components/register-form.jsx", '"/host/dashboard"'],
  ]) {
    const src = read(file);
    assert.ok(src.includes(`const alreadySignedIn = useSignedInRedirect(() => ${dest});`), `${file} -> ${dest}`);
    assert.match(src, /if \(alreadySignedIn\) return <SignedInRedirecting \/>;\n\s*return \(/, `${file}: placeholder instead of the form`);
  }
});

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\ncheck-sections: all checks passed");

// Google Analytics gate (run: npm run check:analytics): page views reach the
// real property only from production — SITE_ANALYTICS=on on our own servers,
// or VERCEL_ENV=production while the move off Vercel settles — never from
// staging, dev or a local run. The component is transpiled in memory and
// rendered under each environment.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const projectRequire = createRequire(join(root, "package.json"));
const ts = projectRequire("typescript");
const file = join(root, "src/components/analytics/google-analytics.jsx");
const out = ts.transpileModule(readFileSync(file, "utf8"), {
  fileName: file,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const mod = { exports: {} };
const stubs = { "next/script": { default: () => null } };
new Function("module", "exports", "require", out)(mod, mod.exports, (id) => stubs[id] ?? projectRequire(id));
const GoogleAnalytics = mod.exports.default;

const cases = [
  ["local run (no env)", {}, false],
  ["staging / Vercel preview", { VERCEL_ENV: "preview", NEXT_PUBLIC_ENV: "dev" }, false],
  ["copied prod label alone", { NEXT_PUBLIC_ENV: "prod" }, false],
  ["opt-in is exactly 'on'", { SITE_ANALYTICS: "true" }, false],
  ["our production server", { SITE_ANALYTICS: "on", NEXT_PUBLIC_ENV: "prod" }, true],
  ["VERCEL_ENV=production (kept during the switch)", { VERCEL_ENV: "production" }, true],
];
let failures = 0;
for (const [label, env, expected] of cases) {
  for (const k of ["VERCEL_ENV", "SITE_ANALYTICS", "NEXT_PUBLIC_ENV"]) delete process.env[k];
  Object.assign(process.env, env);
  const on = GoogleAnalytics() !== null;
  if (on !== expected) failures++;
  console.log(`${on === expected ? "ok  " : "FAIL"} ${label}: GA ${on ? "on" : "off"}${on === expected ? "" : `, expected ${expected ? "on" : "off"}`}`);
}
if (failures) process.exit(1);
console.log("check-analytics: OK");

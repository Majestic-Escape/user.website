// Backport of the React fix facebook/react#35494 ("Correctly handle replaying
// when hydrating", merged 2026-01-13) into the React that Next.js 15.5 bundles
// (19.2.0-canary-0bdb9206-20250818, unchanged up to next@15.5.29).
//
// The bug: while hydrating, when a host element (e.g. the root layout's <div>)
// suspends on a child that resolves in a microtask (a streamed RSC row), React
// replays it without moving the hydration cursor back, so the element claims
// its own first child and every level below is off by one. React then throws
// the page's HTML away and renders it again in the browser (error #418), on
// ~8% of full page loads here. The fix restores the cursor before the replay.
//
// Runs on every install and build (package.json "postinstall", "build").
// Idempotent; once Next bundles a React with the fix (next@16.4+), it finds it
// there and does nothing. If the code it expects is missing it fails the
// install / build, so a build never ships without the fix unnoticed.
//   node scripts/patch-react-hydration-replay.mjs           apply (or confirm)
//   node scripts/patch-react-hydration-replay.mjs --check   verify only
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const FIX = "popHydrationStateOnInterruptedWork";
const checkOnly = process.argv.includes("--check");
const require = createRequire(import.meta.url);
const dir = join(dirname(require.resolve("next/package.json")), "dist/compiled/react-dom/cjs");

// Same logic as upstream ReactFiberHydrationContext#popHydrationStateOnInterruptedWork.
const fn = (i) =>
  [
    `function ${FIX}(fiber) {`,
    `  if (fiber !== hydrationParentFiber) return;`,
    `  if (!isHydrating) {`,
    `    popToNextHostParent(fiber);`,
    `    isHydrating = !0;`,
    `    return;`,
    `  }`,
    `  popToNextHostParent(fiber);`,
    `  5 === fiber.tag && null != fiber.stateNode && (nextHydratableInstance = fiber.stateNode);`,
    `}`,
  ].map((l) => i + l).join("\n") + "\n";

const targets = [
  { file: "react-dom-client.production.js", indent: "", fiber: "next", caseIndent: "    " },
  { file: "react-dom-client.development.js", indent: "    ", fiber: "unitOfWork", caseIndent: "        " },
];

let failed = false;
let applied = false;
for (const { file, indent, fiber, caseIndent } of targets) {
  const path = join(dir, file);
  const src = readFileSync(path, "utf8");
  if (src.includes(FIX)) {
    console.log(`react hydration replay fix: present in ${file}`);
    continue;
  }
  const defAnchor = `${indent}function popToNextHostParent(fiber) {`;
  const replayAnchor = `${caseIndent}case 5:\n${caseIndent}  resetHooksOnUnwind(${fiber});\n${caseIndent}default:`;
  if (checkOnly || src.split(defAnchor).length !== 2 || src.split(replayAnchor).length !== 2) {
    console.error(`react hydration replay fix: MISSING in ${file}${checkOnly ? "" : " (expected code not found: check the Next.js version, see facebook/react#35494)"}`);
    failed = true;
    continue;
  }
  const out = src
    .replace(defAnchor, fn(indent) + defAnchor)
    .replace(replayAnchor, `${caseIndent}case 5:\n${caseIndent}  resetHooksOnUnwind(${fiber});\n${caseIndent}  ${FIX}(${fiber});\n${caseIndent}default:`);
  writeFileSync(path, out);
  applied = true;
  console.log(`react hydration replay fix: applied to ${file}`);
}
if (applied) {
  // webpack's persistent cache treats node_modules as unchanged while the
  // package version is (Vercel restores it between builds): drop the compiled
  // cache, or the next build reuses the unpatched React.
  rmSync(join(process.cwd(), ".next", "cache", "webpack"), { recursive: true, force: true });
  console.log("react hydration replay fix: cleared .next/cache/webpack");
}
if (failed) process.exit(1);

// Live-only tags (run: npm run check:deploy-env): the Facebook pixel and the experiences lead form's post to
// the agency's webhook must run only on the live site, never on dev or staging (NEXT_PUBLIC_DEPLOY_ENV
// development / staging). Unset means live, so live needs no new variable.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const problems = [];

for (const [value, expected] of [[undefined, true], ["production", true], ["staging", false], ["development", false]]) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_DEPLOY_ENV;
  else process.env.NEXT_PUBLIC_DEPLOY_ENV = value;
  const { IS_PRODUCTION_SITE } = await import(pathToFileURL(join(root, "src/lib/deploy-env.js")).href + `?env=${value}`);
  if (IS_PRODUCTION_SITE !== expected) problems.push(`NEXT_PUBLIC_DEPLOY_ENV=${value}: IS_PRODUCTION_SITE ${IS_PRODUCTION_SITE}, expected ${expected}`);
}
delete process.env.NEXT_PUBLIC_DEPLOY_ENV;

const code = (f) => readFileSync(join(root, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const guarded = (f, what, mustFollowGuard) => {
  const text = code(f);
  if (!/from\s*["']@\/lib\/deploy-env["']/.test(text)) return problems.push(`${f}: does not import IS_PRODUCTION_SITE`);
  const guard = text.search(/IS_PRODUCTION_SITE/g);
  const at = text.indexOf(mustFollowGuard);
  if (at < 0) return problems.push(`${f}: ${what} not found (update this check)`);
  if (guard < 0 || guard > at) problems.push(`${f}: ${what} is not behind IS_PRODUCTION_SITE`);
};
guarded("src/app/(landing)/experiences/experiences-page.jsx", "the Facebook pixel", "fbq('init'");
guarded("src/components/experience-block.tsx", "the lead webhook post", "live-am.coderelix.com");
const block = code("src/components/experience-block.tsx");
const submit = block.slice(block.indexOf("const handleSubmit"));
if (!/if\s*\(\s*!IS_PRODUCTION_SITE\s*\)/.test(submit.slice(0, submit.indexOf("live-am.coderelix.com")))) problems.push("experience-block.tsx: handleSubmit must return before the pixel and the webhook when !IS_PRODUCTION_SITE");

for (const p of problems) console.log(`FAIL ${p}`);
if (problems.length) process.exit(1);
console.log("check-deploy-env: OK");

// Checks the booking date rules without a test runner
// (src/lib/booking/stay-dates.ts):
//   - "YYYY-MM-DD" parses as that LOCAL day (never a day early west of UTC)
//   - a booked night can't be a check-in or inside a stay, but can be the
//     check-out day (the server counts nights, check-out excluded)
//   - while picking a check-out, nothing after the first booked night
//   - range text the way the booking surfaces show it
// Sources are transpiled in memory.
//
// Usage: node scripts/check-booking.mjs   (npm run check:booking)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const projectRequire = createRequire(join(root, "package.json"));
const ts = projectRequire("typescript");
const cache = new Map();

function resolveSpec(fromFile, spec) {
  const base = spec.startsWith("@/") ? join(root, "src", spec.slice(2)) : resolve(dirname(fromFile), spec);
  for (const ext of ["", ".ts", ".tsx", ".js"]) {
    try {
      readFileSync(base + ext);
      return base + ext;
    } catch {
      // next
    }
  }
  throw new Error(`cannot resolve ${spec} from ${fromFile}`);
}

function load(file) {
  const abs = resolve(file);
  if (cache.has(abs)) return cache.get(abs).exports;
  const src = readFileSync(abs, "utf8");
  const out = ts.transpileModule(src, { fileName: abs, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, allowJs: true } }).outputText;
  const module = { exports: {} };
  cache.set(abs, module);
  const req = (spec) => (spec.startsWith(".") || spec.startsWith("@/") ? load(resolveSpec(abs, spec)) : projectRequire(spec));
  new Function("module", "exports", "require", out)(module, module.exports, req);
  return module.exports;
}

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${name}\n     ${err.message}`);
  }
}

const D = load(join(root, "src/lib/booking/stay-dates.ts"));
const { nextRange } = load(join(root, "src/lib/search/search-state.ts"));
const day = (s) => D.parseDayKey(s);
const today = day("2026-12-01");

check("parseDayKey: local calendar day, rejects junk and impossible dates", () => {
  const d = day("2026-12-05");
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 11);
  assert.equal(d.getDate(), 5);
  assert.equal(d.getHours(), 0);
  assert.equal(D.dayKey(d), "2026-12-05");
  for (const bad of ["2026-02-31", "2026-13-01", "5-12-2026", "", null, 42, "2026-12-05T00:00:00Z"]) assert.equal(D.parseDayKey(bad), null, String(bad));
});

check("dayKey matches date-fns yyyy-MM-dd for every day of 2025-2027 (incl. DST zones)", () => {
  const { format } = projectRequire("date-fns");
  for (let i = 0; i < 1100; i++) {
    const d = new Date(2025, 0, 1 + i);
    assert.equal(D.dayKey(d), format(d, "yyyy-MM-dd"));
  }
});

check("bookedSet keeps only YYYY-MM-DD strings", () => {
  const s = D.bookedSet(["2026-12-03", "garbage", null, 7, "2026-12-04"]);
  assert.deepEqual([...s].sort(), ["2026-12-03", "2026-12-04"]);
  assert.equal(D.bookedSet(undefined).size, 0);
});

check("nights / full range", () => {
  assert.equal(D.nightsOf({ from: day("2026-12-01"), to: day("2026-12-04") }), 3);
  assert.equal(D.nightsOf({ from: day("2026-12-01") }), 0);
  assert.equal(D.nightsOf(undefined), 0);
  assert.equal(D.isFullRange({ from: day("2026-12-01"), to: day("2026-12-01") }), false);
  assert.equal(D.isFullRange({ from: day("2026-12-01"), to: day("2026-12-02") }), true);
});

const booked = D.bookedSet(["2026-12-05", "2026-12-06", "2026-12-10"]);

check("check-in: past days and fully booked days are off; check-out-only days stay on", () => {
  const off = D.stayDayDisabled({}, booked, "from", today);
  assert.equal(off(day("2026-11-30")), true, "past");
  assert.equal(off(day("2026-12-01")), false, "today can be a check-in");
  assert.equal(off(day("2026-12-05")), false, "booked night after a free one: check-out only, drawn available");
  assert.equal(off(day("2026-12-06")), true, "booked night after a booked one");
  assert.equal(off(day("2026-12-10")), false, "check-out only");
  assert.equal(off(day("2026-12-07")), false);
  // ...but a check-in tap on a check-out-only day is refused
  assert.equal(D.acceptablePick({ from: day("2026-12-05"), to: undefined }, booked, today), false);
});

check("isCheckoutOnly: a booked night right after a free, non-past night", () => {
  assert.equal(D.isCheckoutOnly(day("2026-12-05"), booked, today), true);
  assert.equal(D.isCheckoutOnly(day("2026-12-06"), booked, today), false, "night before is booked");
  assert.equal(D.isCheckoutOnly(day("2026-12-10"), booked, today), true);
  assert.equal(D.isCheckoutOnly(day("2026-12-07"), booked, today), false, "not booked");
  // booked today: the night before is past, so nobody can check out here from a new stay
  assert.equal(D.isCheckoutOnly(day("2026-12-01"), D.bookedSet(["2026-12-01"]), today), false);
  assert.equal(D.stayDayDisabled({}, D.bookedSet(["2026-12-01"]), "from", today)(day("2026-12-01")), true);
  assert.equal(typeof D.CHECKOUT_ONLY_NOTE, "string");
});

check("check-out: up to and including the first booked night, nothing later", () => {
  const off = D.stayDayDisabled({ from: day("2026-12-02") }, booked, "from", today);
  assert.equal(off(day("2026-12-03")), false);
  assert.equal(off(day("2026-12-05")), false, "first booked night can be the check-out day");
  assert.equal(off(day("2026-12-06")), true, "would include the booked night of the 5th");
  assert.equal(off(day("2026-12-20")), true);
  // tapping on/before check-in starts a new check-in: needs a free night
  assert.equal(off(day("2026-12-02")), false);
  assert.equal(off(day("2026-11-30")), true, "past stays off");
});

check("check-out after the last booked night: no limit", () => {
  const off = D.stayDayDisabled({ from: day("2026-12-11") }, booked, "from", today);
  assert.equal(off(day("2027-06-01")), false);
});

check("full range + focus 'to' edits the check-out with the same limit", () => {
  const r = { from: day("2026-12-02"), to: day("2026-12-03") };
  assert.equal(D.stayDayDisabled(r, booked, "to", today)(day("2026-12-06")), true);
  assert.equal(D.stayDayDisabled(r, booked, "to", today)(day("2026-12-05")), false);
  // focus 'from' with a full range: next tap is a new check-in (check-out-only stays drawn available,
  // the tap is refused; a fully booked day is off)
  assert.equal(D.stayDayDisabled(r, booked, "from", today)(day("2026-12-05")), false);
  assert.equal(D.stayDayDisabled(r, booked, "from", today)(day("2026-12-06")), true);
  assert.equal(D.acceptablePick(nextRange(r, day("2026-12-05"), "from"), booked, today), false);
});

check("picked days are never drawn unavailable; a booked check-in pick is dropped", () => {
  const r = { from: day("2026-12-03"), to: day("2026-12-05") }; // check-out on a booked night
  const off = D.stayDayDisabled(r, booked, "from", today);
  assert.equal(off(day("2026-12-05")), false, "selected check-out not struck");
  assert.equal(off(day("2026-12-06")), true);
  // tapping that check-out with focus 'from' would start a stay on a booked night
  assert.equal(D.acceptablePick(nextRange(r, day("2026-12-05"), "from"), booked, today), false);
  assert.equal(D.acceptablePick(nextRange(r, day("2026-12-08"), "from"), booked, today), true);
  assert.equal(D.acceptablePick({ from: day("2026-11-20"), to: undefined }, booked, today), false, "past check-in");
  assert.equal(D.acceptablePick(r, booked, today), true, "full ranges pass");
});

check("hasBookedNight counts nights only (check-out day excluded)", () => {
  assert.equal(D.hasBookedNight({ from: day("2026-12-02"), to: day("2026-12-05") }, booked), false);
  assert.equal(D.hasBookedNight({ from: day("2026-12-02"), to: day("2026-12-06") }, booked), true);
  assert.equal(D.hasBookedNight({ from: day("2026-12-07"), to: day("2026-12-10") }, booked), false);
  assert.equal(D.hasBookedNight({ from: day("2026-12-10"), to: day("2026-12-11") }, booked), true);
  assert.equal(D.hasBookedNight({ from: day("2026-12-10") }, booked), false, "partial range");
});

check("picking flow end to end never produces a range over a booked night", () => {
  // every check-in day x every enabled check-out day for a month of the calendar
  for (let a = 1; a <= 31; a++) {
    const from = new Date(2026, 11, a);
    if (D.stayDayDisabled({}, booked, "from", today)(from)) continue;
    const r1 = nextRange({ from: undefined, to: undefined }, from, "from");
    // the UI drops a refused check-in tap (check-out-only days)
    if (!D.acceptablePick(r1, booked, today)) continue;
    const off = D.stayDayDisabled(r1, booked, "from", today);
    for (let b = a + 1; b <= 40; b++) {
      const to = new Date(2026, 11, b);
      if (off(to)) continue;
      const r2 = nextRange(r1, to, "from");
      assert.ok(D.isFullRange(r2));
      assert.equal(D.hasBookedNight(r2, booked), false, `${D.dayKey(from)} → ${D.dayKey(to)}`);
    }
  }
});

check("range text (en-IN, like Airbnb)", () => {
  // ICU puts thin spaces around the dash; compare the words
  const t = (v) => v.replace(/\s/g, " ");
  assert.equal(t(D.formatStayRange(day("2026-12-01"), day("2026-12-03"))), "1–3 Dec 2026");
  assert.equal(t(D.formatStayRange(day("2026-11-28"), day("2026-12-02"))), "28 Nov – 2 Dec 2026");
  assert.equal(t(D.formatStayRange(day("2026-12-28"), day("2027-01-02"))), "28 Dec 2026 – 2 Jan 2027");
  assert.equal(t(D.formatStayRange(day("2026-12-01"), day("2026-12-03"), { short: true })), "1–3 Dec");
  // checkout's dates are UTC midnights: read in UTC whatever the device zone
  assert.equal(t(D.formatStayRange(new Date("2026-12-01"), new Date("2026-12-03"), { utc: true })), "1–3 Dec 2026");
  assert.equal(D.formatStayDay(day("2026-12-01")), "1 Dec 2026");
  assert.equal(D.nightsText(1), "1 night");
  assert.equal(D.nightsText(3), "3 nights");
});

check("card photo dots: at most 5, a window that follows the current photo", () => {
  const { dotWindow } = load(join(root, "src/lib/ui/dot-window.ts"));
  assert.deepEqual(dotWindow(0, 0), []);
  assert.deepEqual(dotWindow(1, 0), [0]);
  assert.deepEqual(dotWindow(3, 2), [0, 1, 2]);
  assert.deepEqual(dotWindow(14, 0), [0, 1, 2, 3, 4]);
  assert.deepEqual(dotWindow(14, 6), [4, 5, 6, 7, 8]);
  assert.deepEqual(dotWindow(14, 13), [9, 10, 11, 12, 13]);
  assert.deepEqual(dotWindow(14, 40), [9, 10, 11, 12, 13]); // stale index after the photos changed
});

check("guest age hints say what checkout's guest form accepts (adults 18+, children 3-17)", () => {
  const { GUEST_ROWS } = load(join(root, "src/lib/search/search-state.ts"));
  assert.deepEqual(
    GUEST_ROWS.map((r) => [r.key, r.hint]),
    [["adults", "Age 18+"], ["children", "Ages 3–17"], ["infants", "Under 3"]],
  );
});

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall booking checks passed");

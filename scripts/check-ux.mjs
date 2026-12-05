// Checks the search / navigation / chat-cache logic without a test runner:
//   - lib/search/search-state.ts: guest counting (infants excluded, adults
//     follow children), summaries, date-range picking, reading a /filter URL
//   - lib/nav/active.ts: which menu item a page lights
//   - lib/chat/threadCache.js, lib/conversationsCache.js,
//     lib/propertyDetailsCache.js: on-device chat copies — account + role
//     isolation, only server messages of that thread, size bounds, expiry,
//     no private listing fields
//   - lib/chat/composer.js: a chat message stays one line (breaks → spaces,
//     caret kept, never longer)
//   - lib/chat/presence.js: WhatsApp's "Last seen ..." wording and which
//     presence report wins (newer only, private until a visible answer)
// Sources are transpiled in memory; a Map-backed localStorage stands in.
//
// Usage: node scripts/check-ux.mjs   (npm run check:ux)
import { readdirSync, readFileSync } from "node:fs";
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

class MemStorage {
  constructor() {
    this.m = new Map();
  }
  get length() {
    return this.m.size;
  }
  key(i) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}
globalThis.window = { localStorage: new MemStorage(), sessionStorage: new MemStorage() };

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`  ok   ${name}`);
  } catch (e) {
    failures++;
    console.log(`  FAIL ${name}\n       ${e.message.split("\n").join("\n       ")}`);
  }
}

const S = load(join(root, "src/lib/search/search-state.ts"));
const A = load(join(root, "src/lib/nav/active.ts"));
const T = load(join(root, "src/lib/chat/threadCache.js"));
const C = load(join(root, "src/lib/conversationsCache.js"));
const P = load(join(root, "src/lib/propertyDetailsCache.js"));
const M = load(join(root, "src/lib/chat/composer.js"));
const PR = load(join(root, "src/lib/chat/presence.js"));

console.log("guests");
check("capacity excludes infants; summary", () => {
  const g = { adults: 2, children: 1, infants: 1 };
  assert.equal(S.capacityGuests(g), 3);
  assert.equal(S.guestSummary(g), "3 guests, 1 infant");
  assert.equal(S.guestSummary({ adults: 1, children: 0, infants: 2 }), "1 guest, 2 infants");
  assert.equal(S.guestSummary(S.NO_GUESTS), "");
});
check("a child or infant brings an adult; the last adult stays while they travel", () => {
  let g = S.stepGuests(S.NO_GUESTS, "children", 1);
  assert.deepEqual(g, { adults: 1, children: 1, infants: 0 });
  assert.equal(S.canDecrease(g, "adults"), false);
  g = S.stepGuests(g, "children", -1);
  assert.equal(S.canDecrease(g, "adults"), true);
  assert.deepEqual(S.stepGuests({ adults: 0, children: 0, infants: 0 }, "adults", -1), S.NO_GUESTS);
});
check("sanitizeGuests clamps junk", () => {
  assert.deepEqual(S.sanitizeGuests({ adults: "3", children: -2, infants: "x" }), { adults: 3, children: 0, infants: 0 });
  assert.deepEqual(S.sanitizeGuests({ adults: 1e9 }), { adults: 99, children: 0, infants: 0 });
  assert.deepEqual(S.sanitizeGuests(null), S.NO_GUESTS);
});

console.log("dates");
const day = (n) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
};
check("range picking", () => {
  let r = S.nextRange({ from: undefined, to: undefined }, day(3), "from");
  assert.equal(+r.from, +day(3));
  assert.equal(r.to, undefined);
  r = S.nextRange(r, day(6), "from");
  assert.equal(+r.to, +day(6));
  // a tap after a full range starts again, unless check-out is being edited
  assert.equal(S.nextRange(r, day(8), "from").to, undefined);
  assert.equal(+S.nextRange(r, day(8), "to").to, +day(8));
  // same day or earlier than check-in: new check-in, never a 0-night stay
  assert.deepEqual(S.nextRange({ from: day(3), to: undefined }, day(3), "to"), { from: day(3), to: undefined });
  assert.deepEqual(S.nextRange({ from: day(3), to: undefined }, day(1), "to"), { from: day(1), to: undefined });
  assert.match(S.nightsLabel({ from: day(3), to: day(6) }), /^3 nights · /);
  assert.match(S.nightsLabel({ from: day(3), to: day(4) }), /^1 night · /);
});
check("today selectable, yesterday not", () => {
  assert.equal(S.isPastDay(day(0)), false);
  assert.equal(S.isPastDay(day(-1)), true);
});
check("a /filter URL reads back into the search fields", () => {
  const f = (o) => new URLSearchParams(o);
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const s = S.searchFromParams(f({ location: "Arpora", placeId: "gn:1278359", from: ymd(day(5)), to: ymd(day(8)), adults: "3", senior: "2", children: "1", infants: "1" }));
  assert.equal(s.searchTerm, "Arpora");
  assert.equal(s.placeId, "gn:1278359");
  assert.equal(+s.from, +day(5));
  assert.deepEqual(s.guests, { adults: 2, children: 1, infants: 1 });
  const near = S.searchFromParams(f({ lat: "15.49", lng: "73.83", placeId: "gn:1" }));
  assert.equal(near.searchTerm, "Nearby");
  assert.equal(near.placeId, null);
  assert.deepEqual(near.near, { lat: 15.49, lng: 73.83 });
  // past, reversed or junk dates are dropped rather than shown
  assert.equal(S.searchFromParams(f({ from: ymd(day(-3)), to: ymd(day(2)) })).from, undefined);
  assert.equal(S.searchFromParams(f({ from: ymd(day(5)), to: ymd(day(4)) })).to, undefined);
  assert.equal(S.searchFromParams(f({ from: "31/31/2026" })).from, undefined);
  assert.equal(S.searchFromParams(f({ placeId: "x".repeat(200) })).placeId, null);
});

console.log("active menu item");
check("exact home, sections light for their sub-pages, longest wins", () => {
  const host = [{ href: "/host/dashboard", exact: true }, { href: "/host/inbox" }, { href: "/host/dashboard/bookings", also: ["/host/dashboard/active-bookings"] }, { href: "/host/dashboard/listings" }];
  assert.equal(A.activeHref("/host/dashboard", host), "/host/dashboard");
  assert.equal(A.activeHref("/host/dashboard/bookings/review-guest", host), "/host/dashboard/bookings");
  assert.equal(A.activeHref("/host/dashboard/active-bookings", host), "/host/dashboard/bookings");
  assert.equal(A.activeHref("/host/dashboard/revenue", host), null);
  const guest = [{ href: "/", exact: true }, { href: "/messages" }];
  assert.equal(A.activeHref("/", guest), "/");
  assert.equal(A.activeHref("/stays", guest), null);
  assert.equal(A.activeHref("/messagesx", guest), null);
  // Vercel's regenerated home page is rendered for "/index": it is still the home page
  assert.equal(A.activeHref("/index", guest), "/");
  assert.equal(A.activeHref("/index/x", guest), null);
});

console.log("chat copies on the device");
const U1 = "aaaaaaaaaaaaaaaaaaaaaaa1";
const U2 = "bbbbbbbbbbbbbbbbbbbbbbb2";
const msg = (conv, i, extra = {}) => ({ id: `m${conv}${i}`, conversationId: conv, clientMessageId: `c${i}`, senderId: U1, content: { text: `hello ${i}` }, createdAt: new Date(2026, 0, 1, 0, i).toISOString(), ...extra });
check("thread copy: this thread's server messages only, newest 40", () => {
  window.localStorage.clear();
  const list = [...Array(60)].map((_, i) => msg("c1", i));
  list.push({ id: "local-1", clientMessageId: "local-1", conversationId: "c1", status: "sending", content: { text: "unsent" } });
  list.push(msg("c2", 99)); // another thread's message on screen during a switch
  T.setCachedThread(U1, "guest", "c1", list);
  const got = T.getCachedThread(U1, "guest", "c1");
  assert.equal(got.length, 40);
  assert.ok(got.every((m) => m.conversationId === "c1" && m.id !== m.clientMessageId));
  assert.equal(got[got.length - 1].id, "mc159");
});
check("thread copy: account and role isolation", () => {
  assert.equal(T.getCachedThread(U2, "guest", "c1"), null);
  assert.equal(T.getCachedThread(U1, "host", "c1"), null);
  assert.equal(T.getCachedThread(U1, "admin", "c1"), null);
  T.setCachedThread(U1, "admin", "c1", [msg("c1", 1)]);
  assert.equal(window.localStorage.getItem(`me:threadCache:v1:admin:${U1}`), null);
});
check("thread copy: an empty or foreign list never wipes a stored thread", () => {
  T.setCachedThread(U1, "guest", "c1", []);
  T.setCachedThread(U1, "guest", "c1", [msg("c9", 1)]);
  assert.equal(T.getCachedThread(U1, "guest", "c1").length, 40);
});
check("thread copy: never stores the unmasked text an older chat server sends", () => {
  window.localStorage.clear();
  const flagged = msg("c3", 1, { content: { text: "call me on ******" }, moderation: { status: "flagged", originalContent: "call me on 9812345601" } });
  T.setCachedThread(U1, "guest", "c3", [flagged, msg("c3", 2)]);
  const raw = window.localStorage.getItem(`me:threadCache:v1:guest:${U1}`) || "";
  assert.ok(!raw.includes("9812345601") && !raw.includes("originalContent"), raw);
  const got = T.getCachedThread(U1, "guest", "c3");
  assert.equal(got[0].moderation.status, "flagged");
  assert.equal(got[0].content.text, "call me on ******");
  assert.equal(flagged.moderation.originalContent, "call me on 9812345601", "the on-screen copy is not mutated");
  T.setCachedThread(U1, "guest", "c1", [...Array(40)].map((_, i) => msg("c1", i + 20)));
});
check("thread copy: at most 12 threads, oldest dropped", () => {
  for (let i = 0; i < 15; i++) T.setCachedThread(U1, "guest", `t${i}`, [msg(`t${i}`, 1)]);
  const entry = JSON.parse(window.localStorage.getItem(`me:threadCache:v1:guest:${U1}`));
  assert.equal(Object.keys(entry.threads).length, 12);
  assert.equal(T.getCachedThread(U1, "guest", "c1"), null);
  assert.ok(T.getCachedThread(U1, "guest", "t14"));
});
check("thread copy: byte budget (long messages can't fill localStorage)", () => {
  window.localStorage.clear();
  const big = (conv) => [...Array(40)].map((_, i) => msg(conv, i, { content: { text: "x".repeat(4000) } }));
  for (let i = 0; i < 5; i++) T.setCachedThread(U1, "guest", `b${i}`, big(`b${i}`));
  const raw = window.localStorage.getItem(`me:threadCache:v1:guest:${U1}`) || "";
  assert.ok(raw.length <= 350000, raw.length);
  assert.ok(T.getCachedThread(U1, "guest", "b4"), "the newest thread is kept");
});
check("thread copy: expiry", () => {
  window.localStorage.clear();
  T.setCachedThread(U1, "guest", "c1", [msg("c1", 1)]);
  const key = `me:threadCache:v1:guest:${U1}`;
  const e = JSON.parse(window.localStorage.getItem(key));
  e.threads.c1.savedAt = Date.now() - 15 * 24 * 3600 * 1000;
  window.localStorage.setItem(key, JSON.stringify(e));
  assert.equal(T.getCachedThread(U1, "guest", "c1"), null);
});
check("clearCachedThreads removes every account's threads", () => {
  T.setCachedThread(U1, "guest", "c1", [msg("c1", 1)]);
  T.setCachedThread(U2, "host", "c1", [msg("c1", 1)]);
  T.clearCachedThreads();
  assert.equal([...window.localStorage.m.keys()].filter((k) => k.startsWith("me:threadCache:")).length, 0);
});
check("conversation list: persistent, isolated, previews trimmed", () => {
  window.localStorage.clear();
  const convs = [{ id: "c1", lastMessage: { content: "y".repeat(5000), sentAt: "2026-01-01" } }];
  C.setCachedConversations(U1, "guest", convs);
  assert.ok(window.localStorage.getItem("me:conversationsCache:v2:guest"));
  assert.equal(C.getCachedConversations(U1, "guest")[0].lastMessage.content.length, 280);
  assert.equal(C.getCachedConversations(U2, "guest"), null);
  assert.equal(C.getCachedConversations(U1, "host"), null);
  C.clearCachedConversations();
  assert.equal(C.getCachedConversations(U1, "guest"), null);
});
check("listing summaries: only row fields kept, bounded", () => {
  window.localStorage.clear();
  const full = { _id: "p1", title: "Villa", images: ["a.jpg", "b.jpg"], propertyType: "villa", basePrice: 6500, address: { street: "House 72", city: "Panaji", state: "Goa", pincode: "403001", latitude: 15.4 }, host: { firstName: "Hosty", lastName: "Secret", email: "h@x.in", phoneNumber: "98", profilePicture: "p.jpg" }, description: "long" };
  P.setCachedProperty("p1", full);
  const raw = window.localStorage.getItem("me:propertyDetailsCache:v2");
  assert.ok(!/House 72|Secret|h@x\.in|403001|latitude|description/.test(raw), raw);
  const got = P.getCachedProperty("p1");
  assert.equal(got.title, "Villa");
  assert.deepEqual(got.images, ["a.jpg"]);
  assert.equal(got.host.firstName, "Hosty");
  assert.equal(got.address.city, "Panaji");
  for (let i = 0; i < 60; i++) P.setCachedProperty(`q${i}`, full);
  assert.equal(Object.keys(JSON.parse(window.localStorage.getItem("me:propertyDetailsCache:v2"))).length, 50);
});

console.log("chat composer");
check("line breaks become one space each run; caret stays after the same character", () => {
  assert.equal(M.hasLineBreak("one line"), false);
  for (const br of ["\n", "\r\n", "\r", "\u2028", "\u2029"]) assert.equal(M.hasLineBreak("a" + br + "b"), true);
  assert.deepEqual(M.flattenLineBreaks("hello\nthere"), { text: "hello there", caret: 11 });
  assert.deepEqual(M.flattenLineBreaks("a\r\n\r\nb", 5), { text: "a b", caret: 2 });
  assert.deepEqual(M.flattenLineBreaks("x\n\ny", 2), { text: "x y", caret: 2 }, "caret inside a run");
  assert.deepEqual(M.flattenLineBreaks("pasted\nline|rest", 12), { text: "pasted line|rest", caret: 12 });
  assert.deepEqual(M.flattenLineBreaks("no breaks", 3), { text: "no breaks", caret: 3 });
  assert.deepEqual(M.flattenLineBreaks("ab", 99), { text: "ab", caret: 2 }, "caret clamped");
});
check("flattening never makes a message longer (maxLength still holds)", () => {
  const samples = ["\n", "\n\n\n", "a\nb\nc", "\r\n".repeat(50), "x".repeat(1999) + "\n"];
  for (const t of samples) assert.ok(M.flattenLineBreaks(t).text.length <= t.length, JSON.stringify(t));
  assert.equal(M.hasLineBreak(M.flattenLineBreaks("a\u2028b\nc").text), false);
});

console.log("chat presence");
check("last seen reads like WhatsApp: today, yesterday, date this year, date and year before", () => {
  const now = new Date(2026, 11, 1, 10, 0); // 1 Dec 2026, 10:00 local
  const L = (d) => PR.formatLastSeen(d, now, "en-IN");
  assert.equal(L(new Date(2026, 11, 1, 9, 5)), "Last seen today at\u00a09:05\u00a0am");
  assert.equal(L(new Date(2026, 11, 1, 0, 0)), "Last seen today at\u00a012:00\u00a0am");
  assert.equal(L(new Date(2026, 10, 30, 23, 59)), "Last seen yesterday at\u00a011:59\u00a0pm");
  assert.equal(L(new Date(2026, 10, 30, 0, 1).toISOString()), "Last seen yesterday at\u00a012:01\u00a0am", "ISO string from the server");
  assert.equal(L(new Date(2026, 10, 27, 21, 5)), "Last seen 27 Nov at\u00a09:05\u00a0pm");
  assert.equal(L(new Date(2026, 0, 1, 8, 0)), "Last seen 1 Jan at\u00a08:00\u00a0am");
  assert.equal(L(new Date(2025, 11, 31, 23, 59)), "Last seen 31 Dec 2025");
  assert.equal(L(new Date(2026, 11, 1, 10, 3)), "Last seen today at\u00a010:03\u00a0am", "a little ahead (clock skew) is today");
  for (const bad of [null, undefined, "", "not a date", NaN]) assert.equal(L(bad), null, String(bad));
});
check("a narrow phone wraps the line before \"at <time>\", never inside the time", () => {
  const now = new Date(2026, 11, 1, 10, 0);
  for (const d of [new Date(2026, 11, 1, 9, 5), new Date(2026, 10, 30, 23, 59), new Date(2026, 10, 27, 21, 5)]) {
    const words = PR.formatLastSeen(d, now, "en-IN").split(" ");
    assert.match(words[words.length - 1], /^at\u00a0\d{1,2}:\d{2}\u00a0(am|pm)$/, words.join("|"));
  }
});
check("a watch answer replaces what is shown; a failed or missing answer means unknown", () => {
  const was = { userId: "u1", visible: true, online: true, at: "2026-12-01T04:00:00.000Z" };
  const on = { success: true, userId: "u1", visible: true, online: true, at: "2026-12-01T04:30:00.000Z" };
  assert.deepEqual(PR.applyPresence(null, on, { ack: true }), { userId: "u1", visible: true, online: true, at: on.at });
  assert.deepEqual(PR.applyPresence(was, { success: true, userId: "u1", visible: true, online: false, at: null }, { ack: true }), { userId: "u1", visible: true, online: false, at: null }, "never seen");
  assert.deepEqual(PR.applyPresence(was, { success: true, userId: "u1", visible: false }, { ack: true }), { userId: "u1", visible: false }, "private");
  assert.equal(PR.applyPresence(was, { success: false, code: "RATE_LIMITED" }, { ack: true }), null);
  assert.equal(PR.applyPresence(was, null, { ack: true }), null, "timed out");
});
// socketManager's presence plumbing against a fake socket (the real singleton, no network)
const SOCK = load(join(root, "src/lib/socket.js"));
function fakeSocket() {
  const handlers = {};
  const s = {
    connected: true,
    sent: [],
    on(ev, fn) {
      (handlers[ev] ||= []).push(fn);
      return s;
    },
    listeners: (ev) => handlers[ev] || [],
    emit(ev, data) {
      s.sent.push({ ev, data });
      return s;
    },
    timeout: () => ({ emit: (ev, data, cb) => s.sent.push({ ev, data, cb }) }),
    fire: (ev, data) => (handlers[ev] || []).forEach((fn) => fn(data)),
    asks: () => s.sent.filter((x) => x.ev === "presence:watch"),
  };
  return s;
}
function withSocket(fn) {
  const sm = SOCK.socketManager;
  const fake = fakeSocket();
  sm.socket = fake;
  sm.presenceWatch = null;
  sm._ensureListeners();
  try {
    fn(sm, fake);
  } finally {
    sm.socket = null;
    sm.presenceWatch = null;
  }
}
const ON = { success: true, userId: "h1", visible: true, online: true, at: "2026-12-01T04:30:00.000Z" };
check("presence: only the latest watch answer counts (a reset re-asks while one is in flight)", () => {
  withSocket((sm, fake) => {
    const seen = [];
    sm.watchPresence("c1", (s) => seen.push(s));
    fake.fire("presence:reset");
    const [first, second] = fake.asks();
    assert.ok(first && second, "asked twice");
    second.cb(null, ON);
    first.cb(null, { success: true, userId: "h1", visible: false }); // older answer, late
    assert.deepEqual(seen.at(-1), { userId: "h1", visible: true, online: true, at: ON.at });
  });
});
check("presence: 'not written yet' asks again on that person's first message only", () => {
  withSocket((sm, fake) => {
    const seen = [];
    sm.watchPresence("c1", (s) => seen.push(s));
    fake.asks()[0].cb(null, { success: true, userId: "h1", visible: false, pending: true });
    assert.deepEqual(seen.at(-1), { userId: "h1", visible: false, pending: true });
    fake.fire("message:new", { conversationId: "c1", message: { senderId: "g1" } });
    fake.fire("message:new", { conversationId: "c2", message: { senderId: "h1" } });
    assert.equal(fake.asks().length, 1, "the watcher's own message / another thread: no new question");
    fake.fire("message:new", { conversationId: "c1", message: { senderId: "h1" } });
    assert.equal(fake.asks().length, 2, "their first message: ask again");
    fake.asks()[1].cb(null, ON);
    assert.deepEqual(seen.at(-1), { userId: "h1", visible: true, online: true, at: ON.at });
    fake.fire("message:new", { conversationId: "c1", message: { senderId: "h1" } });
    assert.equal(fake.asks().length, 2, "visible now: messages ask nothing");
  });
});
check("presence: a private answer is not re-asked on messages", () => {
  withSocket((sm, fake) => {
    sm.watchPresence("c1", () => {});
    fake.asks()[0].cb(null, { success: true, userId: "h1", visible: false });
    fake.fire("message:new", { conversationId: "c1", message: { senderId: "h1" } });
    assert.equal(fake.asks().length, 1);
  });
});
check("presence: a switched-away watch ignores its answer; unwatch only for the current one", () => {
  withSocket((sm, fake) => {
    const a = [];
    const b = [];
    const stopA = sm.watchPresence("cA", (s) => a.push(s));
    const stopB = sm.watchPresence("cB", (s) => b.push(s));
    fake.asks()[0].cb(null, ON);
    assert.deepEqual(a, [], "A's late answer is dropped");
    stopA();
    assert.equal(fake.sent.filter((x) => x.ev === "presence:unwatch").length, 0, "stale unsubscribe sends nothing");
    stopB();
    assert.equal(fake.sent.filter((x) => x.ev === "presence:unwatch").length, 1);
  });
});
check("presence: offline = unknown; a timed-out answer = unknown; updates only after a visible answer", () => {
  withSocket((sm, fake) => {
    const seen = [];
    sm.watchPresence("c1", (s) => seen.push(s));
    fake.fire("presence:update", { ...ON, online: false, at: "2026-12-01T05:00:00.000Z" });
    assert.deepEqual(seen, [], "no answer yet: ignored");
    fake.asks()[0].cb(null, ON);
    fake.fire("presence:update", { ...ON, online: false, at: "2026-12-01T05:00:00.000Z" });
    assert.equal(seen.at(-1).online, false);
    sm._onDisconnect("transport close");
    assert.equal(seen.at(-1), null, "disconnected: unknown");
    sm._askPresence();
    fake.asks().at(-1).cb(new Error("timeout"));
    assert.equal(seen.at(-1), null);
  });
});
check("live reports: only a newer one for the same person counts; private stays private", () => {
  const shown = { userId: "u1", visible: true, online: true, at: "2026-12-01T04:00:00.000Z" };
  const off = { userId: "u1", visible: true, online: false, at: "2026-12-01T04:05:00.000Z" };
  assert.deepEqual(PR.applyPresence(shown, off), off);
  assert.equal(PR.applyPresence(shown, { ...off, at: "2026-12-01T03:59:00.000Z" }), shown, "older report");
  assert.equal(PR.applyPresence(shown, { ...off, userId: "u2" }), shown, "someone else");
  assert.equal(PR.applyPresence(shown, { ...off, at: "garbage" }), shown, "bad time");
  assert.equal(PR.applyPresence(shown, null), shown);
  assert.equal(PR.applyPresence(null, off), null, "no answer to a watch yet");
  const hidden = { userId: "u1", visible: false };
  assert.equal(PR.applyPresence(hidden, off), hidden, "private until a visible answer");
  const never = { userId: "u1", visible: true, online: false, at: null };
  assert.deepEqual(PR.applyPresence(never, { ...off, online: true }), { ...off, online: true }, "first report after never seen");
});

// lib/stay-facts.js: the stay page's overview lines (Airbnb's order and plurals)
const F = load(join(root, "src/lib/stay-facts.js"));
check("stay facts: each count with its own plural, dots between, empty ones skipped", () => {
  assert.equal(F.stayFactsLine({ guests: 2, bedrooms: 1, beds: 2, bathrooms: 1 }), "2 guests · 1 bedroom · 2 beds · 1 bath");
  assert.equal(F.stayFactsLine({ guests: 1, bedrooms: 3, beds: 1, bathrooms: 2.5 }), "1 guest · 3 bedrooms · 1 bed · 2.5 baths");
  assert.equal(F.stayFactsLine({ guests: "4", bedrooms: null, beds: 0, bathrooms: undefined }), "4 guests");
  assert.equal(F.stayFactsLine({ guests: "x", bedrooms: -1 }), "");
  assert.equal(F.stayFactsLine(null), "");
});
check("stay place line: kind + where, sentence case", () => {
  assert.equal(F.placeLine({ placeType: "entire", propertyType: "Villa", address: { city: "Anjuna", state: "Goa" } }), "Entire villa in Anjuna, Goa");
  assert.equal(F.placeLine({ placeType: "room", propertyType: "tent", address: { city: "Dharamshala", state: "Himachal Pradesh" } }), "Room in tent in Dharamshala, Himachal Pradesh");
  assert.equal(F.placeLine({ propertyType: "cottage", address: { state: "Kerala" } }), "Cottage in Kerala");
  assert.equal(F.placeLine({ placeType: "entire" }), "Entire place");
  assert.equal(F.placeLine({ placeType: "entire", propertyType: "tiny_house" }), "Entire tiny house");
  assert.equal(F.placeLine({}), "");
});

const PP = load(join(root, "src/lib/nav/pushed-pages.ts"));
check("pushed pages: Back + title on phones for pages opened from a tab; tabs stay tabs", () => {
  assert.deepEqual(PP.pushedPage("/account/personal-info"), { title: "Personal information", parent: "/profile" });
  assert.deepEqual(PP.pushedPage("/account/privacy"), { title: "Privacy", parent: "/profile" });
  assert.deepEqual(PP.pushedPage("/privacy-policy/"), { title: "Privacy Policy", parent: "/profile" });
  assert.deepEqual(PP.pushedPage("/blog/top-5-reasons-why-homestays-are-better-than-hotels"), { title: "Blog", parent: "/blogs" });
  assert.deepEqual(PP.pushedPage("/help-center/local-rules/goa"), { title: "Local rules", parent: "/help-center" });
  assert.deepEqual(PP.pushedPage("/booking-summary"), { title: "Trip details", parent: "/manage-bookings" });
  for (const tab of ["/", "/manage-bookings", "/messages", "/profile", "/help-center", "/stays", "/stay/abc", "/book/stay/abc", "/blogs-x", "/aboutx", null, ""]) {
    assert.equal(PP.pushedPage(tab), null, String(tab));
  }
});

check("web fonts fall back to a sans-serif (a weight not loaded yet / offline is never the default serif)", () => {
  const tw = readFileSync(join(root, "tailwind.config.ts"), "utf8");
  assert.match(tw, /bricolage: \["var\(--font-bricolage\)", "system-ui", "sans-serif"\]/);
  assert.match(tw, /poppins: \["var\(--font-poppins\)", "system-ui", "sans-serif"\]/);
});

check("no Airbnb black accents: fills, selected states and outlines use the brand green", () => {
  // owner 2026-12-05: "go with green, retire airbnb black". Scrims (bg-black bg-opacity-*, bg-black/NN),
  // the photo viewer, the phone-notch drawing, text-field focus and the dark "You're offline" note stay.
  const allowed = /photo-lightbox|chat-simulator|nav-feedback|search-sheet|guest-picker|stays-navbar-main|stay copy/;
  const black = /(^|[\s"'`:])(?:bg|border|ring)-(?:black|absoluteDark|gray-[89]00)(?![\w/-])/;
  const bad = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(jsx?|tsx?)$/.test(e.name) && !allowed.test(p))
        readFileSync(p, "utf8").split("\n").forEach((line, i) => {
          if (/bg-opacity|focus(-visible|-within)?:(border|ring)-/.test(line) && !/(^|[\s"'`])bg-(black|absoluteDark)(?![\w/-])[^"'`]*text-white/.test(line)) return;
          if (black.test(line) && !/^\s*(\/\/|\*|\{\/\*)/.test(line)) bad.push(`${p.slice(root.length + 1)}:${i + 1}`);
        });
    }
  };
  walk(join(root, "src"));
  // printable host analytics / revenue invoice boxes are table borders, not accents
  assert.deepEqual(bad.filter((b) => !/(analytics|revenue)[\\/]page\.jsx/.test(b)), []);
});

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall ux checks passed");

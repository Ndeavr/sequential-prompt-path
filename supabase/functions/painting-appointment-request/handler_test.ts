// Synthetic end-to-end checks for the painting request handler. Every network call is intercepted:
// no real account, database row, SMS or email is ever created. Run: deno test --allow-env --allow-read --allow-net
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

type Row = Record<string, unknown>;
const BASE = "http://unpro.test";
const store: Record<string, Row[]> = {};
let twilioMode: "accept" | "refuse" | "network" = "accept";
let twilioBodies: string[] = [];
let foreignCalls: string[] = [];
let lookupMode: "mobile" | "ca_restricted" | "landline" = "mobile";
let currentUser: Row = {};
let signatureCompany: Row | null = null;
const reset = (user: Row) => {
  for (const k of Object.keys(store)) delete store[k];
  store.system_settings = [{ key: "painting_request_sms_to", value: "+15145550199" }];
  store.phone_carrier_cache = [];
  twilioMode = "accept"; twilioBodies = []; foreignCalls = []; currentUser = user; lookupMode = "mobile";
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(String(input), init);
  const url = new URL(req.url);
  if (url.hostname === "api.twilio.com") {
    const form = new URLSearchParams(await req.text());
    twilioBodies.push(form.get("Body") ?? "");
    if (twilioMode === "network") throw new TypeError("synthetic network failure");
    if (twilioMode === "refuse") return reply({ code: 21610, message: "synthetic refusal" }, 400);
    return reply({ sid: "SM" + crypto.randomUUID().replaceAll("-", ""), status: "queued" }, 201);
  }
  if (url.hostname === "lookups.twilio.com") return reply(lookupMode === "ca_restricted"
    ? { valid: true, country_code: "CA", line_type_intelligence: { type: null, error_code: 60601 } }
    : { valid: true, country_code: "CA", line_type_intelligence: { type: lookupMode, carrier_name: "synthetic" } });
  if (url.origin !== BASE) { foreignCalls.push(url.hostname); return reply({}, 500); }
  if (url.pathname === "/auth/v1/user") return reply(currentUser);
  if (url.pathname.startsWith("/rest/v1/rpc/")) return reply(url.pathname.endsWith("is_phone_suppressed") ? false : null);
  const table = url.pathname.replace("/rest/v1/", "");
  const rows = (store[table] ??= []);
  const object = (req.headers.get("Accept") ?? "").includes("vnd.pgrst.object");
  const match = (r: Row) => [...url.searchParams].every(([k, v]) => {
    if (!v.startsWith("eq.")) return true;
    const want = v.slice(3);
    if (k.includes("->>")) { const [col, key] = k.split("->>"); return String((r[col] as Row | undefined)?.[key]) === want; }
    return String(r[k]) === want;
  });
  if (req.method === "GET") {
    if (table === "contractors") {
      const hit = signatureCompany && [signatureCompany].filter(match);
      if (!signatureCompany || !hit) return reply([]);
      return object ? (hit.length === 1 ? reply(hit[0]) : reply({ code: "PGRST116" }, 406)) : reply(hit);
    }
    const found = rows.filter(match);
    return object ? (found.length === 1 ? reply(found[0]) : reply({ code: "PGRST116" }, 406)) : reply(found);
  }
  if (req.method === "POST") {
    const row = { ...(await req.json()) } as Row;
    if (row.id && rows.some(r => r.id === row.id)) return reply({ code: "23505", message: "duplicate key" }, 409);
    if (table === "signature_booking_confirmations" && rows.some(r => r.booking_id === row.booking_id)) return reply({ code: "23505", message: "duplicate key" }, 409);
    row.id ??= crypto.randomUUID(); row.created_at ??= new Date().toISOString();
    rows.push(row);
    return object ? reply(row, 201) : reply([row], 201);
  }
  if (req.method === "PATCH") { const patch = await req.json(); const hit = rows.filter(match); hit.forEach(r => Object.assign(r, patch)); return reply(hit); }
  return reply([]);
};

// The hard-coded canonical sender is read from source, never printed.
const sender = (await Deno.readTextFile(new URL("../_shared/twilioSend.ts", import.meta.url))).match(/CANONICAL_FROM_NUMBER = "([^"]+)"/)![1];
for (const [k, v] of Object.entries({ SUPABASE_URL: BASE, SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service",
  TWILIO_ACCOUNT_SID: "ACsynthetic", TWILIO_AUTH_TOKEN: "synthetic", TWILIO_FROM_NUMBER: sender, SMS_STATUS_CALLBACK_SECRET: "synthetic",
  LOVABLE_API_KEY: "", TWILIO_API_KEY: "", RESEND_API_KEY: "", ADMIN_NOTIFY_EMAIL: "" })) Deno.env.set(k, v);
let handler!: (req: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: (req: Request) => Promise<Response>) => { handler = h; return {}; };
await import("./index.ts");

const user = (id: string, extra: Row = {}) => ({ id, email: "synthetic@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, ...extra });
const call = async (body: Row) => {
  const r = await handler(new Request(BASE + "/functions/v1/painting-appointment-request", { method: "POST",
    headers: { Authorization: "Bearer synthetic", "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  return { status: r.status, data: await r.json() };
};
const request = { name: "Client Synthétique", phone: "514-555-0142", city: "Montréal", description: "Salon et cuisine", contact_permission: true,
  postal_code: "", address: "", preferred_at: null, attribution: { utm_source: "chatgpt", utm_medium: "paid", utm_campaign: "peinture_interieure", click_id: "abc-123", evil: "<x>" } };
const smsRows = () => store.sms_events_v2 ?? [];
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test("name or callback phone missing blocks without any write", opts, async () => {
  reset(user("11111111-1111-4111-8111-111111111111"));
  assertEquals((await call({ ...request, name: "" })).status, 400);
  assertEquals((await call({ ...request, phone: "" })).status, 400);
  assertEquals((await call({ ...request, phone: "123" })).status, 400);
  assertEquals((await call({ ...request, contact_permission: false })).status, 400);
  assertEquals(store.admin_notifications ?? [], []); assertEquals(twilioBodies, []);
});

Deno.test("real saved request with blank postal/address/date sends one internal SMS without client details", opts, async () => {
  reset(user("22222222-2222-4222-8222-222222222222"));
  const first = await call(request);
  assertEquals(first.status, 200);
  assertEquals([first.data.status, first.data.route, first.data.is_test, first.data.ad_measurable, first.data.duplicate, first.data.notification], ["pending", "unpro", false, true, false, "provider_accepted"]);
  assertEquals(twilioBodies.length, 1);
  assert(!/514|555|0142|Synth|example|Salon/.test(twilioBodies[0]), "internal SMS must not carry client details");
  assert(twilioBodies[0].includes(first.data.request_id.slice(0, 8)));
  const saved = store.admin_notifications.find(n => n.type === "painting_owner_followup")!;
  assertEquals((saved.payload_json as Row).attribution, { utm_source: "chatgpt", utm_medium: "paid", utm_campaign: "peinture_interieure" });
  const again = await call(request);
  assertEquals([again.data.request_id, again.data.duplicate, again.data.notification], [first.data.request_id, true, "provider_accepted"]);
  assertEquals(twilioBodies.length, 1, "an accepted SMS is never resent");
  assertEquals(store.admin_notifications.filter(n => n.type === "painting_owner_followup").length, 1);
});

Deno.test("a provider refusal is reported and resumed once on resubmission, never duplicated", opts, async () => {
  reset(user("33333333-3333-4333-8333-333333333333"));
  twilioMode = "refuse";
  const first = await call(request);
  assertEquals([first.status, first.data.status, first.data.notification, first.data.provider_status], [200, "pending", "not_sent", "21610"]);
  twilioMode = "accept";
  const [a, b] = await Promise.all([call(request), call(request)]);
  assertEquals([a.data.notification, b.data.notification].sort(), ["provider_accepted", "unconfirmed"], "concurrent resumes share one attempt");
  assertEquals(twilioBodies.length, 2);
  const later = await call(request);
  assertEquals(later.data.notification, "provider_accepted");
  assertEquals(twilioBodies.length, 2);
  assertEquals(smsRows().filter(r => r.twilio_sid).length, 1);
});

Deno.test("an unknown provider outcome is never retried", opts, async () => {
  reset(user("44444444-4444-4444-8444-444444444444"));
  twilioMode = "network";
  const first = await call(request);
  assertEquals([first.data.status, first.data.notification], ["pending", "not_sent"]);
  twilioMode = "accept";
  const again = await call(request);
  assertEquals([again.data.notification, again.data.provider_status], ["unconfirmed", "network_unknown"]);
  assertEquals(twilioBodies.length, 1);
});

Deno.test("Clara lead: only the caller's own painting lead notifies, once", opts, async () => {
  const id = "55555555-5555-4555-8555-555555555555", lead = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  reset(user(id));
  store.leads = [
    { id: lead, owner_profile_id: id, project_category: "peinture", city: "Laval", payload: { source: "reno_bulles" }, created_at: new Date(Date.now() - 600000).toISOString() },
    { id: other, owner_profile_id: "99999999-9999-4999-8999-999999999999", project_category: "peinture", city: "Laval", payload: { source: "reno_bulles" }, created_at: new Date().toISOString() },
  ];
  assertEquals((await call({ lead_id: other })).status, 404);
  assertEquals((await call({ lead_id: "not-a-uuid" })).status, 400);
  assertEquals(twilioBodies.length, 0);
  const first = await call({ lead_id: lead, attribution: request.attribution });
  assertEquals([first.data.request_id, first.data.status, first.data.route, first.data.is_test, first.data.notification], [lead, "pending", "clara", false, "provider_accepted"]);
  const again = await call({ lead_id: lead });
  assertEquals([again.data.duplicate, again.data.notification], [true, "provider_accepted"]);
  assertEquals(twilioBodies.length, 1);
});

Deno.test("QA account is flagged as test and no call leaves the synthetic network", opts, async () => {
  const id = "66666666-6666-4666-8666-666666666666", lead = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  reset(user(id, { app_metadata: { e2e_test: true } }));
  store.leads = [{ id: lead, owner_profile_id: id, project_category: "peinture", city: "Montréal", payload: { source: "reno_bulles" }, created_at: new Date().toISOString() }];
  const r = await call({ lead_id: lead });
  assertEquals([r.data.is_test, r.data.ad_measurable], [true, false]);
  assert(twilioBodies[0].includes("TEST"));
  assertEquals((await call(request)).status, 403, "a QA account cannot file a non-test form request");
  assertEquals(foreignCalls, []);
});

Deno.test("an administrator's real request still notifies internally but is never an advertising conversion", opts, async () => {
  const id = "77777777-7777-4777-8777-777777777777", lead = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  reset(user(id));
  store.user_roles = [{ user_id: id, role: "admin" }, { user_id: id, role: "homeowner" }];
  store.leads = [{ id: lead, owner_profile_id: id, project_category: "peinture", city: "Laval", payload: { source: "reno_bulles" }, created_at: new Date().toISOString() }];
  const form = await call(request);
  assertEquals([form.status, form.data.status, form.data.is_test, form.data.ad_measurable, form.data.notification], [200, "pending", false, false, "provider_accepted"]);
  const clara = await call({ lead_id: lead });
  assertEquals([clara.data.is_test, clara.data.ad_measurable, clara.data.notification], [false, false, "provider_accepted"]);
  assertEquals(twilioBodies.length, 2);
  assert(!twilioBodies.some(b => b.includes("TEST")));
  // A homeowner without the admin role stays measurable.
  reset(user("88888888-8888-4888-8888-888888888888"));
  store.user_roles = [{ user_id: "88888888-8888-4888-8888-888888888888", role: "homeowner" }, { user_id: id, role: "admin" }];
  assertEquals((await call(request)).data.ad_measurable, true);
  assertEquals(foreignCalls, []);
});

Deno.test("Signature booking: one internal SMS with the admin link, no client details, never to a caller-supplied number", opts, async () => {
  const id = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", cid = "12121212-1212-4212-8212-121212121212", tid = "13131313-1313-4313-8313-131313131313";
  const seed = (extra: Row = {}) => {
    reset(user("90909090-9090-4909-8909-909090909090"));
    store.booking_appointment_types = [{ id: tid, contractor_id: cid, slug: "soumission-gratuite" }];
    store.smart_bookings = [{ id, contractor_id: cid, appointment_type_id: tid, source: "public_page", status: "pending", client_name: "Client Réel", client_phone: "514-555-0142",
      scheduled_start: new Date(Date.now() + 86400000).toISOString(), scheduled_end: new Date(Date.now() + 86400000 + 5400000).toISOString(), created_at: new Date(Date.now() - 300000).toISOString(), cancelled_at: null, ...extra }];
  };
  signatureCompany = { id: cid, slug: "la-boite-a-outils" };
  seed();
  const [a, b] = await Promise.all([call({ action: "booking_notice", id, to: "+15145550000", phone: "+15145550000" }), call({ action: "booking_notice", id })]);
  assertEquals([a.data.notification, b.data.notification].sort(), ["provider_accepted", "unconfirmed"], "concurrent calls share one send");
  assertEquals((await call({ action: "booking_notice", id })).data.notification, "provider_accepted");
  assertEquals(twilioBodies.length, 1);
  assert(twilioBodies[0].includes("https://unpro.ca/rdv/entrepreneur?visite=" + id) && !twilioBodies[0].includes("simulation"));
  assertEquals(twilioBodies[0].match(/https?:\/\//g)?.length, 1, "a single link");
  assert(!/514|555|0142|Client|R.el/.test(twilioBodies[0].replace(id, "")), "no client details");
  assertEquals(smsRows().every(r => r.normalized_phone !== "+15145550000"), true);
  // Test booking: flagged, link in simulation.
  seed({ client_name: "Joe Test" });
  const t = await call({ action: "booking_notice", id });
  assertEquals([t.data.is_test, t.data.notification], [true, "provider_accepted"]);
  assert(twilioBodies[0].startsWith("UNPRO TEST") && twilioBodies[0].endsWith("?visite=" + id + "&simulation=1"));
  // Not pending, too old, other company: nothing leaves.
  for (const extra of [{ status: "confirmed" }, { created_at: new Date(Date.now() - 2 * 86400000).toISOString() }, { contractor_id: "14141414-1414-4414-8414-141414141414" }]) {
    seed(extra);
    assertEquals((await call({ action: "booking_notice", id })).data.notification, "not_applicable");
    assertEquals(twilioBodies.length, 0);
  }
  assertEquals(foreignCalls, []);
});

Deno.test("Signature confirmation: admin only, explicit confirmation, rechecked state and availability, simulation never writes", opts, async () => {
  const id = "ffffffff-ffff-4fff-8fff-ffffffffffff", cid = "12121212-1212-4212-8212-121212121212", tid = "13131313-1313-4313-8313-131313131313", me = "a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0";
  const start = new Date(Date.now() + 86400000).toISOString(), end = new Date(Date.now() + 86400000 + 5400000).toISOString();
  const seed = (extra: Row = {}, isAdmin = true) => {
    reset(user(me));
    store.user_roles = isAdmin ? [{ user_id: me, role: "admin" }] : [{ user_id: me, role: "contractor" }];
    store.booking_appointment_types = [{ id: tid, contractor_id: cid, slug: "soumission-gratuite" }];
    store.smart_bookings = [{ id, contractor_id: cid, appointment_type_id: tid, source: "public_page", status: "pending", client_name: "Client Réel",
      scheduled_start: start, scheduled_end: end, created_at: new Date().toISOString(), cancelled_at: null, ...extra }];
  };
  signatureCompany = { id: cid, slug: "la-boite-a-outils" };
  const status = () => store.smart_bookings.find(r => r.id === id)!.status;
  seed({}, false);
  assertEquals((await call({ action: "signature_confirm", id, confirm: true })).status, 403);
  seed();
  assertEquals((await call({ action: "signature_confirm", id })).status, 400, "explicit confirmation required");
  const sim = await call({ action: "signature_confirm", id, confirm: true, simulate: true });
  assertEquals([sim.status, sim.data.simulated, sim.data.would_confirm, status()], [200, true, true, "pending"]);
  seed({ client_name: "Joe Test" });
  const test = await call({ action: "signature_confirm", id, confirm: true });
  assertEquals([test.data.simulated, status()], [true, "pending"], "a test booking is never changed");
  seed();
  store.booking_blackouts = [{ contractor_id: cid, start_at: start, end_at: end }];
  const blocked = await call({ action: "signature_confirm", id, confirm: true });
  assertEquals([blocked.status, blocked.data.reason, status()], [409, "blackout", "pending"]);
  seed();
  store.smart_bookings.push({ id: "b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1", contractor_id: cid, status: "confirmed", scheduled_start: start, scheduled_end: end });
  assertEquals((await call({ action: "signature_confirm", id, confirm: true })).data.reason, "booking");
  seed({ status: "cancelled" });
  assertEquals((await call({ action: "signature_confirm", id, confirm: true })).status, 409);
  seed();
  const ok = await call({ action: "signature_confirm", id, confirm: true });
  assertEquals([ok.status, ok.data.status, status()], [200, "confirmed", "confirmed"]);
  assertEquals((await call({ action: "signature_confirm", id, confirm: true })).status, 409, "second confirmation refused");
  assertEquals(twilioBodies, [], "without a client phone nobody is contacted");
  assertEquals(foreignCalls, []);
  signatureCompany = null;
});

Deno.test("Client confirmation: one SMS to the client's own number after the real transition, private links, read-only pages", opts, async () => {
  const id = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1", cid = "12121212-1212-4212-8212-121212121212", tid = "13131313-1313-4313-8313-131313131313", me = "a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0";
  const start = "2099-07-14T17:00:00.000Z", end = "2099-07-14T18:30:00.000Z"; // 13 h à Montréal (heure avancée)
  const seed = (extra: Row = {}) => {
    reset(user(me));
    store.user_roles = [{ user_id: me, role: "admin" }];
    store.booking_appointment_types = [{ id: tid, contractor_id: cid, slug: "soumission-gratuite" }];
    store.smart_bookings = [{ id, contractor_id: cid, appointment_type_id: tid, source: "public_page", status: "pending", client_name: "Client Réel", client_phone: "(514) 555-0142",
      client_language: null, scheduled_start: start, scheduled_end: end, created_at: new Date().toISOString(), cancelled_at: null, ...extra }];
  };
  const confirm = (extra: Row = {}) => call({ action: "signature_confirm", id, confirm: true, ...extra });
  const booking = () => store.smart_bookings.find(r => r.id === id)!;
  const rec = () => (store.signature_booking_confirmations ?? [])[0];
  const tokenOf = (text: string) => text.match(/rdv\/confirmation#([\w-]{20})$/)![1];
  signatureCompany = { id: cid, slug: "la-boite-a-outils" };

  // Simulation and the Joe Test booking: no claim, no SMS, no change.
  seed();
  await confirm({ simulate: true });
  seed({ client_name: "Joe Test" });
  await confirm();
  assertEquals([twilioBodies.length, store.signature_booking_confirmations, booking().status], [0, undefined, "pending"]);

  // Real confirmation, concurrent double click, Canadian number whose line type cannot be classified.
  seed(); lookupMode = "ca_restricted";
  const [a, b] = await Promise.all([confirm(), confirm()]);
  assertEquals([a.status, b.status].sort(), [200, 409], "one caller wins the transition");
  const won = a.status === 200 ? a : b;
  assertEquals([won.data.status, won.data.client_sms.status, booking().status], ["confirmed", "provider_accepted", "confirmed"]);
  assertEquals((await confirm()).status, 409);
  assertEquals(twilioBodies.length, 1, "exactly one client SMS");
  const text = twilioBodies[0];
  assert(text.startsWith("UNPRO — Votre rendez-vous avec La Boîte à Outils est confirmé pour le mardi 14 juillet à 13 h. Voir mon rendez-vous : https://unpro.ca/rdv/confirmation#"), text.slice(0, 120));
  assertEquals([(text.match(/https:\/\//g) ?? []).length, /agenda|calendar/i.test(text)], [1, false], "one link, no calendar link");
  assert(!text.includes(id) && !/Client|R.el|514|0142/.test(text), "no personal data or raw id");
  const view = tokenOf(text);
  const sms = smsRows().filter(r => r.template_key === "signature_booking_confirmed_client");
  assertEquals([sms.length, sms[0].normalized_phone, sms[0].message_type], [1, "+15145550142", "transactional"]);
  // Tokens are nowhere in clear in what the server stores.
  const stored = JSON.stringify(store);
  assert(!stored.includes(view), "token never journaled in clear");
  assertEquals([rec().sms_status, rec().language], ["provider_accepted", "fr"]);

  // Links: each token opens only its own page; the page data holds no personal data and no booking id.
  const link = (kind: string, token: string) => call({ action: "signature_link", kind, token });
  const v = (await link("confirmation", view)).data, c = (await link("confirmation", view)).data;
  assertEquals([v.valid, v.status, v.company, v.start, v.end, v.timezone], [true, "confirmed", "La Boîte à Outils", start, end, "America/Toronto"]);
  assertEquals([c.valid, c.start, c.end], [true, start, end]);
  assert(/^rdv-[0-9a-f]{32}@unpro\.ca$/.test(c.uid) && c.uid === v.uid, "stable UID");
  assert(!/Client|514|0142/.test(JSON.stringify([v, c])) && !JSON.stringify([v, c]).includes(id));
  assertEquals((await link("calendar", view)).data, { valid: false, reason: "invalid" });
  assertEquals((await link("confirmation", "x".repeat(20))).data.reason, "invalid");
  assertEquals((await link("confirmation", "short")).data.reason, "invalid");
  const snapshot = JSON.stringify(store.smart_bookings);
  await link("confirmation", view);
  assertEquals(JSON.stringify(store.smart_bookings), snapshot, "reading a link changes nothing");
  // Slot moved, cancelled, expired.
  booking().scheduled_start = "2099-07-14T18:00:00.000Z";
  assertEquals((await link("confirmation", view)).data.reason, "changed");
  booking().scheduled_start = start; booking().status = "cancelled";
  assertEquals((await link("confirmation", view)).data.reason, "cancelled");
  booking().status = "confirmed"; rec().expires_at = new Date(Date.now() - 1000).toISOString();
  assertEquals((await link("confirmation", view)).data.reason, "expired");

  // English when known.
  seed({ client_language: "en" });
  await confirm();
  assert(twilioBodies[0].startsWith("UNPRO — Your appointment with La Boîte à Outils is confirmed for Tuesday, July 14 at 1:00 p.m. View my appointment: https://unpro.ca/rdv/confirmation#"), twilioBodies[0].slice(0, 130));
  assert(/^[^#]*#[\w-]{20}$/.test(twilioBodies[0]) && !/calendar|agenda/i.test(twilioBodies[0]), "one link in English too");

  // SMS failures never undo the confirmation; the admin gets an explicit status.
  const cases: [string, () => void, string, string | RegExp][] = [
    ["provider refusal", () => { twilioMode = "refuse"; }, "not_sent", "21610"],
    ["network failure", () => { twilioMode = "network"; }, "not_sent", /./],
    ["opted out", () => { store.sms_opt_outs = [{ normalized_phone: "+15145550142" }]; }, "not_sent", "opted_out"],
    ["landline", () => { lookupMode = "landline"; }, "not_sent", "not_mobile"],
    ["no phone", () => { booking().client_phone = null; }, "not_sent", "no_client_phone"],
    ["admin number never used as client", () => { booking().client_phone = "514-555-0199"; }, "not_sent", "admin_number_refused"],
  ];
  for (const [name, arrange, status, detail] of cases) {
    seed(); arrange();
    const r = await confirm();
    assertEquals([r.status, r.data.status, booking().status, r.data.client_sms.status], [200, "confirmed", "confirmed", status], name);
    assert(typeof detail === "string" ? r.data.client_sms.detail === detail : detail.test(r.data.client_sms.detail), name + ": " + r.data.client_sms.detail);
    assertEquals(rec().sms_status, status, name);
    assert(smsRows().every(x => x.normalized_phone !== "+15145550199" || x.status !== "sending"), "never sent to the admin number");
    const note = (store.admin_notifications ?? []).find(n => n.type === "signature_booking_confirmed")!;
    assertEquals([note.severity, (note.payload_json as Row).client_sms], ["warning", r.data.client_sms], name);
  }
  assertEquals(foreignCalls, []);
  signatureCompany = null;
});

Deno.test("Entrepreneur link: owner or admin only, read-only view, reopened link stays confirmed, one client SMS, simulation never writes", opts, async () => {
  const id = "c7c7c7c7-c7c7-4c7c-8c7c-c7c7c7c7c7c7", cid = "12121212-1212-4212-8212-121212121212", tid = "13131313-1313-4313-8313-131313131313";
  const owner = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1", stranger = "d2d2d2d2-d2d2-4d2d-8d2d-d2d2d2d2d2d2", boss = "d3d3d3d3-d3d3-4d3d-8d3d-d3d3d3d3d3d3";
  const start = new Date(Date.now() + 86400000).toISOString(), end = new Date(Date.now() + 86400000 + 5400000).toISOString();
  const seed = (extra: Row = {}) => {
    reset(user(owner));
    store.user_roles = [{ user_id: owner, role: "contractor" }, { user_id: stranger, role: "contractor" }, { user_id: boss, role: "admin" }];
    store.booking_appointment_types = [{ id: tid, contractor_id: cid, slug: "soumission-gratuite" }];
    store.smart_bookings = [{ id, contractor_id: cid, appointment_type_id: tid, source: "public_page", status: "pending", client_name: "Client Réel", client_phone: "514-555-0142",
      client_email: "client@example.test", client_address: "1 rue Synthétique", scheduled_start: start, scheduled_end: end, created_at: new Date().toISOString(), confirmed_at: null, cancelled_at: null, ...extra }];
  };
  signatureCompany = { id: cid, slug: "la-boite-a-outils", user_id: owner };
  const row = () => store.smart_bookings.find(r => r.id === id)!;
  const view = () => call({ action: "signature_pro_view", id });
  // Another signed-in contractor learns nothing, for an existing visit or an unknown one, and cannot confirm.
  seed(); currentUser = user(stranger);
  const missing = "c8c8c8c8-c8c8-4c8c-8c8c-c8c8c8c8c8c8";
  for (const r of [await view(), await call({ action: "signature_pro_view", id: missing }), await call({ action: "signature_confirm", id, confirm: true })]) {
    assertEquals([r.status, r.data], [403, { error: "not_authorized" }]);
  }
  assertEquals(row().status, "pending");
  // No session: refused before any read.
  currentUser = {};
  assertEquals((await view()).status, 401);
  assertEquals((await call({ action: "signature_confirm", id, confirm: true })).status, 401);
  // Owner: the view never mutates and never carries client details.
  currentUser = user(owner);
  const before = JSON.stringify(store.smart_bookings);
  const v = await view();
  assertEquals([v.status, v.data.status, v.data.can_confirm, v.data.is_test, v.data.start, v.data.end, v.data.company], [200, "pending", true, false, start, end, "La Boîte à Outils"]);
  assert(/^rdv-[0-9a-f]{32}@unpro\.ca$/.test(v.data.uid) && !v.data.uid.includes(id.slice(0, 8)));
  assert(!/Client|514|555|example|Synth/.test(JSON.stringify(v.data)) && !JSON.stringify(v.data).includes(id), "no client details, no raw id");
  assertEquals(JSON.stringify(store.smart_bookings), before);
  assertEquals((await call({ action: "signature_confirm", id })).status, 400, "explicit confirmation required");
  // Owner simulation: nothing changes, nobody is contacted.
  const sim = await call({ action: "signature_confirm", id, confirm: true, simulate: true });
  assertEquals([sim.data.simulated, row().status, twilioBodies.length, (store.signature_booking_confirmations ?? []).length], [true, "pending", 0, 0]);
  // Conflicts are still rechecked for the owner.
  store.booking_blackouts = [{ contractor_id: cid, start_at: start, end_at: end }];
  assertEquals((await call({ action: "signature_confirm", id, confirm: true })).data.reason, "blackout");
  store.booking_blackouts = [];
  // Real confirmation by the owner (two taps at once): one transition, one client SMS.
  const both = await Promise.all([call({ action: "signature_confirm", id, confirm: true }), call({ action: "signature_confirm", id, confirm: true })]);
  assertEquals(both.map(r => r.status).sort(), [200, 409]);
  assertEquals([row().status, twilioBodies.length, store.signature_booking_confirmations.length], ["confirmed", 1, 1]);
  assert(twilioBodies[0].includes("https://unpro.ca/rdv/confirmation#") && !twilioBodies[0].includes("rdv/entrepreneur"));
  assertEquals((store.admin_notifications.find(n => n.type === "signature_booking_confirmed")!.payload_json as Row).confirmed_as, "owner");
  // The same link reopened: still the confirmed visit, same calendar UID, no new send.
  const again = await view();
  assertEquals([again.data.status, again.data.can_confirm, again.data.uid, again.data.start, again.data.end], ["confirmed", false, v.data.uid, start, end]);
  assertEquals((await call({ action: "signature_confirm", id, confirm: true })).status, 409);
  assertEquals(twilioBodies.length, 1);
  // Admin sees the same visit through the same link.
  currentUser = user(boss);
  assertEquals((await view()).data.status, "confirmed");
  assertEquals((await call({ action: "signature_pro_view", id: missing })).status, 404);
  // Cancelled: shown as cancelled, never confirmable.
  seed({ status: "cancelled", cancelled_at: new Date().toISOString() });
  const gone = await view();
  assertEquals([gone.data.status, gone.data.can_confirm], ["cancelled", false]);
  assertEquals((await call({ action: "signature_confirm", id, confirm: true })).status, 409);
  // Joe Test: flagged, confirm always simulated, never written, never contacted.
  seed({ client_name: "Joe Test" });
  const t = await view();
  assertEquals([t.data.status, t.data.is_test, t.data.can_confirm], ["pending", true, true]);
  const tc = await call({ action: "signature_confirm", id, confirm: true });
  assertEquals([tc.data.simulated, row().status, twilioBodies.length, (await view()).data.status], [true, "pending", 0, "pending"]);
  assertEquals(foreignCalls, []);
  signatureCompany = null;
});

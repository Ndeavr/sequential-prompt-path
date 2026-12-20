// Synthetic end-to-end checks for the painting request handler. Every network call is intercepted:
// no real account, database row, SMS or email is ever created. Run: deno test --allow-env --allow-read --allow-net
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

type Row = Record<string, unknown>;
const BASE = "http://unpro.test";
const store: Record<string, Row[]> = {};
let twilioMode: "accept" | "refuse" | "network" = "accept";
let twilioBodies: string[] = [];
let foreignCalls: string[] = [];
let currentUser: Row = {};
const reset = (user: Row) => {
  for (const k of Object.keys(store)) delete store[k];
  store.system_settings = [{ key: "painting_request_sms_to", value: "+15145550199" }];
  store.phone_carrier_cache = [];
  twilioMode = "accept"; twilioBodies = []; foreignCalls = []; currentUser = user;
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
  if (url.hostname === "lookups.twilio.com") return reply({ valid: true, line_type_intelligence: { type: "mobile", carrier_name: "synthetic" } });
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
    if (table === "contractors") return reply([]);
    const found = rows.filter(match);
    return object ? (found.length === 1 ? reply(found[0]) : reply({ code: "PGRST116" }, 406)) : reply(found);
  }
  if (req.method === "POST") {
    const row = { ...(await req.json()) } as Row;
    if (row.id && rows.some(r => r.id === row.id)) return reply({ code: "23505", message: "duplicate key" }, 409);
    row.id ??= crypto.randomUUID(); row.created_at ??= new Date().toISOString();
    rows.push(row);
    return object ? reply(row, 201) : reply([row], 201);
  }
  if (req.method === "PATCH") { const patch = await req.json(); rows.filter(match).forEach(r => Object.assign(r, patch)); return reply([]); }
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

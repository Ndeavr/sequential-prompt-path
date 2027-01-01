/**
 * CLARA SMS V1 — behavioural tests of the staged router.
 * Everything here is in memory: fake storage, transport, calendar, Stripe proof and AI.
 * Nothing reaches the network, the database, Twilio, Google Calendar or Stripe.
 * Only the signature algorithm and the keyword classifier are the real production modules.
 */
import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { isValidTwilioSignature } from "../../supabase/functions/_shared/twilioSignature";
import { classifyInbound } from "../../supabase/functions/_shared/smsInbound";
import {
  MMS_MAX_BYTES, processTwilioInbound, readClaraSmsFlags, sanitizeAiReply, detectLang,
  type ClaraSmsDeps, type SmsConversation, type Audience,
} from "../../supabase/functions/_shared/claraSmsRouter";

const URL_ = "https://example.test/functions/v1/twilio-inbound";
const TOKEN = "test-only-signature-secret";
const LINE = "+15550000001";
const ALICE = "+15550001111";
const BOB = "+15550002222";
const ACTIVATION = "https://unpro.ca/entrepreneurs/activation-350";
let n = 0;
const sid = () => `SM${(++n).toString(16).padStart(32, "0")}`;

function sign(params: Record<string, string>, token = TOKEN) {
  const data = Object.keys(params).sort().reduce((a, k) => a + k + params[k], URL_);
  return createHmac("sha1", token).update(data).digest("base64");
}

function world(over: Partial<{ enabled: boolean; dryRun: boolean }> = {}) {
  const s = {
    inbound: new Set<string>(), outbound: new Map<string, { status: string; preview: string }>(),
    suppressed: new Set<string>(), startReviews: [] as string[], human: [] as { phone: string; reason: string }[],
    convs: new Map<string, SmsConversation>(), sent: [] as { to: string; body: string; key: string }[],
    links: new Map<string, { userId: string; role: Audience }>(), internal: new Set<string>(), outreach: new Set<string>(),
    slots: new Map<string, { id: string; label: string }[]>(), booked: [] as string[], cancelled: [] as string[],
    live: new Set<string>(), aiCalls: [] as { lang: string; audience: string; history: number; linkedContext: string | null }[],
    aiText: "Merci. Depuis quand observez-vous ce problème ?", aiThrows: false,
    media: null as null | { contentType: string; bytes: number }, kept: 0,
    transportResult: "sent" as "sent" | "failed" | "uncertain", handoff: true, webContext: new Map<string, string>(),
  };
  const deps: ClaraSmsDeps = {
    flags: { enabled: over.enabled ?? true, dryRun: over.dryRun ?? true },
    now: () => new Date("2027-01-01T15:00:00Z"),
    store: {
      claimInbound: async (id) => (s.inbound.has(id) ? false : (s.inbound.add(id), true)),
      isSuppressed: async (p) => s.suppressed.has(p),
      suppressEverywhere: async (p) => { s.suppressed.add(p); },
      queueStartReview: async (p) => { s.startReviews.push(p); },
      queueHuman: async (phone, reason) => { s.human.push({ phone, reason }); },
      loadConversation: async (k) => { const c = s.convs.get(k); return c ? structuredClone(c) : null; },
      saveConversation: async (c) => { s.convs.set(c.key, structuredClone(c)); },
      claimOutbound: async (k) => (s.outbound.has(k) ? false : (s.outbound.set(k, { status: "claimed", preview: "" }), true)),
      settleOutbound: async (k, status, preview) => { s.outbound.set(k, { status, preview }); },
    },
    crm: { isInternalTest: async (p) => s.internal.has(p), hasOutreachThread: async (p) => s.outreach.has(p) },
    identity: {
      verifiedLink: async (p) => s.links.get(p) ?? null,
      handoffLink: async (_p, _l, purpose) => (s.handoff ? `https://unpro.ca/h/fake-${purpose}` : null),
      linkedContext: async (u, a) => s.webContext.get(`${u}|${a}`) ?? null,
    },
    ai: { reply: async (i) => { s.aiCalls.push({ lang: i.lang, audience: i.audience, history: i.history.length, linkedContext: i.linkedContext }); if (s.aiThrows) throw new Error("ai down"); return s.aiText; } },
    calendar: {
      slots: async (u) => s.slots.get(u) ?? [],
      confirm: async (u, slot) => { if (!(s.slots.get(u) ?? []).some((x) => x.id === slot)) return false; s.booked.push(`${u}|${slot}`); return true; },
      cancel: async (u) => { s.cancelled.push(u); return true; },
    },
    activation: { link: () => ACTIVATION, liveVerified: async (u) => s.live.has(u) },
    media: { inspect: async () => s.media, keep: async () => { s.kept++; return true; } },
    transport: { send: async (to, body, key) => { s.sent.push({ to, body, key }); return s.transportResult; } },
  };
  const post = (from: string, body: string, extra: Record<string, string> = {}, opts: { sid?: string; signature?: string; method?: string; ctype?: string } = {}) => {
    const params = { MessageSid: opts.sid ?? sid(), From: from, To: LINE, Body: body, ...extra };
    return processTwilioInbound(
      { method: opts.method ?? "POST", contentType: opts.ctype ?? "application/x-www-form-urlencoded", signature: opts.signature ?? sign(params), params },
      { publicUrl: URL_, authToken: TOKEN, verify: isValidTwilioSignature, classify: classifyInbound }, deps,
    );
  };
  return { s, deps, post };
}

describe("Clara SMS V1 — signed webhook (fakes only)", () => {
  it("accepts a correctly signed message and answers in dry-run without any real send", async () => {
    const { s, post } = world();
    const r = await post(ALICE, "Bonjour, j'ai une fuite au toit");
    expect(r.http).toBe(200);
    expect(r.action).toBe("clara_reply");
    expect(r.outbound).toBe("dry_run");
    expect(s.sent).toHaveLength(0);
    expect([...s.outbound.values()][0]).toEqual({ status: "dry_run", preview: r.reply });
  });
  it("rejects a missing, forged or wrong-key signature before any side effect", async () => {
    const { s, post } = world();
    for (const signature of ["", "AAAA", sign({ MessageSid: "x" }, "other-secret")]) {
      const r = await post(ALICE, "STOP", {}, { signature });
      expect(r.http).toBe(403);
    }
    expect(s.suppressed.size + s.inbound.size + s.convs.size + s.outbound.size).toBe(0);
  });
  it("refuses other methods and content types", async () => {
    const { post } = world();
    expect((await post(ALICE, "allo", {}, { method: "GET" })).http).toBe(405);
    expect((await post(ALICE, "allo", {}, { ctype: "application/json" })).http).toBe(415);
  });
  it("ignores a provider replay and a concurrent duplicate: one turn, one outbound", async () => {
    const { s, post } = world({ dryRun: false });
    const id = sid();
    const [a, b] = await Promise.all([post(ALICE, "Bonjour", {}, { sid: id }), post(ALICE, "Bonjour", {}, { sid: id })]);
    const c = await post(ALICE, "Bonjour", {}, { sid: id });
    expect([a.action, b.action, c.action].filter((x) => x === "duplicate_ignored")).toHaveLength(2);
    expect(s.sent).toHaveLength(1);
    expect(s.convs.get(`${LINE}|${ALICE}`)!.turns).toHaveLength(2);
  });
});

describe("Clara SMS V1 — feature flag and outbound safety", () => {
  it("is off and in dry-run unless explicitly configured", () => {
    expect(readClaraSmsFlags(() => undefined)).toEqual({ enabled: false, dryRun: true });
    expect(readClaraSmsFlags((k) => (k === "CLARA_SMS_ENABLED" ? "1" : undefined))).toEqual({ enabled: false, dryRun: true });
    expect(readClaraSmsFlags(() => "true")).toEqual({ enabled: true, dryRun: true });
    expect(readClaraSmsFlags((k) => (k === "CLARA_SMS_ENABLED" ? "true" : "false"))).toEqual({ enabled: true, dryRun: false });
  });
  it("does nothing conversational while disabled, but still records STOP", async () => {
    const { s, post } = world({ enabled: false });
    const r = await post(ALICE, "Bonjour, j'ai besoin d'aide");
    expect(r.action).toBe("clara_sms_disabled");
    expect(s.convs.size + s.outbound.size + s.sent.length + s.aiCalls.length + s.inbound.size).toBe(0);
    await post(ALICE, "STOP");
    expect(s.suppressed.has(ALICE)).toBe(true);
  });
  it("never retries an uncertain provider result and flags it for review", async () => {
    const { s, post } = world({ dryRun: false });
    s.transportResult = "uncertain";
    const id = sid();
    expect((await post(ALICE, "Bonjour", {}, { sid: id })).outbound).toBe("needs_review");
    await post(ALICE, "Bonjour", {}, { sid: id });
    expect(s.sent).toHaveLength(1);
    expect(s.outbound.get(`clara-sms:${id}`)!.status).toBe("needs_review");
  });
});

describe("Clara SMS V1 — consent keywords", () => {
  it.each(["STOP", "stop", "ARRET", "Arrêt", "ARRÊTEZ", "DESABONNER", "Désabonner", "désabonnement", "UNSUBSCRIBE"])("suppresses globally on %s without replying", async (word) => {
    const { s, post } = world();
    const r = await post(ALICE, word);
    expect(r.action).toBe("opt_out_recorded");
    expect(r.reply).toBeNull();
    expect(s.suppressed.has(ALICE)).toBe(true);
    expect(s.outbound.size + s.sent.length).toBe(0);
  });
  it("honours the carrier opt-out flag and re-applies it on a retry", async () => {
    const { s, post } = world();
    const id = sid();
    await post(ALICE, "anything", { OptOutType: "STOP" }, { sid: id });
    s.suppressed.clear();
    await post(ALICE, "anything", { OptOutType: "STOP" }, { sid: id });
    expect(s.suppressed.has(ALICE)).toBe(true);
  });
  it("keeps a suppressed sender silent and never lifts suppression on START", async () => {
    const { s, post } = world({ dryRun: false });
    await post(ALICE, "STOP");
    const start = await post(ALICE, "START");
    expect(start.action).toBe("start_pending_review");
    expect(s.suppressed.has(ALICE)).toBe(true);
    expect(s.startReviews).toEqual([ALICE]);
    const later = await post(ALICE, "Bonjour, une question sur mon toit ?");
    expect(later.action).toBe("suppressed_no_reply");
    expect(s.sent).toHaveLength(0);
  });
  it("leaves HELP and auto-replies to the existing handler", async () => {
    const { s, post } = world();
    expect((await post(ALICE, "AIDE")).action).toBe("help_existing_handler");
    expect((await post(ALICE, "Réponse automatique : absent du bureau")).action).toBe("auto_reply_stored_only");
    expect(s.convs.size + s.outbound.size).toBe(0);
  });
});

describe("Clara SMS V1 — conversation, language and isolation", () => {
  it("holds a French multi-turn conversation and resumes with its history", async () => {
    const { s, post } = world();
    await post(ALICE, "Bonjour, j'ai une fuite au toit");
    await post(ALICE, "Depuis hier, dans le salon");
    const c = s.convs.get(`${LINE}|${ALICE}`)!;
    expect(c.lang).toBe("fr");
    expect(c.turns.map((t) => t.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(s.aiCalls.map((a) => a.history)).toEqual([1, 3]);
  });
  it("answers in English when the message is English and keeps a stated preference", async () => {
    const { s, post } = world();
    s.aiText = "Thanks. How long has this been happening?";
    await post(ALICE, "Hello, I need help with my roof");
    expect(s.aiCalls[0].lang).toBe("en");
    await post(ALICE, "En français svp");
    await post(ALICE, "ok roof");
    expect(s.aiCalls.at(-1)!.lang).toBe("fr");
    expect(detectLang("12345")).toBeNull();
  });
  it("keeps two phone numbers strictly separate", async () => {
    const { s, post } = world();
    await post(ALICE, "Bonjour, fuite au toit");
    await post(BOB, "Bonjour, ma thermopompe ne chauffe plus");
    expect(JSON.stringify(s.convs.get(`${LINE}|${BOB}`))).not.toContain("toit");
    expect(s.aiCalls[1].history).toBe(1);
  });
  it("never reads web Clara context for an unverified phone, and does for a verified one", async () => {
    const { s, post } = world();
    s.webContext.set("user-a|homeowner", "Projet web : isolation du grenier");
    await post(ALICE, "Bonjour, où en est mon projet ?");
    expect(s.aiCalls[0].linkedContext).toBeNull();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    await post(ALICE, "Et maintenant ?");
    expect(s.aiCalls[1].linkedContext).toBe("Projet web : isolation du grenier");
  });
  it("drops the stored thread when the verified owner of the number changes", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    await post(ALICE, "Bonjour, fuite au toit");
    s.links.set(ALICE, { userId: "user-b", role: "homeowner" });
    await post(ALICE, "Bonjour");
    expect(s.aiCalls[1].history).toBe(1);
  });
  it("does not hijack an outreach reply and never answers internal test numbers", async () => {
    const { s, post } = world({ dryRun: false });
    s.outreach.add(ALICE); s.internal.add(BOB);
    expect((await post(ALICE, "C'est quoi votre offre ?")).action).toBe("outreach_reply_human_queue");
    expect((await post(BOB, "Bonjour")).action).toBe("internal_test_excluded");
    expect(s.human).toEqual([{ phone: ALICE, reason: "outreach_reply" }]);
    expect(s.sent.length + s.convs.size + s.aiCalls.length).toBe(0);
  });
  it("blocks invented prices, slots, guarantees and links from the AI, and survives an AI failure", async () => {
    const { s, post } = world();
    for (const bad of ["Ça coûtera 4 500 $.", "Je vous propose mardi à 14h.", "Résultat garanti.", "Voir https://exemple.test"]) {
      expect(sanitizeAiReply(bad, "fr")).toBe("Je continue ici avec vous. Pouvez-vous préciser votre besoin en une phrase ?");
    }
    expect(sanitizeAiReply("x".repeat(900), "en").length).toBeLessThanOrEqual(300);
    s.aiThrows = true;
    const r = await post(ALICE, "Bonjour");
    expect(r.action).toBe("clara_fallback");
    expect(r.reply).toContain("Je continue ici avec vous.");
  });
  it("refuses codes and payment details by text and never stores them", async () => {
    const { s, post } = world();
    expect((await post(ALICE, "482913")).action).toBe("otp_refused");
    expect((await post(ALICE, "ma carte 4242 4242 4242 4242")).action).toBe("payment_data_refused");
    const stored = JSON.stringify(s.convs.get(`${LINE}|${ALICE}`));
    expect(stored).not.toMatch(/4242|482913/);
    expect(s.aiCalls).toHaveLength(0);
  });
});

describe("Clara SMS V1 — MMS", () => {
  it("keeps a small supported image through the private reader", async () => {
    const { s, post } = world();
    s.media = { contentType: "image/jpeg", bytes: 200_000 };
    const r = await post(ALICE, "", { NumMedia: "1", MediaUrl0: "https://provider.test/private/media" });
    expect(r.action).toBe("mms_received");
    expect(s.kept).toBe(1);
    expect(JSON.stringify([r, [...s.convs.values()], [...s.outbound.values()]])).not.toContain("provider.test");
  });
  it.each([
    ["too large", { contentType: "image/jpeg", bytes: MMS_MAX_BYTES + 1 }],
    ["wrong type", { contentType: "application/pdf", bytes: 1000 }],
    ["unreadable", null],
  ])("falls back to the secure upload link when the media is %s", async (_l, media) => {
    const { s, post } = world();
    s.media = media;
    const r = await post(ALICE, "", { NumMedia: "1" });
    expect(r.action).toBe("mms_upload_link");
    expect(r.reply).toContain("https://unpro.ca/h/fake-photo");
    expect(s.kept).toBe(0);
  });
  it("says no photo was received when no secure link is available", async () => {
    const { s, post } = world();
    s.handoff = false;
    const r = await post(ALICE, "", { NumMedia: "1" });
    expect(r.action).toBe("mms_not_received");
    expect(r.reply).toContain("Je n’ai pas reçu de photo");
  });
});

describe("Clara SMS V1 — booking", () => {
  it("sends an unverified sender to the secure handoff and never touches the calendar", async () => {
    const { s, post } = world();
    s.slots.set("user-a", [{ id: "slot-1", label: "créneau test" }]);
    const r = await post(ALICE, "Je veux un rendez-vous");
    expect(r.action).toBe("booking_needs_identity");
    expect(r.reply).toContain("https://unpro.ca/h/fake-booking");
    await post(ALICE, "oui");
    expect(s.booked).toHaveLength(0);
  });
  it("books only after a real availability check and an explicit OUI", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    s.slots.set("user-a", [{ id: "slot-1", label: "créneau test" }]);
    const ask = await post(ALICE, "Je veux un rendez-vous");
    expect(ask.action).toBe("booking_confirm_requested");
    expect(s.booked).toHaveLength(0);
    const yes = await post(ALICE, "OUI");
    expect(yes.action).toBe("booking_confirmed");
    expect(s.booked).toEqual(["user-a|slot-1"]);
    expect((await post(ALICE, "oui")).action).not.toBe("booking_confirmed");
    expect(s.booked).toHaveLength(1);
  });
  it("does not book when the answer is not a confirmation or the slot is gone", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    s.slots.set("user-a", [{ id: "slot-1", label: "créneau test" }]);
    await post(ALICE, "Je veux un rendez-vous");
    await post(ALICE, "peut-être plus tard");
    await post(ALICE, "oui");
    expect(s.booked).toHaveLength(0);
    await post(ALICE, "Je veux un rendez-vous");
    s.slots.set("user-a", []);
    expect((await post(ALICE, "oui")).action).toBe("booking_slot_gone");
  });
  it("falls back to a human when no availability exists, without inventing a slot", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    const r = await post(ALICE, "Avez-vous des disponibilités ?");
    expect(r.action).toBe("booking_no_match");
    expect(r.reply).not.toMatch(/\d/);
    expect(s.human).toEqual([{ phone: ALICE, reason: "no_availability" }]);
  });
  it("offers at most three real slots and books the numbered choice only", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    s.slots.set("user-a", ["a", "b", "c", "d"].map((x) => ({ id: `slot-${x}`, label: `créneau ${x}` })));
    const ask = await post(ALICE, "Je veux un rendez-vous");
    expect(ask.reply).toContain("1) créneau a 2) créneau b 3) créneau c");
    expect(ask.reply).not.toContain("créneau d");
    await post(ALICE, "oui");
    expect(s.booked).toHaveLength(0);
    await post(ALICE, "Je veux un rendez-vous");
    expect((await post(ALICE, "2")).action).toBe("booking_confirmed");
    expect(s.booked).toEqual(["user-a|slot-b"]);
  });
  it("stops after five questions for an unverified sender and requires the account step", async () => {
    const { s, post } = world();
    for (let i = 0; i < 5; i++) expect((await post(ALICE, `détail ${i} du toit`)).action).toBe("clara_reply");
    const r = await post(ALICE, "autre détail du toit");
    expect(r.action).toBe("account_required");
    expect(r.reply).toContain("https://unpro.ca/h/fake-account");
    expect(s.aiCalls).toHaveLength(5);
    expect(s.human).toEqual([{ phone: ALICE, reason: "question_limit" }]);
  });
  it("cancels only after explicit confirmation", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    expect((await post(ALICE, "Je dois annuler mon rendez-vous")).action).toBe("booking_cancel_confirm_requested");
    expect(s.cancelled).toHaveLength(0);
    expect((await post(ALICE, "Oui")).action).toBe("booking_cancelled");
    expect(s.cancelled).toEqual(["user-a"]);
  });
});

describe("Clara SMS V1 — contractor activation handoff", () => {
  it("asks one identifier, then sends only the official link with the exact terms", async () => {
    const { s, post } = world();
    const q = await post(ALICE, "Bonjour, je suis entrepreneur");
    expect(q.action).toBe("contractor_identify");
    expect((q.reply!.match(/\?/g) ?? []).length).toBe(1);
    const o = await post(ALICE, "Toitures Exemple inc.");
    expect(o.action).toBe("contractor_activation_link");
    expect(o.reply).toContain("350 $ CA + taxes applicables");
    expect(o.reply).toContain("12 mois de présence IA UNPRO");
    expect(o.reply).toContain("aucun volume garanti");
    expect(o.reply).toContain(ACTIVATION);
    expect(o.reply).not.toMatch(/gratuit|checkout\.stripe|profil est actif/i);
    expect(s.aiCalls).toHaveLength(0);
  });
  it("uses the English terms for an English contractor", async () => {
    const { post } = world();
    await post(ALICE, "Hello, I am a contractor and I need more jobs");
    const o = await post(ALICE, "Example Roofing");
    expect(o.reply).toContain("one-time payment of CAD 350 + applicable taxes");
    expect(o.reply).toContain("no guaranteed volume");
  });
  it("says a profile is active only with verified live payment proof", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "pro-a", role: "contractor" });
    await post(ALICE, "Je veux activer mon profil pour mon entreprise");
    s.convs.get(`${LINE}|${ALICE}`)!.stage = "contractor_identify";
    expect((await post(ALICE, "Toitures Exemple")).action).toBe("contractor_activation_link");
    s.live.add("pro-a");
    s.convs.get(`${LINE}|${ALICE}`)!.stage = "contractor_identify";
    expect((await post(ALICE, "Toitures Exemple")).action).toBe("contractor_already_active");
  });
  it("never moves a verified homeowner into the contractor path", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    await post(ALICE, "je suis entrepreneur");
    expect(s.aiCalls[0].audience).toBe("homeowner");
  });
});

describe("Clara SMS V1 — wiring guarantees", () => {
  it("runs last in the signed webhook, behind the flag, on the public line only, with a pure router", () => {
    const hook = readFileSync("supabase/functions/twilio-inbound/index.ts", "utf8");
    const clara = hook.indexOf("if (claraFlags?.enabled && (!claraFlags.dryRun || isClaraSmsTestSender(from");
    expect(hook).toContain("normalizeE164(to) === CLARA_SMS_LINE");
    expect(clara).toBeGreaterThan(hook.indexOf("isValidTwilioSignature(publicUrl"));
    expect(clara).toBeGreaterThan(hook.indexOf('if (intent === "stop") await suppress();'));
    expect(clara).toBeGreaterThan(hook.indexOf('pipeline_status: "replied"'));
    expect(hook).toContain('["question", "positive", "general"].includes(intent)');
    expect(existsSync("supabase/functions/_shared/claraSmsRouter.ts")).toBe(true);
    const src = readFileSync("supabase/functions/_shared/claraSmsRouter.ts", "utf8");
    expect(src).not.toMatch(/\bfetch\(|Deno\.|createClient|process\.env/);
  });
});

describe("Clara SMS V1 — entry keywords (targeted)", () => {
  it.each(["RÉNO", "reno", "RéNo!", "renovate", "homeowner"])("routes %s to homeowner without retaining contractor intake", async (word) => {
    const { s, post } = world();
    await post(ALICE, "PRO");
    expect((await post(ALICE, word)).action).toBe("clara_reply");
    expect(s.aiCalls.at(-1)!.audience).toBe("homeowner");
    expect(s.convs.get(`${LINE}|${ALICE}`)!.facts.declared_business).toBeUndefined();
    expect(s.sent).toHaveLength(0);
  });
  it.each(["PRO", "pro", "contractor"])("routes %s to the existing contractor question", async (word) => {
    const { post } = world();
    expect((await post(ALICE, word)).action).toBe("contractor_identify");
  });
  it.each(["RDV", "appointment", "booking"])("requires identity for %s without booking", async (word) => {
    const { s, post } = world();
    expect((await post(ALICE, word)).action).toBe("booking_needs_identity");
    expect(s.booked).toHaveLength(0);
  });
  it.each(["CLARA", "chat"])("resumes free conversation on %s, not company identification", async (word) => {
    const { s, post } = world();
    await post(ALICE, "PRO");
    expect((await post(ALICE, word)).action).toBe("clara_reply");
    expect(s.aiCalls.at(-1)!.history).toBe(3);
    expect(s.convs.get(`${LINE}|${ALICE}`)!.facts.declared_business).toBeUndefined();
  });
  it("keeps verified role and English free-text behavior", async () => {
    const { s, post } = world();
    s.links.set(ALICE, { userId: "user-a", role: "homeowner" });
    expect((await post(ALICE, "PRO")).action).toBe("clara_reply");
    await post(ALICE, "Hello, I need help with my roof");
    expect(s.aiCalls.at(-1)!).toMatchObject({ lang: "en", audience: "homeowner" });
  });
  it("leaves STOP/START/HELP, carrier STOP, OTP, outreach and disabled routing ahead of entry words", async () => {
    const { s, post } = world();
    expect((await post(ALICE, "RÉNO", { OptOutType: "STOP" })).action).toBe("opt_out_recorded");
    expect((await post(ALICE, "START")).action).toBe("start_pending_review");
    expect((await post(ALICE, "HELP")).action).toBe("help_existing_handler");
    expect((await post(ALICE, "CLARA")).action).toBe("suppressed_no_reply");
    expect((await post(BOB, "482913")).action).toBe("otp_refused");
    s.outreach.add("+15550003333");
    expect((await post("+15550003333", "PRO")).action).toBe("outreach_reply_human_queue");
    expect((await world({ enabled: false }).post(BOB, "RÉNO")).action).toBe("clara_sms_disabled");
    expect(s.sent).toHaveLength(0);
  });
});


import { SERVICES, SMS_PHONE, smsHref } from "../features/soumissionxsms/campaign";
import { campaignService } from "../../supabase/functions/_shared/claraSmsRouter";
describe("Soumission X SMS — all campaign keywords and safety", () => {
  it.each(SERVICES)("recognizes both advertised keywords for $id", async (service) => {
    for (const lang of ["fr", "en"] as const) {
      const { s, post } = world();
      const keyword = service[lang][2];
      expect(campaignService(keyword)?.id).toBe(service.id);
      expect(smsHref(keyword,false)).toBe("sms:" + SMS_PHONE + "?body=" + encodeURIComponent(keyword));
      expect(smsHref(keyword,true)).toBe("sms:" + SMS_PHONE + "&body=" + encodeURIComponent(keyword));
      const response = await post(ALICE, keyword);
      expect(response.action).toBe("campaign_service_qualified");
      expect(response.outbound).toBe("dry_run");
      expect(s.convs.get(`${LINE}|${ALICE}`)?.facts.requested_service).toBe(service.id);
      expect(s.convs.get(`${LINE}|${ALICE}`)?.lang).toBe(lang);
      expect(s.sent).toHaveLength(0);
      expect(s.booked).toHaveLength(0);
    }
  });
  it("accepts accentless words and does not claim normal prose or STOP", () => {
    expect(campaignService("electricite")?.id).toBe("electrical");
    expect(campaignService("gouttieres")?.id).toBe("gutters");
    expect(campaignService("STOP")).toBeNull();
    expect(campaignService("I need plumbing tomorrow")).toBeNull();
  });
  it("preserves opt-out, verified contractor role, outreach and dry-run", async () => {
    const { s, post } = world();
    await post(ALICE, "ISO", { OptOutType: "STOP" });
    expect(s.suppressed.has(ALICE)).toBe(true);
    s.links.set(BOB, { userId: "p", role: "contractor" });
    expect((await post(BOB, "PLOMBERIE")).action).toBe("clara_reply");
    expect(s.convs.get(`${LINE}|${BOB}`)?.audience).toBe("contractor");
    s.outreach.add("+15550003333");
    expect((await post("+15550003333", "ISO")).action).toBe("outreach_reply_human_queue");
    expect(s.sent).toHaveLength(0);
  });
});

// @vitest-environment node
/** Clara SMS adapters — fakes only (in-memory database, fake fetch). No network, no SMS, no real record. */
import { describe, expect, it } from "vitest";
import { routeClaraSms } from "../../supabase/functions/_shared/claraSmsRouter";
import { buildClaraSmsDeps, CLARA_SMS_LINE, isClaraSmsTestSender, isTwilioMediaRedirect, isTwilioMediaUrl, readTwilioMedia, sniffImage } from "../../supabase/functions/_shared/claraSmsAdapters";

const AC = "AC" + "a".repeat(32);
const SID = "SM" + "b".repeat(32);
const MEDIA = `https://api.twilio.com/2010-04-01/Accounts/${AC}/Messages/MM${"c".repeat(32)}/Media/ME${"d".repeat(32)}`;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

function fakeDb(seed: Record<string, Record<string, unknown>[]> = {}) {
  const tables: Record<string, Record<string, unknown>[]> = { sms_opt_outs: [], outreach_suppressions: [], funnel_internal_actors: [], sms_messages: [], clara_sms_conversations: [], clara_sms_outbound_claims: [], ...seed };
  const uploads: { path: string; type: string }[] = [];
  const from = (name: string) => {
    let rows = [...tables[name]];
    const q: Record<string, unknown> = {
      select: () => q, limit: () => q,
      eq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] === v); return q; },
      not: () => { rows = rows.filter((r) => r.phone != null); return q; },
      ilike: (k: string, v: string) => { rows = rows.filter((r) => String(r[k]).endsWith(v.replace("%", ""))); return q; },
      maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
      insert: (row: Record<string, unknown>) => {
        if (name === "clara_sms_outbound_claims" && tables[name].some((r) => r.idempotency_key === row.idempotency_key)) return Promise.resolve({ error: { code: "23505" } });
        tables[name].push({ ...row }); return Promise.resolve({ error: null });
      },
      upsert: (row: Record<string, unknown>) => {
        const i = tables[name].findIndex((r) => r.line_e164 === row.line_e164 && r.phone_e164 === row.phone_e164);
        const saved = { id: "conv-1", ...row };
        if (i >= 0) tables[name][i] = saved; else tables[name].push(saved);
        return { select: () => ({ maybeSingle: () => Promise.resolve({ data: { id: "conv-1" }, error: null }) }) };
      },
      update: (patch: Record<string, unknown>) => ({ eq: (k: string, v: unknown) => { tables[name].filter((r) => r[k] === v).forEach((r) => Object.assign(r, patch)); return Promise.resolve({ error: null }); } }),
    };
    return q;
  };
  return { tables, uploads, sb: { from, storage: { from: () => ({ upload: (path: string, _b: Uint8Array, o: { contentType: string }) => { uploads.push({ path, type: o.contentType }); return Promise.resolve({ error: null }); } }) } } };
}

function wire(opts: { dryRun?: boolean; knownProspect?: boolean; qa?: boolean; params?: Record<string, string>; fetchImpl?: (u: string, i?: Record<string, unknown>) => Promise<Response>; seed?: Record<string, Record<string, unknown>[]> } = {}) {
  const db = fakeDb(opts.seed);
  const calls: string[] = [];
  const fetchImpl = opts.fetchImpl ?? ((u: string) => { calls.push(u); return Promise.resolve(new Response(JSON.stringify({ status: "qualifying", next_question: { q: "Quel est le problème à régler ?", field: "problem_category" } }))); });
  const params = { MessageSid: SID, AccountSid: AC, From: "+15145550142", To: CLARA_SMS_LINE, ...opts.params };
  const built = buildClaraSmsDeps({ sb: db.sb, flags: { enabled: true, dryRun: opts.dryRun ?? true }, params, knownProspect: !!opts.knownProspect, qaSimulation: opts.qa, authToken: "tok", functionsUrl: "https://x.test/functions/v1", anonKey: "anon", fetchImpl });
  const run = (body: string, numMedia = 0) => routeClaraSms({ sid: SID, from: params.From, to: CLARA_SMS_LINE, body, numMedia, intent: "general" }, built.deps);
  return { ...db, ...built, calls, run };
}

describe("Clara SMS adapters", () => {
  it("QA simulation: an allowlisted tester who is also in the CRM converses in dry-run only, nothing sent", async () => {
    const seed = { sms_messages: [{ id: "o1", direction: "outbound", phone_number: "+15145550142" }] };
    for (const [body, expected] of [["Reno", "Bonjour !"], ["réno", "Bonjour !"], ["Whats?", "Bonjour !"], ["I need help with my roof", "Hello!"], ["J'ai une fuite au sous-sol", "Bonjour !"]] as const) {
      const w = wire({ qa: true, seed });
      const r = await w.run(body);
      expect(r.outbound, body).toBe("dry_run");
      expect(r.reply ?? "", body).toContain(expected);
      expect(w.twimlReply()).toBeNull();
      expect(w.calls).toHaveLength(0);
    }
    // The bypass dies with dry-run and never applies to a non-QA sender.
    expect((await wire({ qa: true, dryRun: false, knownProspect: true }).run("Reno")).action).toBe("outreach_reply_human_queue");
    expect((await wire({ seed }).run("Reno")).action).toBe("outreach_reply_human_queue");
  });
  it("simulation isolation: only owner-listed test senders, empty list admits nobody", () => {
    const env = (v: Record<string, string>) => (n: string) => v[n];
    expect(isClaraSmsTestSender("+15145550142", env({}))).toBe(false);
    expect(isClaraSmsTestSender("+15145550142", env({ CLARA_SMS_TEST_SENDERS: "+1 (514) 555-0142, +14385550199" }))).toBe(true);
    expect(isClaraSmsTestSender("+14385550199", env({ ADMIN_TEST_PHONE: "438-555-0199" }))).toBe(true);
    expect(isClaraSmsTestSender("+15145550143", env({ ADMIN_SMS_ALLOWLIST: "+15145550142" }))).toBe(false);
    expect(isClaraSmsTestSender("", env({ ADMIN_SMS_ALLOWLIST: "" }))).toBe(false);
  });
  it("simulation: English free text and PRO never call the Clara engine and send nothing", async () => {
    const en = wire();
    const r = await en.run("Hello, my roof is leaking, can you help me?");
    expect(r.outbound).toBe("dry_run");
    expect(en.calls).toEqual([]);
    expect(en.twimlReply()).toBeNull();
    const pro = wire();
    const p = await pro.run("PRO");
    expect(p.outbound).toBe("dry_run");
    expect(pro.calls).toEqual([]);
    expect(pro.twimlReply()).toBeNull();
  });
  it("dry-run: records the canonical Clara question as evidence and puts nothing in the reply", async () => {
    const w = wire();
    const r = await w.run("RÉNO");
    expect(r).toMatchObject({ action: "clara_reply", outbound: "dry_run", reply: "Bonjour ! Que voulez-vous améliorer, rénover ou réparer ?" });
    expect(w.twimlReply()).toBeNull();
    expect(w.calls).toEqual([]); // simulation never opens a real Clara session
    expect(w.tables.clara_sms_outbound_claims[0]).toMatchObject({ idempotency_key: `clara-sms:${SID}`, status: "dry_run", conversation_id: "conv-1" });
  });

  it("live mode: exactly one reply per inbound SID, a replay sends nothing", async () => {
    const w = wire({ dryRun: false });
    expect((await w.run("ma toiture coule")).outbound).toBe("sent");
    expect(w.twimlReply()).toBe("Quel est le problème à régler ?");
    const again = wire({ dryRun: false, seed: { clara_sms_outbound_claims: w.tables.clara_sms_outbound_claims } });
    expect((await again.run("ma toiture coule")).outbound).toBe("skipped_duplicate");
    expect(again.twimlReply()).toBeNull();
  });

  it("never answers a known prospect, an outreach thread, a suppressed number or an internal test number", async () => {
    expect((await wire({ knownProspect: true }).run("bonjour")).action).toBe("outreach_reply_human_queue");
    expect((await wire({ seed: { sms_messages: [{ direction: "outbound", phone_number: "+15145550142" }] } }).run("bonjour")).action).toBe("outreach_reply_human_queue");
    expect((await wire({ seed: { sms_opt_outs: [{ normalized_phone: "5145550142" }] } }).run("bonjour")).action).toBe("suppressed_no_reply");
    expect((await wire({ params: { From: "+15144470101" } }).run("bonjour")).action).toBe("internal_test_excluded");
    expect((await wire({ seed: { funnel_internal_actors: [{ phone: "(514) 555-0142", is_active: true }] } }).run("bonjour")).action).toBe("internal_test_excluded");
  });

  it("unverified sender: booking goes to sign-in, contractor gets the official link, no Clara homeowner turn", async () => {
    const w = wire();
    const b = await w.run("RDV");
    expect(b.action).toBe("booking_needs_identity");
    expect(b.reply).toContain("unpro.ca");
    const c = wire();
    expect((await c.run("PRO")).action).toBe("contractor_identify");
    const offer = await c.run("Toitures Exemple inc.");
    expect(offer.action).toBe("contractor_activation_link");
    expect(offer.reply).toContain("https://unpro.ca/entrepreneurs/activation-350");
    expect(c.calls).toEqual([]);
  });

  it("Clara turn failure falls back without inventing an answer", async () => {
    const w = wire({ dryRun: false, fetchImpl: () => Promise.resolve(new Response("x", { status: 500 })) });
    expect((await w.run("ma toiture coule")).action).toBe("clara_fallback");
  });

  it("MMS: authenticated allow-listed fetch, real type check, private storage; credential never follows the redirect", async () => {
    const seen: { url: string; auth: boolean }[] = [];
    const fetchImpl = (u: string, i?: Record<string, unknown>) => {
      seen.push({ url: u, auth: !!(i?.headers as Record<string, string> | undefined)?.Authorization });
      return Promise.resolve(u === MEDIA
        ? new Response(null, { status: 307, headers: { location: "https://mms.twiliocdn.com/AC/x" } })
        : new Response(JPEG, { headers: { "content-type": "text/plain" } }));
    };
    const w = wire({ params: { MediaUrl0: MEDIA, MediaContentType0: "image/jpeg" }, fetchImpl });
    expect((await w.run("", 1)).action).toBe("mms_received");
    expect(seen).toEqual([{ url: MEDIA, auth: true }, { url: "https://mms.twiliocdn.com/AC/x", auth: false }]);
    expect(w.uploads).toHaveLength(1);
    expect(w.uploads[0].type).toBe("image/jpeg");
    expect(w.uploads[0].path).not.toContain("5145550142");
  });

  it("MMS: refuses foreign hosts, foreign redirects, non-images and oversized files, then says no photo was received", async () => {
    const ok = () => Promise.resolve(new Response(JPEG));
    expect(await readTwilioMedia("https://evil.example/2010-04-01/Accounts/x/Messages/y/Media/z", AC, "tok", ok)).toBeNull();
    expect(await readTwilioMedia(MEDIA.replace(AC, "AC" + "f".repeat(32)), AC, "tok", ok)).toBeNull();
    expect(await readTwilioMedia(MEDIA, AC, "tok", () => Promise.resolve(new Response(null, { status: 302, headers: { location: "https://evil.example/x" } })))).toBeNull();
    expect(await readTwilioMedia(MEDIA, AC, "tok", () => Promise.resolve(new Response(new TextEncoder().encode("<html>not an image</html>"), { headers: { "content-type": "image/jpeg" } })))).toBeNull();
    expect(await readTwilioMedia(MEDIA, AC, "tok", () => Promise.resolve(new Response(JPEG, { headers: { "content-length": String(6 * 1024 * 1024) } })))).toBeNull();
    expect(isTwilioMediaUrl(MEDIA, AC)).toBe(true);
    expect(isTwilioMediaRedirect("http://mms.twiliocdn.com/x")).toBe(false);
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("image/png");
    const w = wire({ params: { MediaUrl0: "https://evil.example/a.jpg" }, fetchImpl: ok });
    const r = await w.run("", 1);
    expect(r.action).toBe("mms_not_received");
    expect(w.uploads).toHaveLength(0);
  });
});

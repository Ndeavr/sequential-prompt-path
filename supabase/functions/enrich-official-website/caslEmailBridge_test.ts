import { evaluateFirstPartyEmail, PINNED_TRANSPORT } from "./caslFirstParty.ts";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}
function fixture(mode: "valid" | "different_page" | "refusal" | "challenge" | "partial_http" = "valid") {
  const source = "https://painting-fixture.example.com/contact";
  const email = "info@painting-fixture.example.com";
  const e = {
    id: "00000000-0000-4000-8000-000000000001",
    contractor_prospect_id: "00000000-0000-4000-8000-000000000002",
    destination_type: "email", destination_normalized: email,
    source_type: "company_website", source_url: source,
    business_relevance_explanation: "Relevant professional painting appointment service for this business.",
  };
  const prospect = { business_name: "Acme Painting", website_url: "https://painting-fixture.example.com", trade: "painting" };
  const calls: any[] = [];
  let writes = 0;
  const sb = {
    from(table: string) {
      const query = {
        select() { return query; }, eq() { return query; },
        maybeSingle: async () => ({ data: table === "casl_consent_evidence" ? e : prospect, error: null }),
        insert: async () => { writes++; return { error: null }; },
      };
      return query;
    },
    rpc: async (name: string, args: unknown) => { calls.push({ name, args }); return { data: { decision: "hold" }, error: null }; },
  };
  const fetch = (async (raw: string) => {
    const path = new URL(raw).pathname;
    if (path === "/robots.txt") return new Response("User-agent: *\nAllow: /\n", { headers: { "content-type": "text/plain" } });
    const links = '<a href="/contact">Contact</a> <a href="/privacy">Privacy policy</a>';
    const visible = path === "/contact" && mode !== "different_page" || path === "/privacy" && mode === "different_page";
    const restriction = mode === "refusal" && path === "/privacy" ? "No unsolicited commercial solicitation." : "";
    const html = mode === "challenge" && path === "/contact" ? "<title>Just a moment</title>" : "<h1>Acme Painting</h1>" + links + (visible ? email : "") + restriction;
    return new Response(html, { status: mode === "partial_http" && path === "/contact" ? 206 : 200, headers: { "content-type": "text/html" } });
  }) as typeof globalThis.fetch;
  Object.defineProperty(fetch, PINNED_TRANSPORT, { value: true });
  return { e, sb, calls, writes: () => writes, io: { fetch, resolve: async () => ["93.184.216.34"] } };
}
Deno.test("email bridge sends only real first-party observation to existing evaluator", async () => {
  const f = fixture();
  await evaluateFirstPartyEmail(f.sb, f.e.id, "entry350-hiver-2026", f.io, true);
  assert(f.calls.length === 1 && f.calls[0].name === "casl_machine_evaluate", "wrong evaluator");
  const a = f.calls[0].args;
  assert(a.p_dry_run === true && f.writes() === 0, "dry run wrote data");
  const c = a.p_capture;
  assert(c.destination_visible === true && c.extract.includes(f.e.destination_normalized), "missing actual address");
  assert(c.final_url === f.e.source_url && c.http_status === 200, "missing actual source");
  assert(/^[0-9a-f]{64}$/.test(c.page_sha256), "missing hash");
  assert(c.refusal_found === false && c.challenge_detected === false && c.crawl_error === null, "unexpected incomplete observation");
});
for (const mode of ["different_page", "refusal", "challenge", "partial_http"] as const) {
  Deno.test("email bridge fails closed: " + mode, async () => {
    const f = fixture(mode);
    await evaluateFirstPartyEmail(f.sb, f.e.id, "entry350-hiver-2026", f.io, true);
    assert(f.calls.length === 1, "missing evaluation");
    const c = f.calls[0].args.p_capture;
    assert(c.crawl_error !== null, "incomplete source marked complete");
    if (mode === "refusal") assert(c.refusal_found === true, "refusal not forwarded");
    if (mode === "challenge") assert(c.challenge_detected === true, "challenge not forwarded");
  });
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handoff, listProperties, recommend, startUrl, type Project } from "./consumer.ts";
import { validateRenoPreview } from "../../functions/_shared/renoMatchPreview.ts";

const owner = "11111111-1111-4111-8111-111111111111";
const prop = "22222222-2222-4222-8222-222222222222";
const input: Project = { property_id: prop, category: "peinture", service: "peinture", problem: "murs intérieurs", timing: "dans un mois", language: "fr", paintingLocation: "interieur" };
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const config = (request: typeof fetch) => ({ base: "https://backend.example/", key: "synthetic-key", token: "synthetic-token", request });
const never: typeof fetch = async () => { throw Error("Unexpected fetch"); };

test("handoff is a fixed official route and never confirms a booking", () => {
  assert.equal(handoff("en", "continue").continue_url, startUrl);
  assert.equal(handoff("fr", "continue").booking_confirmed, false);
  assert.equal(new URL(startUrl).origin, "https://unpro.ca");
});
test("no property or incomplete project does not call backend", async () => {
  assert.equal((await recommend(config(never), { ...input, property_id: undefined })).status, "property_required");
  assert.equal((await recommend(config(never), { ...input, paintingLocation: undefined })).status, "qualification_required");
  assert.equal((await recommend(config(never), { ...input, category: "isolation", insulation_zone: "attic" })).status, "qualification_required");
});
test("one match uses owner-token preview only; no lead fields, score, internal data or false availability", async () => {
  const out = await recommend(config(async (url, options) => {
    assert.equal(String(url), "https://backend.example/functions/v1/match-lead");
    assert.equal(options?.redirect, "error");
    assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer synthetic-token");
    const body = JSON.parse(String(options?.body));
    assert.equal(body.action, "mcp_reno_preview");
    assert.equal(body.propertyId, prop);
    assert.equal("leadId" in body, false);
    assert.equal("consent" in body, false);
    assert.equal("address" in body.project_context, false);
    return response({ ok: true, preview: true, external_geocode: false, matches_count: 1, match: { name: "Pro de test", slug: "pro-de-test", score: 99, private: "hidden" }, question: null });
  }), input);
  assert.equal(out.status, "eligible_preview");
  assert.deepEqual(out.contractor, { name: "Pro de test", profile_url: "https://unpro.ca/entrepreneur/pro-de-test" });
  assert.equal(out.availability_confirmed, false);
  assert.equal(out.booking_confirmed, false);
  assert.ok(!JSON.stringify(out).includes("hidden"));
});
test("no candidate and financing question are distinct states", async () => {
  const none = await recommend(config(async () => response({ ok: true, preview: true, external_geocode: false, matches: [], matches_count: 0 })), input);
  assert.equal(none.status, "no_confirmed_match");
  const question = await recommend(config(async () => response({ ok: true, preview: true, external_geocode: false, question: "financing", match: null, matches_count: 0 })), input);
  assert.equal(question.status, "qualification_required");
  assert.equal(question.question, "financing");
  assert.equal(question.booking_confirmed, false);
});
test("403, old backend, malformed response, multiple candidates and malicious slug fail closed", async () => {
  const candidate = { name: "Test", slug: "test" };
  for (const payload of [
    { ok: true, preview: true, match: candidate, matches_count: 1 },
    { ok: true, preview: true, external_geocode: true, match: candidate, matches_count: 1 },
    { ok: true, preview: true, external_geocode: false, match: candidate, matches_count: 2 },
    { ok: true, preview: true, external_geocode: false, match: { ...candidate, slug: "../../bad" }, matches_count: 1 },
  ]) await assert.rejects(recommend(config(async () => response(payload)), input));
  await assert.rejects(recommend(config(async () => response({}, 403)), input));
  await assert.rejects(recommend(config(async () => response({}, 200)), input));
});
test("property selection requires explicit consent, verifies owner, returns only id and city", async () => {
  assert.equal((await listProperties(config(never), false)).status, "consent_required");
  let requested = 0;
  const out = await listProperties(config(async (raw, opts) => {
    requested++;
    const url = new URL(String(raw));
    assert.equal(opts?.redirect, "error");
    if (requested === 1) {
      assert.equal(url.pathname, "/auth/v1/user");
      return response({ id: owner });
    }
    assert.equal(url.pathname, "/rest/v1/properties");
    assert.equal(url.searchParams.get("user_id"), "eq." + owner);
    assert.equal(url.searchParams.get("is_active"), "eq.true");
    assert.equal(url.searchParams.get("select"), "id,city");
    return response([{ id: prop, city: "Laval", address: "secret address", email: "secret email" }]);
  }), true);
  assert.equal(requested, 2);
  assert.deepEqual(out.properties, [{ property_id: prop, city: "Laval" }]);
});
test("missing authorization, invalid owner id and wrong backend protocol fail closed", async () => {
  await assert.rejects(listProperties({ ...config(never), token: "" }, true));
  await assert.rejects(listProperties(config(async () => response({ id: "not-an-id" })), true));
  await assert.rejects(listProperties({ ...config(never), base: "http://backend.example" }, true));
});
test("new canonical preview action validates ownership identifier and preserves legacy preview contract", () => {
  const body = { propertyId: prop, category: "peinture", project_context: { paintingLocation: "interieur", language: "fr" } };
  assert.deepEqual(validateRenoPreview({ ...body, action: "mcp_reno_preview" }), validateRenoPreview({ ...body, action: "reno_preview" }));
  assert.throws(() => validateRenoPreview({ ...body, propertyId: "bad", action: "mcp_reno_preview" }));
  assert.equal(validateRenoPreview({ ...body, action: "unknown" }), null);
});
test("canonical handler gates external geocoding for public preview and uses owner-scoped property read", () => {
  const source = readFileSync(new URL("../../functions/match-lead/index.ts", import.meta.url), "utf8");
  assert.match(source, /body\.action === "mcp_reno_preview"/);
  assert.match(source, /if \(!mcpPreview && atticPreview/);
  assert.match(source, /if \(!mcpPreview && needsDetail && addr\)/);
  assert.match(source, /\.eq\("id", renoPreview\.propertyId\)\.eq\("user_id", callerId\)\.eq\("is_active", true\)/);
  assert.match(source, /const previewProof = mcpPreview \? \{ external_geocode: false \}/);
});
test("public MCP definition has only four public tools, no admin or payment writes", () => {
  const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
  assert.match(source, /tools: \[start, properties, match, join\]/);
  assert.match(source, /UNPRO_PUBLIC_MCP_RELEASED/);
  assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY|outreach-quota-status|claim_email_send|create_booking|stripe/);
  assert.match(source, /if \(!released && !qa\) throw Error\("not_released"\)/);
  assert.match(source, /UNPRO_PUBLIC_MCP_QA_USER_IDS"\)\.includes\(user\) && list\("UNPRO_PUBLIC_MCP_QA_CLIENT_IDS"\)\.includes\(client\)/);
  assert.match(source, /if \(origin && !list\("UNPRO_PUBLIC_MCP_ALLOWED_ORIGINS"\)\.includes\(origin\)\)/);
  assert.equal((source.match(/if \(limited\(ctx\)\)/g) || []).length, 2);
});

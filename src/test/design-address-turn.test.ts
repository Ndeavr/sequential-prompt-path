import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { resolveDesignAddress } from "../../supabase/functions/_shared/designAddress";
import { qualificationQuestionLanguage } from "../../supabase/functions/_shared/qualificationLanguage";

function harness(language: "fr" | "en" = "fr") {
  let handler: ((req: Request) => Promise<Response>) | undefined;
  const state = { id: "session", user_id: "owner", score: 10, graph: {
    homeowner: { user_id: "owner", language }, property: { address: null, city: null, postal_code: null, property_id: null, type: "house", confirmed: false },
    problem: { category: "renovation-generale", sub_type: "painting", description: "Painting" }, urgency: "30d", budget: "15-50k",
    quotes: { received: false, count: 0, uploaded_ids: [] }, photos: { requested: true, uploaded_ids: ["before", "after"] }, compatibility: {}, project_context: {}, score: 10, missing_dimensions: [], ready_for_match: false, matching_confidence: null,
  } };
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    expect(url).toContain("/create-project-unified");
    const payload = JSON.parse(String(options.body));
    expect(payload.address_confirmation).toMatchObject({ provenance: "manual", latitude: null, longitude: null, geocode_status: "pending" });
    return new Response(JSON.stringify({ projectId: "project", leadId: "lead", hasMatches: false }));
  });
  const db = { auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) }, from(table: string) {
    const q: any = {}; for (const m of ["select", "eq", "insert"]) q[m] = () => q;
    q.update = (data: any) => { if (table === "alex_qualification_sessions") Object.assign(state, data); return q; };
    q.maybeSingle = async () => ({ data: table === "alex_qualification_sessions" ? state : null, error: null });
    q.then = (resolve: any) => Promise.resolve({ data: null, error: null }).then(resolve);
    return q;
  } };
  const source = readFileSync("supabase/functions/alex-qualify-turn/index.ts", "utf8").replace(/^import .*;\n/gm, "");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText, {
    Deno: { env: { get: () => "synthetic" }, serve: (fn: typeof handler) => { handler = fn; } }, createClient: () => db,
    resolveDesignAddress, qualificationQuestionLanguage, loadOwnedDesignBrief: async () => ({ before_file_id: "before", after_file_id: "after", description: "Painting" }),
    captureInsulationTurn: () => ({}), sanitizeInsulationContext: () => ({}), nextInsulationQuestion: () => null, isPostFireSuspended: () => false,
    Request, Response, console, fetch, CLARA_EXTRACTION_MODEL: "unused",
  });
  return { state, fetch, run: async (address?: unknown) => {
    if (!handler) throw new Error("Missing handler");
    const response = await handler(new Request("https://example.test/turn", { method: "POST", headers: { Authorization: "Bearer synthetic" }, body: JSON.stringify({ session_token: "session", language, user_message: address ? "Use this address" : undefined, design_context: { description: "Painting" }, address_confirmation: address }) }));
    return response.json();
  } };
}

describe("existing design qualification turn", () => {
  it.each(["fr", "en"] as const)("accepts manual confirmation and resumes the existing photos/dossier in %s", async lang => {
    const h = harness(lang);
    const response = await h.run({ address: "123 rue Exemple", city: "Montréal", provenance: "manual" });
    expect(response.project_id).toBe("project");
    expect(h.state.graph.property.confirmed).toBe(true);
    expect(h.state.graph.photos.uploaded_ids).toEqual(["before", "after"]);
    expect(h.fetch).toHaveBeenCalledTimes(1);
    const resumed = await h.run();
    expect(resumed.project_id).toBe("project");
    expect(h.fetch).toHaveBeenCalledTimes(1);
  });
  it("invalid manual input neither confirms an address nor creates a project", async () => {
    const h = harness();
    const response = await h.run({ address: "Montréal", city: "Montréal", provenance: "manual" });
    expect(response.status).toBe("qualifying");
    expect(h.state.graph.property.confirmed).toBe(false);
    expect(h.fetch).not.toHaveBeenCalled();
  });
});
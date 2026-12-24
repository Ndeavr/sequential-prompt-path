import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";
import { brokerPrompt } from "../../supabase/functions/_shared/brokerIntake";

function harness() {
  let handler: (request: Request) => Promise<Response>;
  const provider = vi.fn(async () => new Response("synthetic-audio", { headers: { "Content-Type": "audio/mpeg" } }));
  const source = readFileSync("supabase/functions/reno-bulles-gateway/index.ts", "utf8").replace(/^import .*$/gm, "");
  runInNewContext(source, { Request, Response, Headers, URL, TextEncoder, crypto: webcrypto, AbortSignal: { timeout: () => new AbortController().signal }, Blob, FormData, console, fetch: provider, brokerPrompt, Deno: { env: { get: () => "synthetic-secret" }, serve: (value: typeof handler) => { handler = value; } } });
  return { provider, run: (body: unknown, route = "broker-intake-prompt", origin = "https://unpro.ca") => handler(new Request(`https://example.test/functions/v1/gateway?route=${route}`, { method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) })) };
}
describe("broker prompts on the existing Maude gateway", () => {
  it.each(["fr", "en"] as const)("signs only the exact written question and sends it to Maude (%s)", async lang => {
    const h = harness();
    const response = await h.run({ field: "identity", lang, intro: true, text: "untrusted override" });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.reply).toBe(brokerPrompt("identity", lang, true));
    expect(JSON.parse(data.audioTicket.payload).text).toBe(data.reply);
    expect(h.provider).not.toHaveBeenCalled();
    const audio = await h.run({ ticket: data.audioTicket }, "clara-reply-audio");
    expect(audio.status).toBe(200); expect(audio.headers.get("X-Clara-Voice")).toBe("2CjvGoUw3yLswYUbWLpH");
    expect(h.provider).toHaveBeenCalledTimes(1);
    const [url, options] = h.provider.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("text-to-speech/2CjvGoUw3yLswYUbWLpH"); expect(JSON.parse(String(options.body)).text).toBe(data.reply);
  });
  it("rejects arbitrary text, invalid language and outside origins without provider calls", async () => {
    const h = harness();
    expect((await h.run({ field: "say-anything", lang: "fr" })).status).toBe(400);
    expect((await h.run({ field: "identity", lang: "xx" })).status).toBe(400);
    expect((await h.run({ field: "identity", lang: "fr" }, "broker-intake-prompt", "https://other.test")).status).toBe(403);
    expect(h.provider).not.toHaveBeenCalled();
  });
});

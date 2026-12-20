import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync("public/reno-bulles/callback.js", "utf8");
const tags = { utm_source: "chatgpt", utm_medium: "paid", utm_campaign: "peinture_interieure" };
const saved = { request_id: "00000000-0000-4000-8000-000000000001", status: "pending", ad_measurable: true };
const makePhone = () => ["514", "555", "0100"].join("");

async function submit(options: {
  service?: string;
  response?: Record<string, unknown>;
  existing?: boolean;
  analyticsError?: boolean;
  paid?: boolean;
} = {}) {
  const dialogue = {
    completion: "callback", callbackLead: options.existing ? "prior" : null,
    facts: { service: options.service ?? "Peinture intérieure", city: "Laval" }
  };
  const funnel = vi.fn(() => { if (options.analyticsError) throw new Error("unavailable"); });
  const frame = { renoPaintingAttribution: () => options.paid === false ? {} : tags, renoFunnel: funnel };
  const store = { getItem: () => JSON.stringify({
    access_token: "mock", user: { id: "sample", user_metadata: { full_name: "Sample" }, phone: makePhone() }
  }) };
  const api = vi.fn(async (_url: string, init: RequestInit) => ({
    ok: true, status: 200,
    json: async () => init.method === "POST" ? options.response ?? saved : []
  }));
  document.body.innerHTML = '<div id="answers"></div>';
  new Function("get", "dialogue", "window", "localStorage", "fetch", "paintDialogue", "saveDialogue", source)(
    (id: string) => document.getElementById(id), dialogue, frame, store, api, vi.fn(), vi.fn()
  );
  const form = document.querySelector<HTMLFormElement>("#claraCallback form")!;
  expect(funnel).not.toHaveBeenCalled();
  form.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
  await form.onsubmit!.call(form, new Event("submit", { cancelable: true }) as SubmitEvent);
  const submissions = api.mock.calls.filter(([, init]) => init.method === "POST");
  expect(submissions).toHaveLength(1);
  return { funnel, dialogue, attribution: JSON.parse(String(submissions[0][1].body)).attribution };
}
afterEach(() => {
  document.body.replaceChildren();
  document.querySelectorAll("style").forEach(style => { if (style.textContent?.includes("#claraCallback")) style.remove(); });
});
describe("Réno-Bulles callback measurement", () => {
  it("reports only the server-saved painting request to the existing consent-aware funnel", async () => {
    const { funnel, dialogue, attribution } = await submit({ response: { ...saved, private_field: "private" } });
    expect(attribution).toEqual(tags);
    expect(funnel.mock.calls).toEqual([["lead_saved", { result: { ...saved, is_test: false } }]]);
    expect(dialogue.completion).toBe("callback-sent");
  });
  it.each([
    { response: { ...saved, is_test: true } }, { response: { ...saved, ad_measurable: false } },
    { response: { ...saved, duplicate: true } }, { response: {} }, { existing: true }, { paid: false }
  ])("does not report a duplicate, excluded, unpaid or missing request %#", async options => {
    expect((await submit(options)).funnel).not.toHaveBeenCalled();
  });
  it("never attaches stale painting attribution to another trade", async () => {
    const result = await submit({ service: "Plomberie" });
    expect(result.attribution).toEqual({});
    expect(result.funnel).not.toHaveBeenCalled();
  });
  it("keeps the success state when analytics throws", async () => {
    expect((await submit({ service: "Interior painting", analyticsError: true })).dialogue.completion).toBe("callback-sent");
  });
});

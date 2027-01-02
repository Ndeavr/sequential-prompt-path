// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AD_ALTERNATIVES } from "@/data/adAlternatives";
import { calculateMarketingMetrics, DEFAULT_MARKETING_INPUTS } from "@/lib/contractorMarketingMetrics";
import AddToSiteButton from "./AddToSiteButton";
import { EmbedModeContext } from "./EmbedModeContext";
import { isEmbedPath } from "./embedPath";
import { connectEventAllowed } from "./track";
import {
  AD_COST_CHANNELS, CONNECT_COPY, PLATFORM_IDS, PLATFORMS, WIDGET_IDS, WIDGETS, buildEmbedCode, buildInstructionsMailto,
  embedPath, isValidEmail, widgetSourcePath, withReferral,
} from "./widgetRegistry";
import PageWidgetEmbed from "@/pages/connect/PageWidgetEmbed";

const getUser = vi.fn(async () => ({ data: { user: null } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: (...a: unknown[]) => getUser(...(a as [])), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getSession: async () => ({ data: { session: null } }) }, from: () => { throw new Error("no database call expected"); }, functions: { invoke: () => { throw new Error("no function call expected"); } } } }));
vi.mock("@/seo/components/SeoHead", () => ({ default: () => null }));

const fetchSpy = vi.fn(() => { throw new Error("no network call expected"); });
beforeEach(() => { vi.stubGlobal("fetch", fetchSpy); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); fetchSpy.mockClear(); getUser.mockClear(); window.history.pushState({}, "", "/"); });

describe("UNPRO Connect registry and embed code", () => {
  it("lists only real calculator pages and matches the ad guide addresses", () => {
    for (const [channel, paths] of Object.entries(AD_COST_CHANNELS)) {
      for (const lang of ["fr", "en"] as const) {
        expect(AD_ALTERNATIVES.find(page => page.channel === channel && page.lang === lang)?.path).toBe(paths[lang]);
      }
    }
    for (const id of WIDGET_IDS) {
      expect(WIDGETS[id].langs).toContain("fr");
      expect(widgetSourcePath(id, "fr")).toMatch(/^\/[a-z]/);
    }
    expect(embedPath("grants", "en")).toBe("/embed/grants");
    expect(embedPath("roas", "en")).toBe("/en/embed/roas");
    expect(embedPath("ad-cost", "fr", "meta-ads")).toBe("/embed/ad-cost?canal=meta-ads");
    expect(embedPath("ad-cost", "fr", "<script>")).toBe("/embed/ad-cost");
    expect(isEmbedPath("/embed/tax-qc") && isEmbedPath("/en/embed/roas")).toBe(true);
    expect(isEmbedPath("/embedded") || isEmbedPath("/calculateur-taxes-quebec")).toBe(false);
  });

  it("builds a responsive frame for every calculator, platform and language without any host-page link", () => {
    for (const id of WIDGET_IDS) for (const platform of PLATFORM_IDS) for (const lang of ["fr", "en"] as const) {
      const code = buildEmbedCode(id, lang, platform);
      expect(code).toContain(`src="https://unpro.ca${embedPath(id, lang)}"`);
      expect(code).toContain("width:100%");
      expect(code).toContain(`title="`);
      expect(code).not.toMatch(/<a\b|utm_|cookie/i);
      expect(code.includes("<script>")).toBe(PLATFORMS[platform].autoResize);
      const copy = PLATFORMS[platform].copy[lang];
      expect(copy.steps.length).toBeGreaterThanOrEqual(3);
      expect(copy.limits.length).toBeGreaterThan(40);
    }
    expect(buildEmbedCode("tax-qc", "fr", "wix")).not.toContain("<script");
    expect(buildEmbedCode("tax-qc", "fr", "godaddy")).not.toContain("<script");
  });

  it("the resize script only accepts a bounded height from its own UNPRO frame", () => {
    document.body.innerHTML = buildEmbedCode("tax-qc", "fr", "html").split("\n")[0];
    const script = buildEmbedCode("tax-qc", "fr", "html").split("\n")[1].replace(/^<script>|<\/script>$/g, "");
    new Function(script)();
    const frame = document.getElementById("unpro-widget-tax-qc") as HTMLIFrameElement;
    const initial = frame.style.height;
    const send = (origin: string, source: unknown, data: unknown) => window.dispatchEvent(new MessageEvent("message", { origin, source: source as Window, data }));
    const ok = { source: "unpro-connect", type: "resize", widget: "tax-qc", height: 912.2 };
    send("https://evil.example", frame.contentWindow, ok);
    send("https://unpro.ca", window, ok);
    send("https://unpro.ca", frame.contentWindow, { ...ok, widget: "roas" });
    send("https://unpro.ca", frame.contentWindow, { ...ok, height: 999999 });
    send("https://unpro.ca", frame.contentWindow, { ...ok, height: "javascript:alert(1)" });
    expect(frame.style.height).toBe(initial);
    send("https://unpro.ca", frame.contentWindow, ok);
    expect(frame.style.height).toBe("913px");
    document.body.innerHTML = "";
  });

  it("adds only non-personal referral tags and stays on unpro.ca", () => {
    const url = new URL(withReferral("/conversation?lang=en", "tax-qc", "clara"));
    expect(url.origin).toBe("https://unpro.ca");
    expect(Object.fromEntries(url.searchParams)).toEqual({ lang: "en", utm_source: "unpro_connect", utm_medium: "widget", utm_campaign: "tax-qc", utm_content: "clara" });
    for (const bad of ["//evil.example/x", "/\\evil.example", "https://evil.example/x", "javascript:alert(1)"]) {
      const safe = new URL(withReferral(bad, "tax-qc", "link"));
      expect(safe.origin + safe.pathname).toBe("https://unpro.ca/");
    }
  });

  it("prepares the instructions for the visitor's own mail app with a validated address only", () => {
    expect(isValidEmail("nom@exemple.ca")).toBe(true);
    for (const bad of ["", "nom", "a@b", "a b@c.ca", "a@b.ca,c@d.ca", "a@b.ca?cc=x@y.ca", "<a@b.ca>"]) expect(isValidEmail(bad)).toBe(false);
    const href = buildInstructionsMailto("roas", "en", "webflow", "owner@example.ca");
    expect(href.startsWith("mailto:owner%40example.ca?subject=")).toBe(true);
    const body = decodeURIComponent(href.split("&body=")[1]);
    expect(body).toContain(buildEmbedCode("roas", "en", "webflow"));
    expect(body).toContain(PLATFORMS.webflow.copy.en.steps[0]);
    expect(buildInstructionsMailto("roas", "fr", "wix", "a@b.ca?cc=x@y.ca").startsWith("mailto:?subject=")).toBe(true);
  });

  it("never counts test, preview or automated traffic, nor visits without consent", () => {
    const live = { dev: false, automated: false, host: "unpro.ca", consent: true };
    expect(connectEventAllowed(live)).toBe(true);
    expect(connectEventAllowed({ ...live, consent: false })).toBe(false);
    expect(connectEventAllowed({ ...live, dev: true })).toBe(false);
    expect(connectEventAllowed({ ...live, automated: true })).toBe(false);
    expect(connectEventAllowed({ ...live, host: "id-preview--x.lovable.app" })).toBe(false);
    expect(connectEventAllowed({ ...live, host: "localhost" })).toBe(false);
  });
});

describe("Add to your website button and window", () => {
  it("shows tailored instructions for the seven platforms in both languages, copies the code and sends nothing", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    for (const lang of ["fr", "en"] as const) {
      const c = CONNECT_COPY[lang];
      render(<AddToSiteButton widget="tax-qc" lang={lang} />);
      fireEvent.click(screen.getByRole("button", { name: c.button }));
      const dialog = await screen.findByTestId("add-to-site-dialog");
      for (const platform of PLATFORM_IDS) {
        fireEvent.click(within(dialog).getByRole("button", { name: PLATFORMS[platform].label }));
        const box = within(dialog).getByTestId("platform-instructions");
        expect(box.textContent).toContain(PLATFORMS[platform].copy[lang].steps[0]);
        expect(box.textContent).toContain(PLATFORMS[platform].copy[lang].limits);
        expect((within(dialog).getByTestId("embed-code") as HTMLTextAreaElement).value).toBe(buildEmbedCode("tax-qc", lang, platform));
      }
      fireEvent.click(within(dialog).getByTestId("copy-embed-code"));
      await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(buildEmbedCode("tax-qc", lang, "html")));
      expect(within(dialog).getAllByText(c.copied).length).toBeGreaterThan(0);

      const mail = within(dialog).getByTestId("email-instructions") as HTMLAnchorElement;
      expect(mail.getAttribute("href")!.startsWith("mailto:?subject=")).toBe(true);
      fireEvent.change(within(dialog).getByLabelText(c.emailLabel), { target: { value: "pas-un-courriel" } });
      fireEvent.click(mail);
      expect(within(dialog).getByRole("alert").textContent).toBe(c.emailInvalid);
      fireEvent.change(within(dialog).getByLabelText(c.emailLabel), { target: { value: "nom@exemple.ca" } });
      expect(within(dialog).queryByRole("alert")).toBeNull();
      expect(mail.getAttribute("href")!.startsWith("mailto:nom%40exemple.ca?subject=")).toBe(true);
      cleanup();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("falls back honestly when the browser refuses to copy", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => { throw new Error("denied"); }) } });
    document.execCommand = vi.fn(() => false);
    render(<AddToSiteButton widget="roas" lang="fr" />);
    fireEvent.click(screen.getByRole("button", { name: CONNECT_COPY.fr.button }));
    fireEvent.click(await screen.findByTestId("copy-embed-code"));
    expect(await screen.findByText(CONNECT_COPY.fr.copyFailed)).toBeTruthy();
  });

  it("is never shown inside an embed", () => {
    render(<EmbedModeContext.Provider value={{ widget: "roas", lang: "fr" }}><AddToSiteButton widget="roas" lang="fr" /></EmbedModeContext.Provider>);
    expect(screen.queryByTestId("add-to-site")).toBeNull();
  });
});

function Where() { const { pathname } = useLocation(); return <p data-testid="where">{pathname}</p>; }
const embedAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/embed/:widgetId" element={<><PageWidgetEmbed lang="fr" /><Where /></>} />
      <Route path="/en/embed/:widgetId" element={<><PageWidgetEmbed lang="en" /><Where /></>} />
    </Routes>
  </MemoryRouter>,
);

describe("embed frame", () => {
  it("renders the existing profitability calculator with the same formula, attribution and no indexing", async () => {
    const opened = vi.fn();
    vi.stubGlobal("open", opened);
    const { container } = embedAt("/en/embed/roas");
    const input = await screen.findByLabelText("Ad spend ($)", {}, { timeout: 8000 });
    expect(container.querySelector('[data-embed-root="page"] [data-unpro-widget="roas"]')).toBeTruthy();
    expect(container.querySelector("nav[aria-label='Primary'], [data-bottom-dock]")).toBeNull();

    fireEvent.change(input, { target: { value: "4000" } });
    const expected = calculateMarketingMetrics({ ...DEFAULT_MARKETING_INPUTS, adSpend: 4000 })!;
    const shown = screen.getByText("Contribution after acquisition").parentElement!.textContent!.replace(/[^\d-]/g, "");
    expect(shown).toContain(String(Math.round(expected.netContribution)));

    const attribution = screen.getByTestId("embed-attribution") as HTMLAnchorElement;
    expect(attribution.textContent).toBe("Powered by UNPRO.CA");
    expect(attribution.rel).toContain("nofollow");
    expect(attribution.target).toBe("_blank");
    expect(attribution.href).toBe(withReferral("/", "roas", "attribution"));
    expect((screen.getByTestId("embed-clara") as HTMLAnchorElement).href).toBe(withReferral("/entrepreneurs", "roas", "clara"));

    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, follow");
    expect(document.head.querySelectorAll('link[rel="canonical"]').length).toBe(1);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://unpro.ca/en/contractors/marketing/roas");
    expect(screen.queryByTestId("add-to-site")).toBeNull();
    expect(opened).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  }, 20000);

  it("shows French attribution, serves French when no English version exists and refuses unknown calculators", async () => {
    embedAt("/embed/ad-cost?canal=meta-ads");
    expect((await screen.findByTestId("embed-attribution")).textContent).toBe("Propulsé par UNPRO.CA");
    expect((screen.getByTestId("embed-clara") as HTMLAnchorElement).rel).toContain("nofollow");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://unpro.ca/alternatives/meta-ads");
    cleanup();
    embedAt("/en/embed/grants");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/embed/grants"));
    cleanup();
    embedAt("/embed/..%2Fadmin");
    expect(screen.getByRole("alert").textContent).toBe(CONNECT_COPY.fr.notFound);
    expect(screen.queryByTestId("embed-attribution")).toBeNull();
  }, 20000);

  it("keeps an embedded calculator out of the funnel journal", async () => {
    const { logFunnelEvent } = await import("@/lib/analytics/logFunnelEvent");
    window.history.pushState({}, "", "/embed/renovation");
    await logFunnelEvent({ event_type: "estimator_view", step: "estimator" } as never);
    expect(getUser).not.toHaveBeenCalled();
  });
});

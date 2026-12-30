/**
 * /scan-ia — orientation après la recherche réelle : réclamer une fiche publiée,
 * créer un profil quand aucune fiche publiée ne correspond, ou rejoindre son espace.
 * Parcours existants seulement; aucune donnée d'entreprise dans l'adresse.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { manualProfile, MEMBER_SPACE_PATH, nextStepFor, profileFromResult, readDeclaredName, savePreviewDraft, type ScanCompanyResult } from "@/features/scanIA/companyPreview";
import { SCAN_COPY } from "@/features/scanIA/scanLandingCopy";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));
vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => ({ lang: "fr", setLang: vi.fn() }) }));
import PageScanIALanding from "@/pages/scan-ia/PageScanIALanding";

const listed: ScanCompanyResult = { key: "a", name: "Entreprise synthétique", city: "Laval", region: null, rbq: null,
  specialties: [], territory: [], source: "unpro_profile", source_date: null, profile_path: "/entrepreneur/entreprise-synthetique" };
const official: ScanCompanyResult = { ...listed, key: "b", name: "Atelier synthétique", source: "rbq_registry", source_date: "2026-12-01", profile_path: null, rbq: "0000-0000-00" };
const from = new URLSearchParams("lang=fr&utm_source=landing_why_profile&utm_medium=organic&t=secret&entreprise=X");
const page = (lang: "fr" | "en" = "fr") => render(<HelmetProvider><MemoryRouter initialEntries={[`/scan-ia?lang=${lang}&utm_source=landing_why_profile&utm_medium=organic`]}><PageScanIALanding /></MemoryRouter></HelmetProvider>);

beforeEach(() => { sessionStorage.clear(); invoke.mockReset(); });
afterEach(cleanup);

describe("orientation après la vérification de présence", () => {
  it("fiche UNPRO publiée → réclamation existante, où la propriété est vérifiée", () => {
    expect(nextStepFor(profileFromResult(listed), from, "fr")).toEqual({ kind: "listed", href: "/entrepreneur/entreprise-synthetique/reclamer" });
  });

  it("liste officielle ou saisie manuelle → création de profil, avec langue et attribution seulement", () => {
    for (const p of [profileFromResult(official), manualProfile("Atelier synthétique")]) {
      const step = nextStepFor(p, from, "en");
      expect(step.kind).toBe("absent");
      const url = new URL(step.href, "https://unpro.ca");
      expect(url.pathname).toBe("/entrepreneurs/profil");
      expect(Object.fromEntries(url.searchParams)).toEqual({ utm_source: "landing_why_profile", utm_medium: "organic", entry: "profile", lang: "en" });
    }
  });

  it("un chemin de fiche inattendu n'ouvre jamais une réclamation", () => {
    for (const profilePath of [null, "/entrepreneur/", "/entrepreneur/a/b", "https://exemple.test/entrepreneur/a", "/entrepreneur/A b"])
      expect(nextStepFor({ source: "unpro_profile", profilePath }, from, "fr").kind).toBe("absent");
    expect(nextStepFor({ source: "rbq_registry", profilePath: "/entrepreneur/entreprise-synthetique" }, from, "fr").kind).toBe("absent");
  });

  it.each(["fr", "en"] as const)("%s : fiche publiée → « réclamer », le nom suit en mémoire de session, l'accès membre reste offert", (lang) => {
    savePreviewDraft(profileFromResult(listed));
    page(lang);
    const card = screen.getByTestId("scan-next-step"), c = SCAN_COPY[lang].next;
    expect(card).toHaveAttribute("data-kind", "listed");
    expect(card).toHaveTextContent(c.listed.title);
    const cta = screen.getByTestId("scan-next-cta");
    expect(cta).toHaveTextContent(c.listed.cta);
    expect(cta).toHaveAttribute("href", "/entrepreneur/entreprise-synthetique/reclamer");
    expect(screen.getByTestId("scan-member-link")).toHaveAttribute("href", MEMBER_SPACE_PATH);
    expect(screen.getByTestId("scan-member-link")).toHaveTextContent(c.member);
    expect(readDeclaredName()).toBe("");
    fireEvent.click(cta);
    expect(readDeclaredName()).toBe("Entreprise synthétique");
    // L'activation existante reste offerte telle quelle, après l'orientation.
    expect(card.compareDocumentPosition(screen.getByTestId("scan-offer")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("recherche réelle : chargement, aucun résultat puis saisie manuelle → « créer mon profil », sans nom dans l'adresse", async () => {
    let finish: (v: unknown) => void = () => {};
    invoke.mockReturnValue(new Promise(r => { finish = r; }));
    page();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Atelier synthétique" } });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(SCAN_COPY.fr.searching));
    expect(invoke).toHaveBeenCalledWith("scan-ia-company-search", { body: { q: "Atelier synthétique" } });
    finish({ data: { ok: true, results: [] }, error: null });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(SCAN_COPY.fr.none));
    expect(screen.queryByTestId("scan-next-step")).toBeNull();
    fireEvent.click(screen.getByText(SCAN_COPY.fr.manual));
    const card = await screen.findByTestId("scan-next-step");
    expect(card).toHaveAttribute("data-kind", "absent");
    const href = screen.getByTestId("scan-next-cta").getAttribute("href") ?? "";
    expect(href).toBe("/entrepreneurs/profil?utm_source=landing_why_profile&utm_medium=organic&entry=profile&lang=fr");
    expect(decodeURIComponent(href)).not.toMatch(/Atelier|synth/i);
  });

  it("recherche indisponible : message d'erreur, aucun résultat inventé, saisie manuelle toujours possible", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("503") });
    page();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Atelier synthétique" } });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(SCAN_COPY.fr.unavailable));
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option")).toHaveTextContent(SCAN_COPY.fr.manual);
  });
});

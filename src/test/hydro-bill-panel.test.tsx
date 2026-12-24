import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HydroBillResult } from "@/services/clara/hydroBillAnalysisClient";

const mocks = vi.hoisted(() => ({
  auth: { user: { id: "owner-a" } as { id: string } | null, isLoading: false },
  analyze: vi.fn(), save: vi.fn(), intent: vi.fn(), returnPath: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/services/auth/authIntentService", () => ({ saveAuthIntent: mocks.intent }));
vi.mock("@/lib/authReturn", () => ({ saveReturnPath: mocks.returnPath }));
vi.mock("@/services/clara/hydroBillAnalysisClient", () => ({
  HYDRO_BILL_ARTICLE_SLUG: "tarif-d-hydro-quebec", HYDRO_BILL_PANEL_ID: "analyse-factures-hydro", HYDRO_BILL_MAX_FILES: 3,
  analyzeHydroBillFile: mocks.analyze, saveHydroBillsToClara: mocks.save,
}));
import HydroBillAnalysisPanel from "@/components/blog/HydroBillAnalysisPanel";

function result(start: string, end: string, days: number): HydroBillResult {
  return {
    success: true,
    analysis: {
      provider: "Hydro-Québec", rate_label: "D", period_start: start, period_end: end, days,
      consumption_kwh: 1800, current_consumption_before_tax: null, current_consumption_after_tax: null,
      amount_due: 400, equalized_payment: 200, unreadable_fields: [], observations: ["Le versement MVE est distinct du coût courant."],
    },
    calculation: { eligible: false, reason: "Données de coûts à confirmer", first_tier_limit_kwh: null, first_tier_kwh: null,
      second_tier_kwh: null, access: null, subtotal: null, gst: null, qst: null, total: null, difference_before_tax: null },
    summary: `Période du ${start} au ${end} : 1800 kWh sur ${days} jours.`,
  };
}
const firstResult = () => result("2026-05-01", "2026-05-30", 30);
const secondResult = () => result("2026-06-01", "2026-07-30", 60);
const panel = () => <MemoryRouter><HydroBillAnalysisPanel /></MemoryRouter>;
const selectTwo = () => fireEvent.change(screen.getByLabelText("Choisir mes factures Hydro-Québec"), {
  target: { files: [new File(["%PDF-synthetic"], "synthetic-a.pdf", { type: "application/pdf" }), new File(["%PDF-synthetic"], "synthetic-b.pdf", { type: "application/pdf" })] },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.user = { id: "owner-a" };
  mocks.auth.isLoading = false;
  mocks.save.mockResolvedValue(undefined);
  let nextId = 0;
  vi.stubGlobal("crypto", { randomUUID: () => `synthetic-id-${++nextId}` });
});
afterEach(() => vi.unstubAllGlobals());

describe("Hydro bill import on the article", () => {
  it("requires login and preserves the exact return to invoice analysis", () => {
    mocks.auth.user = null;
    render(panel());
    const login = screen.getByRole("link", { name: "Me connecter pour analyser mes factures" });
    expect(login).toHaveAttribute("href", "/login?returnTo=%2Fblog%2Ftarif-d-hydro-quebec%23analyse-factures-hydro");
    expect(screen.queryByLabelText("Choisir mes factures Hydro-Québec")).not.toBeInTheDocument();
    fireEvent.click(login);
    expect(mocks.intent).toHaveBeenCalledWith({ returnPath: "/blog/tarif-d-hydro-quebec#analyse-factures-hydro", action: "analyze_hydro_bill" });
    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("compares each invoice with its own days and keeps MVE separate", async () => {
    mocks.analyze.mockResolvedValueOnce({ result: firstResult() }).mockResolvedValueOnce({ result: secondResult() });
    render(panel());
    selectTwo();
    fireEvent.click(screen.getByRole("button", { name: "Analyser mes factures" }));
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    const values = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.replace(/\s/g, ""));
    expect(values(rows[1])).toEqual(["2026-05-01au2026-05-30", "30", "1800", "60"]);
    expect(values(rows[2])).toEqual(["2026-06-01au2026-07-30", "60", "1800", "30"]);
    expect(screen.getAllByText("Versement MVE lu")).toHaveLength(2);
    expect(screen.getAllByText("Solde total à payer lu")).toHaveLength(2);
    expect(screen.getAllByText("Consommation avant taxes lue")).toHaveLength(2);
    expect(screen.queryByText("Vérification au tarif D de 2026")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("link", { name: "Continuer avec Clara" })).toHaveAttribute("href", "/#clara-home"));
    expect(mocks.analyze).toHaveBeenCalledTimes(2);
  });

  it("retries only the failed invoice and preserves stable ids for canonical deduplication", async () => {
    mocks.analyze.mockResolvedValueOnce({ result: firstResult() }).mockRejectedValueOnce(new Error("Lecture indisponible"));
    const rendered = render(panel());
    selectTwo();
    fireEvent.click(screen.getByRole("button", { name: "Analyser mes factures" }));
    const retry = await screen.findByRole("button", { name: "Réessayer les factures en erreur" });
    const [initialResults, initialBatch] = mocks.save.mock.calls[0];
    mocks.analyze.mockResolvedValueOnce({ result: secondResult() });
    fireEvent.click(retry);
    await screen.findByRole("table");
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    const [retriedResults, retriedBatch] = mocks.save.mock.calls[1];
    expect(mocks.analyze).toHaveBeenCalledTimes(3);
    expect(retriedBatch).toBe(initialBatch);
    expect(retriedResults[0].id).toBe(initialResults[0].id);
    expect(retriedResults[1].id).not.toBe(initialResults[0].id);
    mocks.auth.user = { id: "owner-b" };
    rendered.rerender(panel());
    await waitFor(() => expect(screen.queryByRole("table")).not.toBeInTheDocument());
    expect(screen.queryByText("synthetic-a.pdf")).not.toBeInTheDocument();
  });
});

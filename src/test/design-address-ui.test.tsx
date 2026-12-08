import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
const mocks = vi.hoisted(() => ({ send: vi.fn(), language: "fr" as "fr" | "en", properties: [] as Array<{ id: string; address: string; city: string }> }));
vi.mock("@/hooks/useProperties", () => ({ useProperties: () => ({ data: mocks.properties }) }));
vi.mock("@/hooks/useAddressAutocomplete", () => ({ useAddressAutocomplete: () => ({ enabled: false, predictions: [], isLoading: false, search: vi.fn(), fetchDetails: vi.fn(), reset: vi.fn() }) }));
vi.mock("@/hooks/useAlexHomeownerSession", () => ({ useAlexHomeownerSession: () => ({ messages: [{ id: "prompt", sender: "alex", text: "Address", metadata: { next_question: { ui: "address" } } }], language: mocks.language, isProcessing: false, sessionStarted: true, startSession: vi.fn(), sendMessage: mocks.send, sessionToken: "synthetic-session" }) }));
vi.mock("@/components/alex/AlexOrb", () => ({ default: () => null }));
vi.mock("@/hooks/useAuthOverlay", () => ({ openAuthOverlay: vi.fn() }));
import HomeownerVoiceEntryPage from "@/pages/homeowner/HomeownerVoiceEntryPage";

const design = { before: new File(["before"], "before.jpg"), after: new File(["after"], "after.jpg"), beforeUrl: "https://example.test/before.jpg", afterUrl: "https://example.test/after.jpg", description: "Painting", roomType: "living", versionId: "synthetic-version" };
beforeEach(() => { sessionStorage.clear(); mocks.send.mockClear(); mocks.language = "fr"; mocks.properties = []; Element.prototype.scrollTo = vi.fn(); });
function mount() { return render(<MemoryRouter><HomeownerVoiceEntryPage designContext={design} /></MemoryRouter>); }
describe("design manual address UI", () => {
  it.each(["fr", "en"] as const)("submits a structured address and keeps the draft on remount (%s)", lang => {
    mocks.language = lang;
    const page = mount();
    const street = lang === "fr" ? "Numéro et rue" : "Street number and name";
    fireEvent.change(screen.getByLabelText(street), { target: { value: "123 rue Exemple" } });
    fireEvent.change(screen.getByLabelText(lang === "fr" ? "Ville" : "City"), { target: { value: "Montréal" } });
    fireEvent.click(screen.getByRole("button", { name: lang === "fr" ? "Utiliser cette adresse" : "Use this address" }));
    expect(mocks.send).toHaveBeenCalledWith(expect.any(String), { address: "123 rue Exemple", city: "Montréal", postalCode: "", provenance: "manual" });
    page.unmount(); mount();
    expect(screen.getByLabelText(street)).toHaveValue("123 rue Exemple");
  });
  it("saved profile selection sends the property id, never invented coordinates", () => {
    mocks.properties = [{ id: "owned-id", address: "123 rue Exemple", city: "Laval" }]; mount();
    fireEvent.click(screen.getByRole("button", { name: "123 rue Exemple, Laval" }));
    expect(mocks.send).toHaveBeenCalledWith("Utiliser mon adresse enregistrée", { propertyId: "owned-id", address: "123 rue Exemple", provenance: "profile" });
  });
});
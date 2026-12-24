import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, describe, expect, it, vi } from "vitest";
import InteriorPaintingPage from "@/pages/painting/InteriorPaintingPage";
const { openAlex } = vi.hoisted(() => ({ openAlex: vi.fn() }));
vi.mock("@/contexts/AlexVoiceContext", () => ({ useAlexVoice: () => ({ openAlex }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const mount = () => render(<HelmetProvider><MemoryRouter><InteriorPaintingPage /></MemoryRouter></HelmetProvider>);
describe("interior painting entry", () => {
  it("carries the selected project into the existing Clara flow", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Un condo ou logement" }));
    expect(openAlex).toHaveBeenCalledWith("general", expect.stringContaining("Mon projet : Un condo ou logement."), "floating");
    expect(openAlex.mock.calls[0][1]).toContain("peinture intérieure");
  });
  it("opens Clara without inventing a project choice and keeps the existing calculator", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Trouver mon peintre avec Clara" }));
    expect(openAlex.mock.calls[0][1]).not.toContain("Mon projet :");
    expect(screen.getByRole("link", { name: "Utiliser le calculateur de peinture" })).toHaveAttribute("href", "/peinture/calculateur");
    expect(screen.getByText(/Aucun rendez-vous n’est confirmé/)).toBeInTheDocument();
  });
});

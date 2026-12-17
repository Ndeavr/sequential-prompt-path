import { useState } from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileRevealCampaign } from "./ProfileRevealCampaign";
import { PROFILE_REVEAL_PATH, profileRevealHeadline, EMPTY_SCOPE } from "./profileRevealCampaignModel";

afterEach(cleanup);
function renderForm(onSubmit = vi.fn()) {
  function Harness() {
    const [name, setName] = useState("");
    const [scope, setScope] = useState(EMPTY_SCOPE);
    return <ProfileRevealCampaign variant="a" name={name} onNameChange={setName} scope={scope} onScopeChange={setScope} onSubmit={onSubmit} busy={false} error={null} result={null} onClaim={() => {}} onRestart={() => {}} claiming={false} claimError={null} />;
  }
  return render(<MemoryRouter><Harness /></MemoryRouter>);
}

describe("Facebook profile reveal landing", () => {
  it("maps the ad variants to the dedicated destination and never echoes a query string", () => {
    expect(PROFILE_REVEAL_PATH).toBe("/entrepreneurs/decouvrir-mon-profil");
    expect(profileRevealHeadline("c")).toContain("ChatGPT");
    expect(profileRevealHeadline("invalid")).toBe(profileRevealHeadline("a"));
  });
  it("requires a company, specialty, and market, with free text for other", () => {
    const submit = vi.fn();
    renderForm(submit);
    const button = screen.getByRole("button", { name: "Révéler mon profil" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Nom de votre entreprise"), { target: { value: "Entreprise Démo" } });
    fireEvent.change(screen.getByLabelText("Votre marché principal"), { target: { value: "Ville Démo" } });
    fireEvent.change(screen.getByLabelText("Votre spécialité principale"), { target: { value: "Autre spécialité" } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Précisez votre spécialité"), { target: { value: "Métier Démo" } });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(submit).toHaveBeenCalledTimes(1);
  });
  it("labels the unresolved preview rather than inventing scores or a recommendation", () => {
    const claim = vi.fn();
    render(<MemoryRouter><ProfileRevealCampaign variant="c" name="Entreprise Démo" onNameChange={() => {}} scope={{ service: "Toiture", other: "", city: "Ville Démo" }} onScopeChange={() => {}} onSubmit={() => {}} busy={false} error={null} result={{ name: "Entreprise Démo", matched: false, trade: null, city: null }} onClaim={claim} onRestart={() => {}} claiming={false} claimError={null} /></MemoryRouter>);
    expect(screen.getByText(/n’avons pas retrouvé de fiche/)).toBeInTheDocument();
    expect(screen.queryByText(/\/100|étoile|score/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Réclamer mon profil" }));
    expect(claim).toHaveBeenCalledTimes(1);
  });
});

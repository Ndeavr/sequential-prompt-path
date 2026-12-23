import { useState } from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadProfileRevealCopy } from "./profileRevealCopy";
import { ProfileRevealCampaign } from "./ProfileRevealCampaign";
import { PROFILE_REVEAL_PATH, profileRevealHeadline, EMPTY_SCOPE, revealPublicDetails } from "./profileRevealCampaignModel";

vi.mock("./profileRevealCopy", () => ({ downloadProfileRevealCopy: vi.fn() }));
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
  it("reveals genuine ratings, review counts and public business facts without disclosing contact or internal fields", () => {
    const facts = [
      { key: "reviews", value: "127 avis · 4.8/5", provenance: "verified", source: "Google" },
      { key: "website", value: "example.com", provenance: "verified" },
      { key: "areas", value: "Ville A, Ville B", provenance: "declared" },
      { key: "rbq", value: "0000-0000-00", provenance: "declared" },
      { key: "phone", value: "CONTACT_PRIVATE", provenance: "declared" },
      { key: "email", value: "EMAIL_PRIVATE", provenance: "declared" },
      { key: "score", value: "INTERNAL_SCORE", provenance: "verified" },
    ];
    render(<MemoryRouter><ProfileRevealCampaign variant="b" name="Entreprise Démo" onNameChange={() => {}} scope={{ service: "Toiture", other: "", city: "Marché demandé" }} onScopeChange={() => {}} onSubmit={() => {}} busy={false} error={null} result={{ name: "Entreprise Démo", matched: true, trade: "Toiture", city: "Ville réelle", facts }} onClaim={() => {}} onRestart={() => {}} claiming={false} claimError={null} /></MemoryRouter>);
    expect(screen.getByText("Avis Google")).toBeInTheDocument();
    expect(screen.getByText("4,8")).toBeInTheDocument();
    expect(screen.getByText("127 avis")).toBeInTheDocument();
    expect(screen.getByText("example.com")).toBeInTheDocument();
    expect(screen.getByText("Ville A, Ville B")).toBeInTheDocument();
    expect(screen.getByText("Licence RBQ retrouvée")).toBeInTheDocument();
    expect(screen.queryByText("Licence RBQ vérifiée")).not.toBeInTheDocument();
    expect(screen.queryByText(/CONTACT_PRIVATE|EMAIL_PRIVATE|INTERNAL_SCORE|Marché demandé/)).not.toBeInTheDocument();
  });

  it("downloads the visible preview on explicit request without claiming or paying", () => {
    const claim = vi.fn();
    const copy = vi.fn();
    render(<MemoryRouter><ProfileRevealCampaign variant="a" name="Entreprise Démo" onNameChange={() => {}} scope={{ service: "Peinture intérieure", other: "", city: "Laval" }} onScopeChange={() => {}} onSubmit={() => {}} busy={false} error={null} result={{ name: "Entreprise Démo", matched: true, trade: "Peinture", city: "Laval" }} onClaim={claim} onCopy={copy} onRestart={() => {}} claiming={false} claimError={null} /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Télécharger une copie gratuite" }));
    expect(downloadProfileRevealCopy).toHaveBeenCalledWith(expect.objectContaining({ name: "Entreprise Démo", matched: true, city: "Laval" }));
    expect(copy).toHaveBeenCalledTimes(1);
    expect(claim).not.toHaveBeenCalled();
  });

  it("does not invent a rating or display an unsafe website when the data is incomplete", () => {
    expect(revealPublicDetails([{ key: "reviews", value: "12 avis" }])).toMatchObject({ rating: null, reviewCount: 12 });
    expect(revealPublicDetails([{ key: "reviews", value: "12 avis · 9/5" }])).toMatchObject({ rating: null, reviewCount: 12 });
    expect(revealPublicDetails([{ key: "reviews", value: "0 avis · 5/5" }, { key: "website", value: "https://example.com/secret" }])).toMatchObject({ reviewCount: null, website: null });
    expect(revealPublicDetails([{ key: "reviews", value: "8 avis · 5/5", provenance: "pending" }])).toMatchObject({ rating: null, reviewCount: null });
  });

});

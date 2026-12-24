import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";

const invoke = vi.fn();
const auth = { user: null as null | Record<string, unknown> };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { full_name: "Camille Test", phone: "514 555 0142" } }) }) }) }),
  },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: auth.user, isLoading: false }) }));

import ClaraCallbackCard from "@/components/home-light/ClaraCallbackCard";
import { buildCallbackDescription, claraCallbackText, signalsNoContractor, submitClaraCallback, validCallbackPhone } from "@/services/clara/claraCallback";

const account = { id: "u1", email: "qa@example.test", email_confirmed_at: "2026-01-01", user_metadata: {} };
const show = (onSaved = vi.fn(), lang = "fr") => {
  render(<MemoryRouter><ClaraCallbackCard lang={lang} describe={() => "Rappel Clara (accueil) — aucun entrepreneur disponible. | conduits à Laval"} onSaved={onSaved} /></MemoryRouter>);
  return onSaved;
};

describe("Clara callback request", () => {
  beforeEach(() => { invoke.mockReset(); auth.user = account; });

  it("uses the approved sentence and an honest technical one, in both languages", () => {
    expect(claraCallbackText("none", "fr")).toBe("Je n’ai pas trouvé d’entrepreneurs disponibles en ce moment. Je prends vos coordonnées et quelqu’un vous rappelle sous peu !");
    expect(claraCallbackText("tech", "fr")).toContain("difficulté technique");
    expect(claraCallbackText("none", "en")).toContain("call you back shortly");
  });

  it("detects a closing no-result reply but never a reply that still asks a question", () => {
    expect(signalsNoContractor("Je n’ai pas trouvé d’entrepreneur admissible pour l’entretien de vos conduits.")).toBe(true);
    expect(signalsNoContractor("Aucun entrepreneur n’est disponible dans votre secteur pour le moment.")).toBe(true);
    expect(signalsNoContractor("Je vais transmettre votre demande.")).toBe(true);
    expect(signalsNoContractor("I couldn’t find an eligible contractor for this project.")).toBe(true);
    expect(signalsNoContractor("Je n’ai pas encore trouvé d’entrepreneur. Dans quelle ville êtes-vous ?")).toBe(false);
    expect(signalsNoContractor("J’ai trouvé un entrepreneur compatible avec votre projet.")).toBe(false);
  });

  it("keeps the visitor's own words as the project and validates the phone", () => {
    expect(buildCallbackDescription("none", ["Entretien régulier des conduits", "Laval"])).toBe("Rappel Clara (accueil) — aucun entrepreneur disponible. | Entretien régulier des conduits | Laval");
    expect(buildCallbackDescription("tech", ["x".repeat(2000)]).length).toBe(1000);
    expect(validCallbackPhone("(514) 555-0142")).toBe(true);
    expect(validCallbackPhone("555-0142")).toBe(false);
  });

  it("prefills name and phone, sends nothing before the visitor submits, and confirms only on a saved request", async () => {
    invoke.mockResolvedValue({ data: { request_id: "r1", status: "pending" }, error: null });
    const onSaved = show();
    await waitFor(() => expect(screen.getByLabelText("Nom")).toHaveValue("Camille Test"));
    expect(screen.getByLabelText("Téléphone")).toHaveValue("514 555 0142");
    expect(invoke).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Téléphone"), { target: { value: "438 555 0199" } });
    fireEvent.change(screen.getByLabelText("Ville"), { target: { value: "Laval" } });
    fireEvent.click(screen.getByRole("button", { name: "Demander un rappel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Cochez l’autorisation de rappel.");
    expect(invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(invoke).toHaveBeenCalledWith("painting-appointment-request", { body: expect.objectContaining({
      name: "Camille Test", phone: "438 555 0199", city: "Laval", other_project: true, contact_permission: true,
      description: expect.stringContaining("conduits à Laval"),
    }) });
  });

  it("keeps the details and offers a retry when the request is not saved", async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 500 } } }).mockResolvedValueOnce({ data: { request_id: "r1", status: "pending" }, error: null });
    const onSaved = show();
    await waitFor(() => expect(screen.getByLabelText("Nom")).toHaveValue("Camille Test"));
    fireEvent.change(screen.getByLabelText("Ville"), { target: { value: "Laval" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Demander un rappel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Votre demande n’a pas été envoyée.");
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Ville")).toHaveValue("Laval");
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  it("treats an unexpected answer as not saved", async () => {
    invoke.mockResolvedValue({ data: { status: "pending" }, error: null });
    expect(await submitClaraCallback({ name: "A", phone: "5145550142", city: "Laval", description: "d" })).toBe("failed");
    invoke.mockResolvedValue({ data: null, error: { context: { status: 401 } } });
    expect(await submitClaraCallback({ name: "A", phone: "5145550142", city: "Laval", description: "d" })).toBe("auth");
  });

  it("keeps the account rule: a visitor who is not signed in is asked to sign in, in English too", () => {
    auth.user = null;
    show(vi.fn(), "en");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Phone")).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("Réno-Bulles: no result or failure opens the callback instead of ending the conversation", () => {
    const engine = readFileSync("public/reno-bulles/clara-engine.js", "utf8");
    const form = readFileSync("public/reno-bulles/callback.js", "utf8");
    expect(engine).toContain("Je n’ai pas trouvé d’entrepreneurs disponibles en ce moment. Je prends vos coordonnées et quelqu’un vous rappelle sous peu !");
    expect(engine).not.toContain("Bonne fin de semaine");
    expect(engine).toContain("if(recommendation.status==='empty'||recommendation.status==='error'){");
    expect(engine).toContain("claraDeadline(window.requestRenoMatch(dialogue.facts),45000)");
    expect(engine).toContain("setTimeout(()=>controller.abort(),30000)");
    expect(form).toContain("other_project:true,contact_permission:true");
    expect(form).toContain("if(!data?.request_id||data.status!=='pending')throw Error('not_saved');");
    expect(readFileSync("public/reno-bulles/index.html", "utf8")).toContain("/reno-bulles/callback.js");
  });
});

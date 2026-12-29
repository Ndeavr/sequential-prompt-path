// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import PageContractorRoas from "./PageContractorRoas";

vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/seo/components/SeoHead", () => ({ default: () => null }));
vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => ({ lang: "fr", setLang: () => {} }) }));

afterEach(cleanup);

describe("contractor ROAS editorial calculator", () => {
  it("renders the French guide and updates the result and invalid cohort state", () => {
    render(<MemoryRouter initialEntries={["/entrepreneurs/marketing/roas"]}><PageContractorRoas /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Calcul du ROAS : votre publicité est-elle vraiment rentable?");
    const input = screen.getByLabelText("Nouveaux clients convertis");
    const contribution = screen.getByText("Contribution après acquisition").parentElement!;
    expect(contribution.textContent?.replace(/\s/g, "")).toContain("6600$");
    fireEvent.change(input, { target: { value: "0" } });
    expect(contribution.textContent?.replace(/\s/g, "")).toContain("-2400$");
    fireEvent.change(input, { target: { value: "21" } });
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser l’exemple" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("renders the English guide and working internal CTA paths", () => {
    render(<MemoryRouter initialEntries={["/en/contractors/marketing/roas"]}><PageContractorRoas /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ROAS calculation: is your advertising actually profitable?");
    expect(screen.getByRole("link", { name: "Assess my appointment needs" }).getAttribute("href")).toBe("/en/croissance");
    expect(screen.getByRole("link", { name: "Lire ce guide en français" }).getAttribute("href")).toBe("/entrepreneurs/marketing/roas");
  });
});

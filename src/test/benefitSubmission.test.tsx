import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, it, expect, vi } from "vitest";
import Page from "@/pages/pro/PageRecyclerUnLead";
import type { ReactNode } from "react";
const setup = vi.hoisted(() => ({
  eligible: true,
  invoke: vi.fn(),
  request: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("@/layouts/ContractorLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/ui/LanguageToggle", () => ({
  useLanguage: () => ({ lang: "fr" }),
}));
vi.mock("@/lib/referralBenefits", () => ({
  benefitCall: setup.request,
  useBenefits: () => ({
    data: { eligible: setup.eligible, appointments: [], claims: [] },
    refetch: setup.refetch,
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: setup.invoke },
    rpc: async () => ({ data: [] }),
    from: () => ({
      select: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }),
    }),
  },
}));
function show(kind: string) {
  return render(
    <HelmetProvider>
      <MemoryRouter
        initialEntries={["/pro/recycler-un-lead?programme=" + kind]}
      >
        <Page />
      </MemoryRouter>
    </HelmetProvider>,
  );
}
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.clearAllMocks();
  setup.eligible = true;
});
it.each(["guarantee", "buyback"])(
  "blocks inactive members from %s",
  async (kind) => {
    setup.eligible = false;
    const { container } = show(kind);
    await screen.findByText("Voir l’activation");
    expect(container.querySelector("form")).toBeNull();
    expect(setup.invoke).not.toHaveBeenCalled();
  },
);
it("submits the external project once, with source only, after authorization", async () => {
  setup.invoke.mockResolvedValue({
    data: { ok: true, reference: "LR-AB123456" },
  });
  setup.request.mockResolvedValue({ status: "pending" });
  const { container } = show("buyback");
  fireEvent.click(screen.getByText("Facebook"));
  next();
  answer("Test QA");
  fireEvent.click(screen.getByText("Courriel"));
  answer("qa@example.test");
  answer("Laval");
  answer("Isolation");
  answer("Isolation du grenier");
  const button = screen.getByText("Faire évaluer par Clara");
  fireEvent.click(button);
  expect(setup.invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(button);
  await waitFor(() =>
    expect(setup.request).toHaveBeenCalledWith("request", "LR-AB123456", {
      kind: "buyback",
      platform: "facebook",
    }),
  );
  expect(setup.invoke).toHaveBeenCalledTimes(1);
  expect(setup.refetch).toHaveBeenCalled();
  await screen.findByText("Copier le lien de consentement");
});

function next() {
  fireEvent.click(screen.getByRole("button", { name: "Suivant" }));
}
function answer(value: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
  next();
}
it("keeps a single question visible and restores answers after Back or History", () => {
  show("");
  next();
  expect(screen.getByRole("alert")).toBeTruthy();
  answer("Test QA");
  answer("invalid");
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByText("Retour"));
  expect(screen.getByDisplayValue("Test QA")).toBeTruthy();
  next();
  fireEvent.click(screen.getByText("Historique"));
  fireEvent.click(screen.getByText("Reprendre avec Clara"));
  expect(screen.getByDisplayValue("invalid")).toBeTruthy();
  expect(screen.getByRole("progressbar").getAttribute("value")).toBe("2");
  expect(setup.invoke).not.toHaveBeenCalled();
});
it.each(["", "guarantee"])(
  "guides %s through the custom reason and optional steps",
  (kind) => {
    show(kind);
    for (const v of [
      "Test QA",
      "5145550100",
      "Laval",
      "Isolation",
      "Isolation du grenier",
    ])
      answer(v);
    fireEvent.click(screen.getByText("Autre"));
    next();
    answer("Hors mandat");
    fireEvent.click(screen.getByText("Préciser"));
    next();
    for (let i = 0; i < 4; i++) next();
    expect(screen.getByRole("checkbox")).toBeTruthy();
    expect(setup.invoke).not.toHaveBeenCalled();
  },
);

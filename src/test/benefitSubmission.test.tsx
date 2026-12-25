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
import type { ReactNode, InputHTMLAttributes } from "react";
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
vi.mock("@/components/ui/SuggestedInput", () => ({
  SuggestedInput: (props: InputHTMLAttributes<HTMLInputElement>) => (
    <input {...props} />
  ),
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
  for (const [key, value] of Object.entries({
    name: "Test QA",
    email: "qa@example.test",
    city: "Laval",
    service: "Isolation",
    desc: "Isolation du grenier",
  }))
    fireEvent.change(container.querySelector("#lr-" + key)!, {
      target: { value },
    });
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
it("shows optional details on demand and focuses the first missing field", async () => {
  const { container } = show("");
  const name = container.querySelector("#lr-name")!;
  expect(container.querySelectorAll("form section")).toHaveLength(3);
  expect(container.querySelector("#lr-address")?.closest("details")?.open).toBe(false);
  fireEvent.click(screen.getByText("Transmettre à UNPRO"));
  expect(document.activeElement).toBe(name);
  fireEvent.change(name, { target: { value: "Test QA" } });
  fireEvent.click(screen.getByText("Transmettre à UNPRO"));
  expect(document.activeElement).toBe(container.querySelector("#lr-phone"));
  expect(setup.invoke).not.toHaveBeenCalled();
});

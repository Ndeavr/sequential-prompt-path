import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/hooks/useAuthReturn", () => ({ useAuthReturn: () => ({ redirected: false, showFallback: false, goNow: vi.fn() }) }));
vi.mock("@/services/auth/roleIntent", () => ({ readRoleIntent: () => null }));
vi.mock("@/lib/forms/launchNotification", () => ({ readFreeProfilePrefill: () => null }));
vi.mock("@/services/auth/trackAuthEvent", () => ({ trackAuthEvent: vi.fn() }));
vi.mock("../AuthCardUnpro", () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("../PhoneOtpForm", () => ({ default: () => <div>Phone sign-in form</div> }));
vi.mock("../LoginMagicLinkForm", () => ({ default: () => <div>Email sign-in form</div> }));
import LoginPageUnpro from "@/pages/LoginPageUnpro";
afterEach(cleanup);

describe("Sign-in without Google", () => {
  it("keeps phone sign-in available", () => {
    render(<MemoryRouter><LoginPageUnpro /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /google/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recevoir un code par SMS" }));
    expect(screen.getByText("Phone sign-in form")).toBeInTheDocument();
  });
  it("keeps email sign-in and return navigation available", () => {
    render(<MemoryRouter><LoginPageUnpro /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Continuer par courriel" }));
    expect(screen.getByText("Email sign-in form")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "← Retour aux choix de connexion" }));
    expect(screen.getByRole("button", { name: "Recevoir un code par SMS" })).toBeInTheDocument();
  });
});

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { signInWithOAuth, toastError, captureCurrentRouteAsIntent } = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  toastError: vi.fn(),
  captureCurrentRouteAsIntent: vi.fn(),
}));

vi.mock("@/integrations/lovable/index", () => ({
  lovable: { auth: { signInWithOAuth } },
}));
vi.mock("sonner", () => ({ toast: { error: toastError } }));
vi.mock("@/services/auth/trackAuthEvent", () => ({ trackAuthEvent: vi.fn() }));
vi.mock("@/services/auth/authDebugBus", () => ({ authDebug: { set: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics/logFunnelEvent", () => ({ logFunnelEvent: vi.fn(async () => undefined) }));
vi.mock("@/services/auth/authIntentService", () => ({
  captureCurrentRouteAsIntent,
  peekAuthIntent: () => ({ returnPath: "/entrepreneurs/profil", timestamp: Date.now() }),
}));

import OAuthButtons from "../OAuthButtons";
import GoogleSignInButton from "../GoogleSignInButton";

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  signInWithOAuth.mockReset();
});
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe.each([
  ["auth overlay", OAuthButtons],
  ["standalone Google button", GoogleSignInButton],
] as const)("%s OAuth recovery", (_name, Component) => {
  it("releases the button when sign-in completes without page navigation", async () => {
    signInWithOAuth.mockResolvedValue({ redirected: false });
    render(<Component />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Continuer avec Google" })); });
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeEnabled();
    expect(signInWithOAuth).toHaveBeenCalledWith("google", { redirect_uri: window.location.origin });
    expect(captureCurrentRouteAsIntent).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("keeps the watchdog when a WebView does not follow the provider redirect", async () => {
    signInWithOAuth.mockResolvedValue({ redirected: true });
    render(<Component />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Continuer avec Google" })); });
    expect(screen.getByRole("button", { name: "Connexion…" })).toBeDisabled();
    act(() => { vi.advanceTimersByTime(8000); });
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeEnabled();
    expect(signInWithOAuth).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("shows a provider failure and leaves another attempt available", async () => {
    signInWithOAuth.mockResolvedValue({ error: new Error("Provider unavailable") });
    render(<Component />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Continuer avec Google" })); });
    expect(toastError).toHaveBeenCalledWith("Provider unavailable");
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeEnabled();
  });

  it("contains a rejected provider request and leaves another attempt available", async () => {
    signInWithOAuth.mockRejectedValue(new Error("Network unavailable"));
    render(<Component />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Continuer avec Google" })); });
    expect(toastError).toHaveBeenCalledWith("Network unavailable");
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeEnabled();
  });
});

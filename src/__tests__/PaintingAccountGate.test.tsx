// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PaintingAccountGate from "@/pages/PaintingAccountGate";

const auth = vi.hoisted(() => ({
  signUp: vi.fn().mockResolvedValue({data:{session:null},error:null}),
  signInWithPassword: vi.fn().mockResolvedValue({error:null})
}));
vi.mock("@/integrations/supabase/client", () => ({supabase:{auth}}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe("painting account gate", () => {
  it.each([false,true])("requires authentication and preserves project context (en=%s)", async en => {
    const remember = vi.fn();
    const external = vi.fn();
    const {container} = render(<PaintingAccountGate en={en} remember={remember} external={external}/>);
    expect(container.querySelector("form")).toBeNull();
    fireEvent.click(screen.getByText(en ? "Create my profile":"Créer mon profil"));
    const fill = (name: string,value: string) => fireEvent.change(container.querySelector("input[name="+name+"]")!,{target:{value}});
    fill("full_name","Example");
    fill("email","owner@example.invalid");
    fill("password","mock-password");
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(()=>expect(screen.getByRole("status")).toBeTruthy());
    expect(auth.signUp).toHaveBeenCalledTimes(1);
    expect(remember).toHaveBeenCalledWith();
    expect(external).not.toHaveBeenCalled();
    expect((container.querySelector('input[name=password]') as HTMLInputElement).value).toBe("");
    fill("password","mock-password");
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(()=>expect(auth.signInWithPassword).toHaveBeenCalledTimes(1));
  });
});

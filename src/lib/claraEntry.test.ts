import { it, expect, vi } from "vitest";
import { claraEntry, claraVariant } from "./claraEntry";

it("maps explicit search and login return to the same project", () => {
  const parse = (s: string) => claraEntry(new URLSearchParams(s));
  const entry = parse("ab=clara&q=meilleur peintre à Laval");
  expect(entry?.message).toContain("peintre à Laval");
  expect(entry).toEqual(parse("ab=clara&service=peintre&ville=Laval"));
  expect(parse("q=peinture intérieure")).toBeNull();
  expect(parse("ab=clara&q=peintre à 123 rue X")).toBeNull();
});

it("keeps the assignment across a login return", () => {
  let value: string | undefined;
  vi.stubGlobal("sessionStorage", { getItem: () => value, setItem: (_: string, v: string) => { value = v; } });
  const random = vi.spyOn(Math, "random");
  try {
    random.mockReturnValue(0.49);
    expect(claraVariant()).toBe("chat");
    random.mockReturnValue(0.50);
    expect(claraVariant()).toBe("chat");
    value = undefined;
    expect(claraVariant()).toBe("bulles");
  } finally {
    random.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("uses Québec winter for generic painters and respects explicit work", () => {
  const parse = (q: string, date = "2027-03-01T03:00Z") => claraEntry(new URLSearchParams("ab=clara&" + q), new Date(date));
  expect(parse("q=meilleur peintre à Laval")?.interior).toBe(true);
  expect(parse("service=peinture extérieure")?.interior).toBe(false);
  expect(parse("service=peintre", "2027-03-01T06:00Z")?.interior).toBe(false);
  expect(parse("service=peinture intérieure&scope=rooms", "2027-07-01")?.scope?.label).toBe("Quelques pièces");
  expect(parse("service=peintre&scope=house")?.scope?.label).toBe("Toute la maison");
});

it("carries each video search into Clara in the requested language", () => {
  const en = claraEntry(new URLSearchParams("ab=clara&lang=en&service=plombier&ville=Toronto"));
  expect(en?.message).toContain("a plumber in Toronto");
  const fr = claraEntry(new URLSearchParams("ab=clara&lang=fr&service=peinture+intérieure&ville=Montréal"));
  expect(fr?.message).toContain("peinture intérieure à Montréal");
  expect(fr?.interior).toBe(true);
});

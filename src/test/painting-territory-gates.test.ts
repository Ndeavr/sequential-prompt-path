import { describe, it, expect } from "vitest";
import { categoryMatches, servesCityGate } from "../../supabase/functions/match-lead/gates";

const interiorOnly = new Set(["peinture-interieure"]);
const zones = ["Montréal", "Laval", "Rive-Sud"];

describe("peinture intérieure : synonymes", () => {
  it("peinture générique sans précision → peintre intérieur admissible", () => {
    expect(categoryMatches(interiorOnly, "peinture")).toBe(true);
    expect(categoryMatches(interiorOnly, "peintre")).toBe(true);
  });
  it("peinture intérieure → admissible", () => {
    expect(categoryMatches(interiorOnly, "peinture", "Intérieur")).toBe(true);
  });
  it("peinture extérieure seulement → exclu (service intérieur uniquement)", () => {
    expect(categoryMatches(interiorOnly, "peinture", "Extérieur")).toBe(false);
    expect(categoryMatches(interiorOnly, "peinture", "Les deux")).toBe(false);
  });
  it("autre métier → exclu", () => {
    expect(categoryMatches(interiorOnly, "toiture")).toBe(false);
  });
});

describe("territoires Montréal, Laval, Rive-Sud", () => {
  it.each(["Montréal", "Montreal", "Laval", "Longueuil", "Brossard", "Rive-Sud"])("%s desservi", (c) => {
    expect(servesCityGate(zones, c)).toBe(true);
  });
  it("Québec non desservi", () => {
    expect(servesCityGate(zones, "Québec")).toBe(false);
  });
});

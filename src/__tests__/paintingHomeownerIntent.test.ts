import { expect, it } from "vitest";
import { isPaintingHomeownerLanding, isPaintingAdLanding } from "../lib/paintingCampaign";

it("routes FR/EN painting before saved contractor state without paid attribution", () => {
  for (const q of ["Peinture intérieure", "peinture interieure", "Interior Painting", "Interior painter"]) {
    const p = new URLSearchParams({ q, utm_source: "chatgpt" });
    expect(isPaintingHomeownerLanding(p)).toBe(true);
    expect(isPaintingAdLanding(p)).toBe(false);
    p.delete("utm_source");
    expect(isPaintingHomeownerLanding(p)).toBe(true);
  }
  for (const q of ["", "Peinture extérieure", "Je suis peintre", "Interior painting business"]) {
    expect(isPaintingHomeownerLanding(new URLSearchParams({q}))).toBe(false);
  }
  expect(isPaintingHomeownerLanding(new URLSearchParams("utm_source=chatgpt&utm_medium=paid&utm_campaign=peinture_interieure"))).toBe(true);
});

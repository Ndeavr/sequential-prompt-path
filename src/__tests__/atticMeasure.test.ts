import { expect, it } from "vitest";
import { footprint, usableArea, readRoll } from "@/lib/atticMeasure";
import {
  buildAtticContext,
  DEFAULT_ATTIC_DRAFT,
} from "@/lib/atticIntelligence";

it("calibrates a roof and subtracts excluded square feet once", () => {
  const m = footprint(
    [
      [0, 0],
      [50, 0],
      [0, 0],
      [100, 0],
      [100, 50],
      [0, 50],
    ],
    5,
  );
  expect(m).toBeCloseTo(50);
  expect(usableArea(m, "100")).toBe(438);
  expect(usableArea(m, "-1")).toBe(0);
  expect(usableArea(m, "600")).toBe(0);
});
it("rejects crossing edges and degenerate scales", () => {
  expect(
    footprint(
      [
        [0, 0],
        [50, 0],
        [0, 0],
        [50, 60],
        [0, 50],
        [30, 0],
      ],
      5,
    ),
  ).toBe(0);
  expect(
    footprint(
      [
        [0, 0],
        [0, 0],
        [0, 0],
        [100, 0],
        [100, 50],
      ],
      5,
    ),
  ).toBe(0);
});
it("retains the declared source for Clara without an image", () => {
  expect(
    buildAtticContext(
      { ...DEFAULT_ATTIC_DRAFT, areaMethod: "roll" },
      "fr",
      "/",
    ),
  ).toMatchObject({ area_method: "roll", area_verified: false });
});
it("reads only an unambiguous roll and never uses parcel area", () => {
  const line = "Aire d’étages : 215,5 m²";
  expect(readRoll("Superficie du terrain : 920 m²")).toBeNull();
  expect(readRoll(line + "\n" + line)).toBeNull();
  expect(readRoll(line + "\nNombre d'étages : 2")).toEqual({
    area: "215,5",
    floors: "2",
  });
});

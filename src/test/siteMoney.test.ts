import { describe, expect, it } from "vitest";
import { formatMoneyText } from "@/lib/siteMoney";

describe("Montants UNPRO", () => {
  it("groups without rounding cents or breaking before the dollar sign", () => {
    expect(formatMoneyText("5000000.50 $", "fr")).toBe("5\u00a0000\u00a0000,50\u00a0$");
    expect(formatMoneyText("5 000 000,50 $", "en")).toBe("$5,000,000.50");
    expect(formatMoneyText("CA$19,980", "fr")).toBe("19\u00a0980\u00a0$\u00a0CA");
    expect(formatMoneyText("2 072,47 $/mois + 350 $", "en")).toBe("$2,072.47/mois + $350");
  });
  it("preserves explicit currencies, non-price data and repeated formatting", () => {
    const v = "2027 · 35 % · 80 RDV · H2X 1Y4";
    expect(formatMoneyText(v, "en")).toBe(v);
    for (const lang of ["fr","en"] as const) {
      const once = formatMoneyText("US$5000000.50", lang);
      expect(once).toContain("US");
      expect(formatMoneyText(once, lang)).toBe(once);
    }
  });
});

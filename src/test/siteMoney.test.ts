// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { formatMoneyText, installSiteMoney } from "@/lib/siteMoney";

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

it("uses the chosen UI language when shared pages retain French HTML metadata", async () => {
  const root = document.createElement("section");
  const previous = document.documentElement.lang;
  document.documentElement.lang = "fr-CA";
  root.dataset.moneyLocale = "en";
  root.textContent = "One payment of $350 CAD";
  document.body.append(root);
  const stop = installSiteMoney(root);
  try {
    expect(root.textContent).toBe("One payment of $350 CAD");
    root.dataset.moneyLocale = "fr";
    root.textContent = "5000000 $";
    await Promise.resolve();
    expect(root.textContent).toBe("5\u00a0000\u00a0000\u00a0$");
    root.dataset.moneyLocale = "en";
    await Promise.resolve();
    expect(root.textContent).toBe("$5,000,000");
  } finally {
    stop();
    root.remove();
    document.documentElement.lang = previous;
  }
});

it("keeps the dollar when React replaces only the digits in a split price", async () => {
  const root = document.createElement("section");
  root.dataset.moneyLocale = "en";
  root.innerHTML = "<button><strong>0</strong><span>$</span></button>";
  document.body.append(root);
  const stop = installSiteMoney(root);
  try {
    expect(root.textContent).toBe("$0");
    root.querySelector("strong")!.replaceWith(Object.assign(document.createElement("strong"), { textContent: "5000000" }));
    await Promise.resolve();
    expect(root.textContent).toBe("$5,000,000");
    root.dataset.moneyLocale = "fr";
    await Promise.resolve();
    expect(root.textContent).toBe("5\u00a0000\u00a0000\u00a0$");
    expect(formatMoneyText("2027 $350", "en")).toBe("2027 $350");
  } finally {
    stop();
    root.remove();
  }
});

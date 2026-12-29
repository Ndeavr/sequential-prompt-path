// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { formatMoneyText, installSiteMoney, protectDisplayTypography } from "@/lib/siteMoney";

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

describe("Ponctuation insécable UNPRO", () => {
  it("keeps editorial spaces and punctuation together without rewriting URLs or English copy", () => {
    const cases = [
      ["SEO, AEO, GEO et MCP : quelles différences?", "SEO, AEO, GEO et MCP\u00a0: quelles différences?"],
      ["Pour les entrepreneurs : un nouveau canal", "Pour les entrepreneurs\u00a0: un nouveau canal"],
      ["Bonjour !  Vraiment ? Exemple ; 35 %", "Bonjour\u00a0!  Vraiment\u00a0? Exemple\u00a0; 35\u00a0%"],
      ["« texte » ( test ) note *", "«\u00a0texte\u00a0» (\u00a0test\u00a0) note\u00a0*"],
      ["19 980 $", "19 980\u00a0$"],
      ["English: is this right? Pay $350. https://example.com/x?a=2", "English: is this right? Pay $350. https://example.com/x?a=2"],
    ];
    for (const [raw, expected] of cases) {
      expect(protectDisplayTypography(raw)).toBe(expected);
      expect(protectDisplayTypography(expected)).toBe(expected);
      expect(expected.length).toBe(raw.length);
    }
  });
  it("protects static, split inline and dynamically updated copy throughout the display layer", async () => {
    const root = document.createElement("section");
    root.dataset.moneyLocale = "fr";
    root.innerHTML = '<h2>SEO, AEO, GEO et MCP : quelles différences?</h2><h2>Pour les <strong>entrepreneurs</strong> : un nouveau canal</h2><p>35 %</p><code>value : 35 %</code><textarea>mot : test</textarea><div contenteditable>mot : test</div>';
    document.body.append(root);
    const stop = installSiteMoney(root);
    try {
      expect(root.querySelectorAll("h2")[0].textContent).toContain("MCP\u00a0:");
      expect(root.querySelectorAll("h2")[1].textContent).toContain("entrepreneurs\u00a0:");
      expect(root.querySelector("p")!.textContent).toBe("35\u00a0%");
      expect(root.querySelector("code")!.textContent).toBe("value : 35 %");
      expect(root.querySelector("textarea")!.value).toBe("mot : test");
      expect(root.querySelector("[contenteditable]")!.textContent).toBe("mot : test");
      root.querySelector("p")!.textContent = "Important !";
      await Promise.resolve();
      expect(root.querySelector("p")!.textContent).toBe("Important\u00a0!");
    } finally {
      stop();
      root.remove();
    }
  });
});

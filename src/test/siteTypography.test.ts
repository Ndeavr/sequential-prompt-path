import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { bindTypography, installSiteTypography } from "@/lib/siteTypography";
import { MCP_COPY } from "@/seo/mcpContent";

const N = "\u00a0";
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe("bindTypography", () => {
  it.each([
    ["SEO, AEO, GEO et MCP : quelles différences?", `SEO, AEO, GEO et MCP${N}: quelles différences?`],
    ["Pour les entrepreneurs : un nouveau canal", `Pour les entrepreneurs${N}: un nouveau canal`],
    ["Vraiment ? Oui ! Voilà ; fin", `Vraiment${N}? Oui${N}! Voilà${N}; fin`],
    ["Il a dit « oui » hier", `Il a dit «${N}oui${N}» hier`],
    ["Hausse de 12 % en 24 h sur 40 km", `Hausse de 12${N}% en 24${N}h sur 40${N}km`],
    ["350 $ + taxes, soit 19 980 $ *", `350${N}$ + taxes, soit 19 980${N}$${N}*`],
    ["Suite …", `Suite${N}…`],
    ["(voir la note *)", `(voir la note${N}*)`],
  ])("binds %s", (source, expected) => {
    expect(bindTypography(source)).toBe(expected);
    expect(bindTypography(expected)).toBe(expected);
  });

  it.each([
    "What is MCP? Ask Clara: it helps!",
    "$350 + tax for 12 months (50%)",
    "https://unpro.ca/mcp?utm_source=a&x=1 :root",
    "info@unpro.ca",
    "12,5 et 3.14",
    "2026-12-29 12:41",
    "mot **gras** et 3 * 4",
    "H2Y 1H1",
    "514 555 1234",
    "12 heures, 5 minutes, 3 maisons",
  ])("leaves %s unchanged", source => {
    expect(bindTypography(source)).toBe(source);
  });

  it("never changes the number of characters or adds a space", () => {
    const source = "Prix : 350 $ ! « Oui » ? 12 %";
    const shown = bindTypography(source);
    expect(shown).toHaveLength(source.length);
    expect(shown.replace(/\u00a0/g, " ")).toBe(source);
  });
});

describe("installSiteTypography", () => {
  let stop: (() => void) | undefined;
  afterEach(() => { stop?.(); stop = undefined; document.body.innerHTML = ""; });

  it("binds rendered text, split fragments and later updates, and leaves controls and code alone", async () => {
    document.body.innerHTML =
      '<h2 id="h">MCP : quelles différences?</h2>' +
      '<p id="f"><strong>Statut</strong> : en attente</p>' +
      '<p id="b"><span style="display:block">Bloc</span> : suite</p>' +
      '<pre id="pre">a ? b : c</pre><code id="code">x : y</code>' +
      '<textarea id="ta">Bonjour : test</textarea><input id="in" value="Bonjour : test" />' +
      '<p id="raw" data-typo-raw>Brut : intact</p>';
    stop = installSiteTypography();
    const text = (id: string) => document.getElementById(id)!.textContent;
    expect(text("h")).toBe(`MCP${N}: quelles différences?`);
    expect(text("f")).toBe(`Statut${N}: en attente`);
    expect(text("b")).toBe("Bloc : suite");
    expect(text("pre")).toBe("a ? b : c");
    expect(text("code")).toBe("x : y");
    expect(text("raw")).toBe("Brut : intact");
    expect((document.getElementById("ta") as HTMLTextAreaElement).value).toBe("Bonjour : test");
    expect((document.getElementById("in") as HTMLInputElement).value).toBe("Bonjour : test");

    const added = document.createElement("p");
    added.append("30", " %");
    document.body.append(added);
    document.getElementById("h")!.firstChild!.nodeValue = "Clara répond : vraiment ?";
    await flush();
    expect(added.textContent).toBe(`30${N}%`);
    expect(text("h")).toBe(`Clara répond${N}: vraiment${N}?`);
  });
});

describe("durable content rule", () => {
  it("is installed for the whole app", () => {
    expect(readFileSync("src/main.tsx", "utf8")).toMatch(/installSiteTypography\(\)/);
  });

  it("keeps the MCP page copy bound at the source in both languages", () => {
    const strings: string[] = [];
    const collect = (value: unknown) => {
      if (typeof value === "string") strings.push(value);
      else if (value && typeof value === "object") Object.values(value).forEach(collect);
    };
    collect(MCP_COPY);
    expect(strings.length).toBeGreaterThan(50);
    expect(strings.filter(s => bindTypography(s) !== s)).toEqual([]);
    expect(MCP_COPY.fr.comparisonTitle).toBe(`SEO, AEO, GEO et MCP${N}: quelles différences?`);
  });

  it("never lets a heading break inside a word", () => {
    const hits = readFileSync("src/index.css", "utf8").match(/\bh[1-6][^{}]*\{[^}]*word-break:\s*break-all/g);
    expect(hits).toBeNull();
  });
});

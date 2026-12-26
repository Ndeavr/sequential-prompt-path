import { describe, expect, it } from "vitest";
import { tableRows, textRows } from "../pages/pro/readLeadFiles";

describe("private contractor lead import", () => {
  it("maps bilingual headings without treating an unknown sale as lost", () => {
    const rows = tableRows([
      ["Prénom", "Nom", "Téléphone", "Service", "Sold"],
      ["Anne", "Test", "5145550100", "Peinture", "Oui"],
      ["Bob", "Demo", "5145550101", "Plumbing", "Not sold"],
      ["Chris", "Test", "", "Roofing", ""],
    ]);
    expect(rows.map((x) => x.status)).toEqual(["sold", "lost", "unknown"]);
    expect(rows[0].client_name).toBe("Anne Test");
    expect(rows[0]).not.toHaveProperty("attestation");
  });
  it("keeps phone and email together and preserves names from OCR", () => {
    const rows = textRows(
      "Test Mobile 514-555-0100\nqa@example.test\nTest B 514-555-0101 Non vendu",
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      client_name: "Test Mobile",
      client_email: "qa@example.test",
    });
    expect(rows[1].status).toBe("lost");
  });
  it("does not make a lead out of a page without contact details", () => {
    expect(textRows("Page 3 of 4")).toEqual([]);
  });
});

it("keeps invitation evidence distinct from sale status and transfer permission", () => {
  const result = tableRows([
    ["Nom", "Courriel", "Vendu", "Preuve invitation UNPRO", "Langue"],
    ["Test", "a@example.test", "Oui", "", "fr"],
    ["Demo", "b@example.test", "Non", "2026-12-25 ref 1", "en"],
  ]);
  expect(result[0]).toMatchObject({
    status: "sold",
    invitation_proof: "",
    invitation_lang: "fr",
  });
  expect(result[1]).toMatchObject({
    status: "lost",
    invitation_proof: "2026-12-25 ref 1",
    invitation_lang: "en",
  });
  expect(result[1]).not.toHaveProperty("attestation");
});

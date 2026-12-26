import { describe, expect, it } from "vitest";
import { tableRows, textRows } from "../pages/pro/readLeadFiles";

describe("private contractor lead import", () => {
  it("maps bilingual headings without treating an unknown sale as lost", () => {
    const rows = tableRows([
      ["Prénom", "Nom", "Téléphone", "Service", "Sold"],
      ["Anne", "Test", "5145550100", "Peinture", "Oui"],
      ["Bob", "Demo", "5145550101", "Plumbing", "Not sold"],
      ["Chris", "Test", "", "Roofing", ""]
    ]);
    expect(rows.map(x => x.status)).toEqual(["sold", "lost", "unknown"]);
    expect(rows[0].client_name).toBe("Anne Test");
    expect(rows[0]).not.toHaveProperty("attestation");
  });
  it("keeps phone and email together and preserves names from OCR", () => {
    const rows = textRows("Test Mobile 514-555-0100\nqa@example.test\nTest B 514-555-0101 Non vendu");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({client_name:"Test Mobile",client_email:"qa@example.test"});
    expect(rows[1].status).toBe("lost");
  });
  it("does not make a lead out of a page without contact details", () => {
    expect(textRows("Page 3 of 4")).toEqual([]);
  });
});

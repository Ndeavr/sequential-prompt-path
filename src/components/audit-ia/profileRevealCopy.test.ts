import { describe, expect, it } from "vitest";
import { buildProfileRevealCopy } from "./profileRevealCopy";

describe("free copy of public UNPRO preview", () => {
  it("only exports visible public facts and safely escapes user strings", () => {
    const html = buildProfileRevealCopy({
      name: '<script>alert("x")</script>', matched: true, trade: "Peinture", city: "Laval",
      facts: [
        { key: "reviews", value: "12 avis · 4.5/5", source: "Google" },
        { key: "website", value: "example.com" },
        { key: "email", value: "PRIVATE_EMAIL" },
        { key: "phone", value: "PRIVATE_PHONE" },
        { key: "rbq", value: "PENDING_RBQ", provenance: "pending" },
      ],
    });
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("12 avis");
    expect(html).toContain("example.com");
    expect(html).not.toMatch(/<script>|PRIVATE_EMAIL|PRIVATE_PHONE|PENDING_RBQ/);
    expect(html).toContain("ne constitue pas une activation");
  });
  it("distinguishes an unresolved company and suppresses unmatched facts", () => {
    const html = buildProfileRevealCopy({ name: "Entreprise démo", matched: false, trade: "Toiture", city: "Laval", facts: [{ key: "website", value: "example.com" }] });
    expect(html).toContain("non vérifiées");
    expect(html).not.toContain("example.com");
  });
});

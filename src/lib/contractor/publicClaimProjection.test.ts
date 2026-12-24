import { describe, expect, it } from "vitest";
import { publicClaimProjection } from "./publicClaimProjection";
import { resolveClaimEntry } from "./claimEntry";

describe("public claim projection", () => {
  it("keeps only public preview fields, never ownership, contacts or tokens", () => {
    const c = publicClaimProjection({ contractor: { id: "synthetic", business_name: "Entreprise Exemple", city: "Laval", specialty: "Peinture", public_status: "published_pending_verification", user_id: "private-owner", email: "private@example.test", token: "private" } });
    expect(c).toEqual({ id: "synthetic", business_name: "Entreprise Exemple", city: "Laval", specialty: "Peinture", public_status: "published_pending_verification" });
    expect(resolveClaimEntry({ slug: "entreprise-exemple", search: new URLSearchParams(), contractor: c, viewerUserId: "private-owner" }).kind).toBe("already_attached");
  });
  it("missing published profile stays absent", () => {
    expect(publicClaimProjection(null)).toBeNull();
    expect(publicClaimProjection({ contractor: { id: "synthetic", business_name: " " } })).toBeNull();
  });
});
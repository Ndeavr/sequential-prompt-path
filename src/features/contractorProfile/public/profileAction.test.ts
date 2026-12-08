import { describe, expect, it } from "vitest";
import { publicProfileAction } from "./profileAction";

describe("public profile next action", () => {
  it("keeps ISR on the existing context-resuming calendar", () => {
    expect(publicProfileAction({ id: "synthetic-isr", slug: "isolation-solution-royal", booking_enabled: true, is_accepting_appointments: true })).toEqual({ kind: "booking", href: "/dashboard/book/synthetic-isr", label: "Planifier mon inspection" });
  });
  it("never offers a booking when either operational flag is absent or false", () => {
    for (const flags of [{}, { booking_enabled: true }, { booking_enabled: false, is_accepting_appointments: true }, { booking_enabled: true, is_accepting_appointments: false }]) {
      expect(publicProfileAction({ id: "synthetic", slug: "synthetic-painting", phone: "5145550100", ...flags })).toEqual({ kind: "contact", href: "tel:5145550100", label: "Appeler l’entreprise" });
    }
  });
  it("does not fabricate a contact and rejects unsafe website links", () => {
    expect(publicProfileAction({ slug: "synthetic" })).toBeNull();
    expect(publicProfileAction({ website: "https://user:password@example.com" })).toBeNull();
  });
});
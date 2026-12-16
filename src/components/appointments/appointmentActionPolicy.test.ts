import { describe, expect, it } from "vitest";
import { canConfirmAppointment } from "./appointmentActionPolicy";

describe("homeowner appointment actions", () => {
  it("never lets a homeowner confirm an unaccepted request", () => {
    expect(canConfirmAppointment("homeowner", "requested", false, false)).toBe(false);
    expect(canConfirmAppointment("homeowner", "scheduled", false, false)).toBe(false);
    expect(canConfirmAppointment("homeowner", "reschedule_requested", false, true)).toBe(false);
  });

  it("only offers confirmation after contractor acceptance, once", () => {
    expect(canConfirmAppointment("homeowner", "confirmed", false, true)).toBe(true);
    expect(canConfirmAppointment("homeowner", "scheduled", false, true)).toBe(true);
    expect(canConfirmAppointment("homeowner", "confirmed", true, true)).toBe(false);
    expect(canConfirmAppointment("homeowner", "cancelled", false, true)).toBe(false);
  });

  it("preserves the contractor's ability to accept a pending request", () => {
    expect(canConfirmAppointment("contractor", "requested", false, false)).toBe(true);
    expect(canConfirmAppointment("contractor", "requested", false, true)).toBe(false);
    expect(canConfirmAppointment("contractor", "completed", false, false)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { emailDeliveryCounts, emailProviderResult } from "../../supabase/functions/_shared/emailProviderResult";

describe("email provider evidence", () => {
  it("never counts sent as delivered", () => {
    expect(emailDeliveryCounts([{ status: "sent" }, { status: "sent" }, { status: "delivered" }])).toEqual({ sent: 2, delivered: 1, failed: 0, bounced: 0 });
  });
  it("does not retry authentication or scope refusals", () => {
    expect(emailProviderResult(401, { message: "invalid credentials" })).toMatchObject({ accepted: false, retryable: false });
    expect(emailProviderResult(403, { message: "restricted scope" })).toMatchObject({ accepted: false, retryable: false });
  });
  it("requires a provider id before reporting acceptance, never claims delivery", () => {
    expect(emailProviderResult(200, {})).toMatchObject({ accepted: false, providerId: null });
    expect(emailProviderResult(200, { id: "synthetic-receipt" })).toMatchObject({ accepted: true, code: "provider_accepted" });
  });
});
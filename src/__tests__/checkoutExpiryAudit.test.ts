import { describe, expect, it } from "vitest";
import { classifyExpiryAudit, parseExpiryAuditIds, type ExpiryAuditRow, type ExpiryAuditSession } from "../../supabase/functions/_shared/checkoutExpiryAudit";
import { UNPRO_STRIPE_ACCOUNT_ID } from "../../supabase/functions/_shared/unproStripe";

const id = "cs_live_synthetic123";
const row: ExpiryAuditRow = {stripe_checkout_session_id:id,plan_code:"entry_pack_350",checkout_status:"open",payment_status:"unpaid",amount_total:35000,currency:"cad",paid_at:null};
const session: ExpiryAuditSession = {id,livemode:true,status:"expired",payment_status:"unpaid",amount_total:35000,currency:"cad",metadata:{platform:"unpro",brand:"unpro"}};
const classify = (r = row, s = session, account = UNPRO_STRIPE_ACCOUNT_ID) => classifyExpiryAudit(account,id,r,s);
describe("exact checkout expiry audit", () => {
  it("allows bounded, unique LIVE IDs only", () => {
    expect(parseExpiryAuditIds([id])).toEqual([id]);
    for (const bad of [null, [], [id,id], ["cs_test_example"], ["cs_live_bad/path"], Array.from({length:26},(_,i)=>"cs_live_example"+i)]) expect(parseExpiryAuditIds(bad)).toBeNull();
  });
  it("verifies an exact expired unpaid session", () => expect(classify()).toBe("verified_expired_unpaid"));
  it("rejects wrong account, mismatched identity and test mode", () => {
    expect(classify(row,session,"acct_other")).toBe("wrong_account");
    expect(classify(row,{...session,id:"cs_live_other"})).toBe("identity_mismatch");
    expect(classify(row,{...session,livemode:false})).toBe("identity_mismatch");
  });
  it("never treats paid or settled records as eligible", () => {
    expect(classify({...row,payment_status:"paid"})).toBe("local_state_ineligible");
    expect(classify({...row,paid_at:"2026-01-01"})).toBe("local_state_ineligible");
    expect(classify({...row,checkout_status:"expired"})).toBe("local_state_ineligible");
    expect(classify(row,{...session,payment_status:"paid"})).toBe("stripe_state_ineligible");
    expect(classify(row,{...session,status:"complete"})).toBe("stripe_state_ineligible");
  });
  it("rejects different plan, metadata, currency and amount", () => {
    expect(classify({...row,plan_code:"other"})).toBe("wrong_plan");
    expect(classify(row,{...session,metadata:null})).toBe("metadata_unverified");
    expect(classify(row,{...session,metadata:{platform:"unpro",brand:"isr"}})).toBe("metadata_unverified");
    expect(classify(row,{...session,currency:"usd"})).toBe("amount_or_currency_mismatch");
    expect(classify(row,{...session,amount_total:40241})).toBe("amount_or_currency_mismatch");
  });
});

// Pure, fail-closed guards for an admin-only read-only expiry audit.
import { checkUnproMetadata, UNPRO_STRIPE_ACCOUNT_ID } from "./unproStripe.ts";

export interface ExpiryAuditRow {
  stripe_checkout_session_id: string;
  plan_code: string | null;
  checkout_status: string | null;
  payment_status: string | null;
  amount_total: number | null;
  currency: string | null;
  paid_at: string | null;
}

export interface ExpiryAuditSession {
  id: string;
  livemode: boolean;
  status: string | null;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  metadata: Record<string, string> | null;
}

export function parseExpiryAuditIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 25) return null;
  if (!value.every((id) => typeof id === "string" && /^cs_live_[A-Za-z0-9]+$/.test(id) && id.length <= 255)) return null;
  if (new Set(value).size !== value.length) return null;
  return value;
}

export function classifyExpiryAudit(
  accountId: string,
  id: string,
  row: ExpiryAuditRow,
  session: ExpiryAuditSession,
): string {
  if (accountId !== UNPRO_STRIPE_ACCOUNT_ID) return "wrong_account";
  if (!parseExpiryAuditIds([id]) || row.stripe_checkout_session_id !== id || session.id !== id || !session.livemode) return "identity_mismatch";
  if (row.plan_code !== "entry_pack_350") return "wrong_plan";
  if (row.checkout_status !== "open" || row.payment_status !== "unpaid" || row.paid_at !== null) return "local_state_ineligible";
  if (session.status !== "expired" || session.payment_status !== "unpaid") return "stripe_state_ineligible";
  if (!checkUnproMetadata(session.metadata).ok) return "metadata_unverified";
  if (row.currency !== "cad" || session.currency !== "cad" || row.amount_total === null || row.amount_total <= 0 || row.amount_total !== session.amount_total) return "amount_or_currency_mismatch";
  return "verified_expired_unpaid";
}

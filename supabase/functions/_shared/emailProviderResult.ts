/** Provider acceptance is not delivery. Never persist raw provider payloads. */
export function emailProviderResult(status: number, body: unknown) {
  const obj = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const providerId = typeof obj.id === "string" && obj.id.trim() ? obj.id : null;
  const accepted = status >= 200 && status < 300 && providerId !== null;
  return { accepted, providerId: accepted ? providerId : null, retryable: ![401, 403].includes(status) && status >= 500,
    code: accepted ? "provider_accepted" : [401, 403].includes(status) ? "provider_auth_or_scope_refused" : status >= 200 && status < 300 ? "provider_acceptance_unconfirmed" : "provider_request_failed" };
}

export function emailDeliveryCounts(rows: Array<{ status: string }>) {
  return { sent: rows.filter(r => r.status === "sent").length, delivered: rows.filter(r => r.status === "delivered").length,
    failed: rows.filter(r => ["failed", "email_failed", "dlq"].includes(r.status)).length, bounced: rows.filter(r => r.status === "bounced").length };
}
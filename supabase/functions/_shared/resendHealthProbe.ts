// UNPRO — single Resend health probe shared by every health surface.
//
// Routes like the canonical sender: a `lovc_` connector key goes through the
// connector gateway, a native key goes to the provider. A send-only key is
// confirmed with the no-send authentication probe (empty POST /emails).
// Never green without a 2xx read; delivery is never asserted here: it only
// comes from provider events. Nothing derived from the key is ever returned.
import { classifyResendAuthProbe, classifyResendProbe, type HealthLevel, type ResendAuthProbe } from "./providerHealthSemantics.ts";

const GATEWAY = "https://connector-gateway.lovable.dev/resend";
const DIRECT = "https://api.resend.com";

export type ResendHealth = {
  level: HealthLevel;
  code: string;
  message: string;
  auth: ResendAuthProbe;
  introspection_available: boolean;
  route: "lovable_gateway" | "resend_direct" | "none";
  http_status: number | null;
  auth_probe_http_status: number | null;
  domains: Array<{ name: string; status: string }>;
  /** Always false: a health probe cannot prove that an email was delivered. */
  delivery_confirmed: false;
  latency_ms: number;
};

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export async function probeResendHealth(input: {
  resendKey?: string | null;
  lovableKey?: string | null;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}): Promise<ResendHealth> {
  const started = Date.now();
  const key = (input.resendKey ?? "").trim();
  const lovable = (input.lovableKey ?? "").trim();
  const doFetch: FetchLike = input.fetchImpl ?? ((u, i) => fetch(u, i));
  const base = { domains: [], delivery_confirmed: false as const, http_status: null, auth_probe_http_status: null };
  const done = (r: Omit<ResendHealth, "latency_ms">): ResendHealth => ({ ...r, latency_ms: Date.now() - started });

  if (!key) {
    return done({ ...base, level: "red", code: "MISSING_CREDENTIALS", message: "Clé Resend absente.", auth: "unknown", introspection_available: false, route: "none" });
  }
  const viaGateway = key.startsWith("lovc_");
  const route = viaGateway ? "lovable_gateway" as const : "resend_direct" as const;
  if (viaGateway && !lovable) {
    return done({ ...base, level: "red", code: "MISSING_GATEWAY_KEY", message: "Clé de passerelle absente : la connexion Resend ne peut pas être appelée.", auth: "unknown", introspection_available: false, route });
  }
  const call = (path: string, init: RequestInit = {}) => {
    const headers: Record<string, string> = viaGateway
      ? { Authorization: `Bearer ${lovable}`, "X-Connection-Api-Key": key, "Content-Type": "application/json" }
      : { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
    const signal = typeof AbortSignal !== "undefined" && typeof (AbortSignal as any).timeout === "function"
      ? AbortSignal.timeout(input.timeoutMs ?? 8000) : undefined;
    return doFetch(`${viaGateway ? GATEWAY : DIRECT}${path}`, { ...init, headers, ...(signal ? { signal } : {}) });
  };

  let status: number | null = null;
  let body: unknown = null;
  try {
    const r = await call("/domains");
    status = r.status;
    const text = await r.text();
    try { body = JSON.parse(text); } catch { body = text; }
  } catch {
    return done({ ...base, level: "yellow", code: "UNKNOWN_STATE", message: "Fournisseur d'envoi injoignable : état indéterminé.", auth: "unknown", introspection_available: false, route });
  }

  const verdict = classifyResendProbe({ keyPresent: true, httpStatus: status, responseBody: body });

  if (verdict.code === "OK") {
    const list = Array.isArray((body as any)?.data) ? (body as any).data : [];
    const domains = list.map((d: any) => ({ name: String(d?.name ?? ""), status: String(d?.status ?? "") }));
    const verified = domains.some((d: { status: string }) => d.status === "verified");
    return done({
      ...base, domains, http_status: status, auth: "authenticated", introspection_available: true, route,
      level: verified ? "green" : "yellow",
      code: verified ? "OK" : "NO_VERIFIED_DOMAIN",
      message: verified ? "Clé acceptée et domaine d'envoi vérifié; livraison non mesurée par cette sonde." : "Clé acceptée, aucun domaine d'envoi vérifié.",
    });
  }

  if (verdict.code === "SENDING_CAPABLE_RESTRICTED_KEY") {
    let authHttp: number | null = null;
    let auth: ResendAuthProbe = "unknown";
    try {
      const ar = await call("/emails", { method: "POST", body: "{}" });
      authHttp = ar.status;
      auth = classifyResendAuthProbe(ar.status, await ar.text());
    } catch { auth = "unknown"; }
    if (auth === "rejected") {
      return done({ ...base, http_status: status, auth_probe_http_status: authHttp, level: "red", code: "INVALID_AUTH", message: "Authentification d'envoi refusée par le fournisseur.", auth, introspection_available: false, route });
    }
    return done({
      ...base, http_status: status, auth_probe_http_status: authHttp, auth, introspection_available: false, route,
      level: "yellow",
      code: auth === "authenticated" ? "SENDING_CAPABLE_RESTRICTED_KEY" : "AUTH_UNKNOWN",
      message: auth === "authenticated"
        ? "Clé d'envoi restreinte authentifiée (sonde sans envoi); domaine et livraison non vérifiables avec cette clé."
        : "Clé d'envoi restreinte : authentification non confirmée.",
    });
  }

  return done({
    ...base, http_status: status, level: verdict.level, code: verdict.code, message: verdict.message,
    auth: verdict.code === "INVALID_AUTH" ? "rejected" : "unknown", introspection_available: false, route,
  });
}

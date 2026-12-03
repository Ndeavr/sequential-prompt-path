import type { ToolContext } from "@lovable.dev/mcp-js";

type RuntimeGlobals = typeof globalThis & {
  Deno?: { env?: { get?: (name: string) => string | undefined } };
  process?: { env?: Record<string, string | undefined> };
};
function env(name: string): string | undefined {
  const g = globalThis as RuntimeGlobals;
  return (g.Deno?.env?.get?.(name) ?? g.process?.env?.[name])?.trim() || undefined;
}

/**
 * Calls an existing admin-only edge function as the verified OAuth caller.
 * Admin role, quota, CASL and suppression are enforced server-side; this
 * helper never holds a privileged key.
 */
export async function callAdminFunction(ctx: ToolContext, fn: "outreach-quota-status" | "enrich-official-website" | "import-contractors", body: Record<string, unknown>) {
  if (!ctx.isAuthenticated()) return { status: 401, data: { ok: false, error: "authentication_required" } };
  const token = ctx.getToken();
  const base = (env("SUPABASE_URL") ?? env("VITE_SUPABASE_URL"))?.replace(/\/+$/, "");
  const key = env("SUPABASE_ANON_KEY") ?? env("VITE_SUPABASE_PUBLISHABLE_KEY") ?? "";
  if (!token || !base) return { status: 503, data: { ok: false, error: "server_configuration_unavailable" } };
  const res = await fetch(`${base}/functions/v1/${fn}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({ ok: false, error: "invalid_response" }))) as Record<string, unknown>;
  if (res.status === 401) return { status: 401, data: { ok: false, error: "admin_access_required" } };
  if (res.status === 403) return { status: 403, data: { ok: false, error: data?.refused === "not_designated_sender" ? "not_designated_sender" : "admin_access_required" } };
  return { status: res.status, data };
}

export function asResult(r: { status: number; data: Record<string, unknown> }) {
  const isError = r.status >= 400 && r.status !== 409;
  return {
    content: [{ type: "text" as const, text: JSON.stringify(r.data) }],
    structuredContent: { http_status: r.status, result: JSON.parse(JSON.stringify(r.data)) },
    ...(isError ? { isError: true } : {}),
  };
}

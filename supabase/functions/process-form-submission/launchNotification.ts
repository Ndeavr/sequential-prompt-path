import { z } from "https://esm.sh/zod@3.23.8";

const FORM_TYPE = "launch_notification";
const bodySchema = z.object({
  action: z.literal("capture_launch_notification"),
  first_name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  source_page: z.string().max(80).regex(/^\/(?:en\/)?(?:404|reno-bulles|maintenance|indisponible|unavailable|coming-soon)$/),
  locale: z.enum(["fr", "en"]),
  consent: z.literal(true),
  hp: z.string().max(200).optional(),
}).strict();

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

/** Canonical form register only. No email queue, CRM promotion or account creation. */
export async function captureLaunchNotification(req: Request, raw: unknown, db: any): Promise<Response> {
  const origin = req.headers.get("Origin") || "";
  const allowed = origin === "https://unpro.ca" || origin === "https://www.unpro.ca"
    || origin === "https://unpro.lovable.app"
    || origin === "https://id-preview--ba1eabf3-fd1c-40fe-9856-3812a70f9869.lovable.app"
    || /^http:\/\/localhost(?::\d+)?$/.test(origin);
  const headers = { "Content-Type": "application/json", "Access-Control-Allow-Origin": allowed ? origin : "https://unpro.ca", "Vary": "Origin" };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (!allowed) return json({ ok: false, error: "origin_not_allowed" }, 403);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return json({ ok: false, error: "invalid_input" }, 400);
  const b = parsed.data;
  if (b.hp) return json({ ok: false, error: "rejected" }, 422);

  // A stable primary key fences simultaneous/reloaded retries without a new table/index.
  // Hash is server-only and never exposed in the receipt.
  const hash = await digest(`${FORM_TYPE}:v1:${b.email}:${b.source_page}`);
  const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  const { data: existing, error: readError } = await db.from("form_submissions")
    .select("reference_code").eq("id", id).eq("form_type", FORM_TYPE).maybeSingle();
  if (readError) return json({ ok: false, error: "unavailable" }, 503);
  if (existing?.reference_code) return json({ ok: true, reference_code: existing.reference_code });

  const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const ipHash = await digest(`${FORM_TYPE}:${ip}`);
  const { count, error: rateError } = await db.from("form_submissions")
    .select("id", { count: "exact", head: true }).eq("form_type", FORM_TYPE)
    .contains("payload", { ip_hash: ipHash }).gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if (rateError || count === null) return json({ ok: false, error: "unavailable" }, 503);
  if (count >= 5) return json({ ok: false, error: "rate_limited" }, 429);

  const { error: writeError } = await db.from("form_submissions").upsert({
    id, form_type: FORM_TYPE, status: "notification_requested", first_name: b.first_name, email: b.email,
    source_page: b.source_page,
    payload: { consent: true, consent_scope: "one_launch_notification", consent_version: "launch-v1",
      consent_text: b.locale === "fr" ? "J’accepte de recevoir uniquement un courriel à l’ouverture de cette page. Aucun autre message commercial."
        : "I agree to receive only one email when this page opens. No other marketing messages.",
      consent_at: new Date().toISOString(), locale: b.locale, ip_hash: ipHash, marketing_opt_in: false },
  }, { onConflict: "id", ignoreDuplicates: true });
  if (writeError) return json({ ok: false, error: "unavailable" }, 503);
  const { data: saved, error: confirmError } = await db.from("form_submissions")
    .select("reference_code").eq("id", id).eq("form_type", FORM_TYPE).maybeSingle();
  if (confirmError || !saved?.reference_code) return json({ ok: false, error: "unconfirmed" }, 503);
  return json({ ok: true, reference_code: saved.reference_code });
}
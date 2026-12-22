/**
 * UNPRO — send-otp
 * Code de vérification par texto (Twilio via la passerelle).
 * Le code est haché, stocké dans otp_codes, limité par téléphone et par IP.
 *
 * Contrat de réponse (toujours HTTP 200) :
 *   { ok: true }                                        → accepté par le fournisseur (SID reçu)
 *   { ok: false, fallback: true, code: "rate_limit" }   → limite atteinte
 *   { ok: false, fallback: true, code: "unavailable" }  → tout autre refus ou erreur
 * La réponse ne dépend jamais de l'existence d'un compte.
 * Aucun code, corps, secret ni numéro complet n'est journalisé.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";
const OTP_TTL_SECONDS = 300;
const PHONE_LIMIT = 3;        // max sends per phone per 10 min
const PHONE_WINDOW_MS = 10 * 60_000;
const IP_LIMIT = 10;          // max sends per IP per hour
const IP_WINDOW_MS = 60 * 60_000;
const REFUSED_STATUSES = new Set(["failed", "undelivered", "canceled"]);

type FallbackCode = "rate_limit" | "unavailable";

function json(d: unknown) {
  return new Response(JSON.stringify(d), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fallback(code: FallbackCode, reason: string, tail = "----") {
  // Journal masqué : motif interne et 4 derniers chiffres seulement.
  console.error(`[send-otp] ${code} reason=${reason} to=***${tail}`);
  return json({ ok: false, fallback: true, code });
}

function normalizePhone(raw: unknown): string | null {
  const text = typeof raw === "string" ? raw.trim() : "";
  const digits = text.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (/^\+\d{10,15}$/.test(text)) return text;
  return null;
}

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function genCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return n.toString().padStart(6, "0");
}

/** Texto court, GSM-7 strict (aucun accent hors jeu de base, aucun emoji), un seul segment. */
function otpSms(code: string): string {
  return `UNPRO: votre code est ${code}. Valide 5 min. Ne le partagez pas.`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  let tail = "----";

  try {
    if (req.method !== "POST") return fallback("unavailable", "method");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const TWILIO_API_KEY = Deno.env.get("TWILIO_API_KEY");
    // Expéditeur explicite : le service de messagerie n'a aucun numéro (erreur fournisseur 21704).
    const FROM = (Deno.env.get("TWILIO_FROM_NUMBER") ?? "").trim();
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!LOVABLE_API_KEY || !TWILIO_API_KEY || !SUPABASE_URL || !SERVICE_ROLE) {
      return fallback("unavailable", "config_missing");
    }
    if (!/^\+\d{10,15}$/.test(FROM)) return fallback("unavailable", "sender_missing");

    const body = await req.json().catch(() => ({}));
    if (body?.action === "delivery_capabilities") return json({ smsLink: true });
    const phone = normalizePhone(body?.phone);
    if (!phone) return fallback("unavailable", "invalid_phone");
    tail = phone.slice(-4);

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const sb = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // ── Rate limit (phone & IP) ──
    const now = Date.now();
    for (const [key, scope, limit, windowMs] of [
      [`phone:${phone}`, "phone", PHONE_LIMIT, PHONE_WINDOW_MS],
      [`ip:${ip}`, "ip", IP_LIMIT, IP_WINDOW_MS],
    ] as const) {
      const { data: row, error: rlErr } = await sb.from("otp_rate_limits").select("*").eq("key", key).maybeSingle();
      if (rlErr) return fallback("unavailable", `rate_limit_read_${scope}`, tail);
      if (row) {
        const age = now - new Date(row.window_start).getTime();
        if (age < windowMs) {
          if (row.count >= limit) return fallback("rate_limit", `limit_${scope}`, tail);
          await sb.from("otp_rate_limits").update({ count: row.count + 1 }).eq("key", key);
        } else {
          await sb.from("otp_rate_limits").update({ window_start: new Date().toISOString(), count: 1 }).eq("key", key);
        }
      } else {
        await sb.from("otp_rate_limits").insert({ key, scope, count: 1 });
      }
    }

    // ── Invalidate previous unconsumed codes ──
    await sb.from("otp_codes")
      .update({ consumed_at: new Date().toISOString() })
      .eq("phone", phone)
      .is("consumed_at", null);

    // ── Generate + store ──
    const linkMode = body.delivery === "link";
    const code = linkMode ? crypto.randomUUID() : genCode();
    const code_hash = await sha256(linkMode ? `sms-link:${code}` : `${phone}:${code}`);
    const expires_at = new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString();

    const { error: insErr } = await sb.from("otp_codes")
      .insert({ phone, code_hash, expires_at, ip });
    if (insErr) return fallback("unavailable", "code_store", tail);

    // Un code qui n'a pas été accepté par le fournisseur ne doit pas rester utilisable.
    const revoke = () => sb.from("otp_codes")
      .update({ consumed_at: new Date().toISOString() })
      .eq("phone", phone).eq("code_hash", code_hash);

    // ── Send via Twilio (expéditeur explicite) ──
    const suffix = typeof body.resume === "string" && /^reno(?:-(fr|en)[012][01])?$/.test(body.resume)
      ? "?resume=" + body.resume : "";
    const smsBody = linkMode
      ? `UNPRO : connexion https://unpro.ca/login${suffix}#sms=${code} Valide 5 min. Ne partagez pas ce lien.`
      : otpSms(code);
    const journal = (sid: string | null, status: string) => sb.from("sms_messages").insert({
      message_sid: sid,
      phone_number: phone,
      direction: "outbound",
      message_body: linkMode ? "UNPRO : lien de connexion [masqué]" : smsBody.replace(code, "******"),
      status,
      provider: "twilio",
      purpose: "otp",
    });

    let twRes: Response;
    try {
      twRes = await fetch(`${GATEWAY_URL}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "X-Connection-Api-Key": TWILIO_API_KEY,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ To: phone, From: FROM, Body: smsBody }),
      });
    } catch (_e) {
      await revoke();
      await journal(null, "failed");
      return fallback("unavailable", "provider_network", tail);
    }

    const twData = await twRes.json().catch(() => ({}));
    const sid = typeof twData?.sid === "string" && /^(SM|MM)[0-9a-f]{32}$/i.test(twData.sid) ? twData.sid : null;
    const status = typeof twData?.status === "string" ? twData.status : "";
    const accepted = twRes.ok && !!sid && !REFUSED_STATUSES.has(status) && !twData?.error_code;

    await journal(sid, accepted ? (status || "queued") : "failed");

    if (!accepted) {
      await revoke();
      if (twRes.status === 429) return fallback("rate_limit", "provider_429", tail);
      const why = !twRes.ok
        ? `provider_http_${twRes.status}_code_${Number(twData?.code) || 0}`
        : !sid ? "provider_no_sid" : `provider_status_${status || "unknown"}_code_${Number(twData?.error_code) || 0}`;
      return fallback("unavailable", why, tail);
    }

    return json({ ok: true, delivery: linkMode ? "link" : "code" });
  } catch (e) {
    return fallback("unavailable", `exception_${e instanceof Error ? e.name : "unknown"}`, tail);
  }
});

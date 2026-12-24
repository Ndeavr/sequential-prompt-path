// Send a prospect SMS (variant A/B/C) via Twilio connector.
// Admin only. Builds copy from the exact templates in the brief.
import { ACTIVATION_DAILY_COPY } from "../_shared/activationDaily.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Variant = "A" | "B" | "C" | "auto";

function buildSms(variant: "A" | "B" | "C", p: { company: string; service: string; city: string; link: string }) {
  const linkLine = p.link;
  if (variant === "A") {
    return `${p.company} —

Tes prochains clients utilisent déjà ChatGPT. Et ton entreprise?

UNPRO aide ton entreprise à se faire découvrir à l’ère de l’IA. Clara qualifie les besoins et réserve des rendez-vous exclusifs.

${linkLine}

Activation : ${ACTIVATION_DAILY_COPY.fr.sms}

STOP = arrêter`;
  }
  if (variant === "B") {
    return `${p.company} —

Tes prochains clients utilisent déjà ChatGPT. Et ton entreprise?

Les bons clients, au bon moment, directement dans ton agenda. Bienvenue dans l’ère de l’IA.

${linkLine}

Activation : ${ACTIVATION_DAILY_COPY.fr.sms}

STOP = arrêter`;
  }
  return `${p.company} —

UNPRO aide ton entreprise à se faire découvrir à l’ère de l’IA. Clara qualifie les besoins et réserve des rendez-vous exclusifs pour ${p.service} à ${p.city}.

${linkLine}

Activation : ${ACTIVATION_DAILY_COPY.fr.sms}

STOP = arrêter`;
}

function pickAutoVariant(): "A" | "B" | "C" {
  const r = Math.random();
  if (r < 0.34) return "A";
  if (r < 0.67) return "B";
  return "C";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const supabaseAuth = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } },
    );
    const { data: userData, error: userErr } = await supabaseAuth.auth.getUser();
    const userId = userData?.user?.id;
    if (userErr || !userId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Admin check
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: corsHeaders });
    }

    const body = await req.json();
    const prospectId: string | undefined = body.prospect_page_id;
    const phoneIn: string | undefined = body.phone;
    const variantIn: Variant = body.variant ?? "auto";
    const dryRun: boolean = !!body.dry_run;

    let prospect: any = null;
    if (prospectId) {
      const { data } = await supabase.from("prospect_pages").select("*").eq("id", prospectId).maybeSingle();
      prospect = data;
    }
    if (!prospect && body.slug) {
      const { data } = await supabase.from("prospect_pages").select("*").eq("slug", body.slug).maybeSingle();
      prospect = data;
    }
    if (!prospect) {
      return new Response(JSON.stringify({ error: "prospect_not_found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const phone = (phoneIn ?? prospect.phone ?? "").trim();
    if (!phone) {
      return new Response(JSON.stringify({ error: "missing_phone" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const variant = variantIn === "auto" ? pickAutoVariant() : variantIn;
    const linkSlug = prospect.slug;
    const shortLink = `go.unpro.ca/${linkSlug}`;
    const smsBody = buildSms(variant, {
      company: prospect.company_name,
      service: prospect.service ?? "vos services",
      city: prospect.city ?? "votre région",
      link: `https://${shortLink}`,
    });

    // Ensure short_link row exists
    await supabase.from("short_links").upsert({
      slug: linkSlug,
      target_path: `/pro/${linkSlug}`,
      prospect_page_id: prospect.id,
    }, { onConflict: "slug" });

    if (dryRun) {
      return new Response(JSON.stringify({ ok: true, dry_run: true, variant, sms_body: smsBody, short_link: shortLink }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Send via unified pipeline (sms_events_v2)
    const { sendSms } = await import("../_shared/twilioSend.ts");
    const result = await sendSms({
      to: phone,
      body: smsBody,
      message_type: "outreach",
      template_key: `prospect_variant_${variant}`,
      metadata: { prospect_page_id: prospect.id, variant, short_link: linkSlug },
    });
    const ok = result.status === "sending" || result.status === "sent" || result.status === "delivered";

    await supabase.from("sms_campaigns").insert({
      prospect_page_id: prospect.id,
      company_name: prospect.company_name,
      phone,
      sms_variant: variant,
      sms_body: smsBody,
      short_link: linkSlug,
      twilio_sid: result.twilio_sid,
      conversion_status: ok ? "sent" : "failed",
      error: ok ? null : (result.error_message ?? null),
    });

    return new Response(JSON.stringify({ ok, variant, event_id: result.event_id, status: result.status, twilio_sid: result.twilio_sid, error: result.error_message }), {
      status: ok ? 200 : 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

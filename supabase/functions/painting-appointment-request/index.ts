import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSms } from "../_shared/twilioSend.ts";
import { cleanText, dailyPaintingRequestId, exactPaintingContractor, normalizeCallbackPhone, paintingRequestSms, validPaintingPostal } from "../_shared/paintingRequest.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json({ error: "authentication_required" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user || !(user.email_confirmed_at || user.phone_confirmed_at)) return json({ error: "verified_account_required" }, 401);

    const body = await req.json().catch(() => ({}));
    const name = cleanText(body.name, 120), phone = normalizeCallbackPhone(body.phone);
    const rawPostal = cleanText(body.postal_code, 120);
    const postal = rawPostal.toUpperCase().replace(/[\s-]+/g, "");
    const description = cleanText(body.description, 1000);
    const city = cleanText(body.city, 100), preferred = cleanText(body.preferred_at, 40);
    const address = cleanText(body.address, 200);
    const email = cleanText(body.email ?? user.email, 320);
    const needsContactReview = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      !/^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTVWXYZ]\d[ABCEGHJ-NPRSTVWXYZ]\d$/.test(postal);
    const timestamp = Date.parse(preferred);
    const now = Date.now();
    if (body.contact_permission !== true || !name || !phone || !city || !description) return json({ error: "invalid_request" }, 400);
    const needsTimeReview = !Number.isFinite(timestamp) || timestamp <= now || timestamp > now + 90 * 86400000;
    const isTest = /^TEST(?:\s|:|$)/i.test(description);
    // Auth app metadata is server-managed. An ordinary account cannot send QA messages.
    if (isTest !== (user.app_metadata?.e2e_test === true)) return json({ error: "test_account_mismatch" }, 403);
    const source = isTest ? "painting_sms_qa" : "chatgpt_ads";
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    async function ownerFollowup(reason: string) {
      const id = await dailyPaintingRequestId(user.id, "owner:" + JSON.stringify([postal, address, phone, email, description, preferred]));
      const title = (isTest ? "TEST — " : "") + "Peinture à rappeler — " + reason;
      const details = [name, phone, email, address, city, rawPostal, description, needsTimeReview ? "Horaire à convenir" : new Date(timestamp).toISOString()].filter(Boolean).join("\n");
      const { error } = await admin.from("admin_notifications").insert({
        id, type: "painting_owner_followup", severity: "warning", title, body: details,
        payload_json: { source, is_test: isTest, contact_permission: true, user_id: user.id, reason }
      });
      if (error && error.code !== "23505") return json({error:"not_saved"},500);
      // Every real owner-routed request must alert the UNPRO operator by SMS too.
      // Reuse the privately configured founder destination; never accept it from the browser.
      const ownerSmsTo = (Deno.env.get("TWILIO_CALL_FORWARD_TO") ?? "").trim();
      if (!error && !isTest && /^\\+1[2-9]\\d{2}[2-9]\\d{6}$/.test(ownerSmsTo)) {
        try {
          const { data: priorSms, error: priorSmsError } = await admin.from("sms_events_v2").select("id")
            .eq("template_key", "painting_owner_followup")
            .eq("metadata->>painting_request_id", id)
            .limit(1);
          if (!priorSmsError && !(priorSms ?? []).length) {
            await sendSms({
              to: ownerSmsTo,
              body: ["UNPRO — nouvelle demande peinture", reason, name, phone, city, rawPostal, description]
                .filter(Boolean).join(" | ").slice(0, 1500),
              message_type: "transactional",
              template_key: "painting_owner_followup",
              metadata: { painting_request_id: id, source, is_test: false, reason },
            });
          }
        } catch { console.warn("painting_owner_sms_unconfirmed", id); }
      }
      const key = Deno.env.get("RESEND_API_KEY"), to = Deno.env.get("ADMIN_NOTIFY_EMAIL")?.trim();
      if (!error && !isTest && key && to && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to)) {
        try {
          const response = await fetch("https://api.resend.com/emails", {
            method:"POST", signal: AbortSignal.timeout(5000),
            headers:{ Authorization: "Bearer " + key, "Content-Type":"application/json", "Idempotency-Key": id },
            body:JSON.stringify({ from:"UNPRO <notify@unpro.ca>", to:[to], subject:title,
              text:"Demande à traiter dans UNPRO. Aucun rendez-vous confirmé. Réf. " + id + "\n" + details })
          });
          if (!response.ok) console.warn("painting_admin_email_failed", id);
        } catch { console.warn("painting_admin_email_unconfirmed", id); }
      }
      return json({request_id:id, status:"pending", route:"unpro", is_test:isTest});
    }
    if (needsContactReview) return await ownerFollowup("coordonnées à vérifier");
    if (!validPaintingPostal(postal)) return await ownerFollowup("hors secteur");
    if (body.other_project === true) return await ownerFollowup("autre projet");
    if (needsTimeReview) return await ownerFollowup("horaire à convenir");
    // Resolve the real recipient company server-side, never accept contractor or recipient from browser.
    const { data: rows, error: profileError } = await admin.from("contractors")
      .select("id,business_name").ilike("business_name", "%bo%te%outil%").eq("public_status", "verified_active").eq("booking_enabled", true).eq("is_accepting_appointments", true);
    const match = (rows ?? []).filter(c => exactPaintingContractor(c.business_name ?? ""));
    if (profileError || match.length !== 1) return await ownerFollowup("entrepreneur indisponible ou à vérifier");
    const contractorId = match[0].id;
    const requestId = await dailyPaintingRequestId(user.id, contractorId);
    // Unique primary key makes concurrent duplicate submissions safe; no conversion for a pending request.
    const { error: insertError } = await admin.from("booking_requests").insert({
      id: requestId, user_id: user.id, contractor_id: contractorId,
      time_slot: new Date(timestamp).toISOString(), status: "pending",
      notes: JSON.stringify({ source, is_test: isTest, service: "peinture_interieure", name, callback_phone: phone, city, postal_code: postal, description, contact_permission: true }),
    });
    if (insertError?.code === "23505") return json({ request_id: requestId, status: "pending", duplicate: true, is_test: isTest });
    if (insertError) return json({ error: "request_not_saved" }, 500);

    // Only a server-side, privately configured and validated destination. No fallback or admin override.
    const { data: recipient, error: recipientError } = await admin.from("system_settings").select("value").eq("key", "painting_request_sms_to").maybeSingle();
    const to = !recipientError && typeof recipient?.value === "string" ? recipient.value.trim() : "";
    let notification = "not_sent";
    try {
      const { data: prior, error: priorError } = await admin.from("sms_events_v2").select("id")
        .eq("template_key", "painting_appointment_request").eq("metadata->>painting_request_id", requestId).limit(1);
      if (!priorError && !(prior ?? []).length && /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(to)) {
        const result = await sendSms({ to, body: paintingRequestSms(phone, postal, requestId, isTest),
          message_type: "transactional", template_key: "painting_appointment_request", contractor_id: contractorId,
          metadata: { painting_request_id: requestId, source, is_test: isTest } });
        if (result.twilio_sid) notification = "provider_accepted";
      }
    } catch { /* Persisted request remains available; never retry a possibly accepted SMS. */ }
    if (notification !== "provider_accepted") {
      try { await admin.from("admin_notifications").insert({
        type: "painting_request_sms_pending", title: isTest ? "TEST peinture — SMS à vérifier" : "Demande peinture — SMS à vérifier",
        body: "Une demande valide est enregistrée; le SMS n’est pas confirmé.",
        severity: "warning", payload_json: { request_id: requestId, is_test: isTest },
      }); } catch { /* the request itself is already persisted */ }
    }
    return json({ request_id: requestId, status: "pending", notification, is_test: isTest });
  } catch {
    return json({ error: "request_failed" }, 500);
  }
});

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSms } from "../_shared/twilioSend.ts";
import { sha256Hex, signatureCalendarUid, signatureClientSms, signatureToken, validSignatureToken, SIGNATURE_COMPANY, isSignatureTestName, signatureBookingSms, windowsOverlap, cleanAttribution, cleanText, dailyPaintingRequestId, exactPaintingContractor, normalizeCallbackPhone, paintingInternalSms, paintingRequestSms, paintingSmsDecision, validPaintingPostal } from "../_shared/paintingRequest.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
// Internal SMS for a saved request. Never throws; never resends once the provider accepted or the outcome is unknown.
type SmsOpts = { retry: boolean; createdAt?: string | null; contractorId?: string; source: string; isTest: boolean; route: string };
// deno-lint-ignore no-explicit-any
async function internalSms(admin: any, ownerId: string, template: string, requestId: string, text: string, opts: SmsOpts) {
  try {
    const { data: recipient, error: recipientError } = await admin.from("system_settings").select("value").eq("key", "painting_request_sms_to").maybeSingle();
    const to = !recipientError && typeof recipient?.value === "string" ? recipient.value.trim() : "";
    if (!/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(to)) return { notification: "not_sent", provider_status: "recipient_not_configured" };
    const { data: prior, error: priorError } = await admin.from("sms_events_v2").select("status,twilio_sid,error_code")
      .eq("template_key", template).eq("metadata->>painting_request_id", requestId).limit(20);
    const created = Date.parse(opts.createdAt ?? "");
    const decision = paintingSmsDecision(priorError ? null : (prior ?? []), { retry: opts.retry, ageMs: Number.isFinite(created) ? Date.now() - created : 0 });
    if (!decision.send) return { notification: decision.notification, provider_status: decision.provider_status };
    const attempt = (prior ?? []).length + 1;
    if (opts.retry || attempt > 1) {
      // Atomic claim: concurrent resubmissions cannot both take the same attempt.
      const claim = await dailyPaintingRequestId(ownerId, "sms-attempt:" + requestId + ":" + attempt, new Date(0));
      const { error: claimError } = await admin.from("admin_notifications").insert({
        id: claim, type: "painting_request_sms_retry", severity: "info", title: "Demande peinture — reprise du SMS interne",
        body: "Tentative " + attempt + " pour la demande " + requestId.slice(0, 8) + ".",
        payload_json: { request_id: requestId, attempt, is_test: opts.isTest },
      });
      if (claimError) return { notification: "unconfirmed", provider_status: claimError.code === "23505" ? "retry_already_claimed" : "retry_claim_failed" };
    }
    // The privately configured admin recipient is a Canadian number whose line type the provider cannot classify.
    // The override applies only when that number is on the server allowlist; opt-out and suppression checks still run.
    const result = await sendSms({ to, body: text, message_type: "transactional", template_key: template, attempt_number: attempt, strict_admin_override: true,
      ...(opts.contractorId ? { contractor_id: opts.contractorId } : {}),
      metadata: { painting_request_id: requestId, source: opts.source, is_test: opts.isTest, route: opts.route } });
    return result.twilio_sid ? { notification: "provider_accepted", provider_status: result.status || "accepted" }
      : { notification: "not_sent", provider_status: String(result.error_code || result.status || "failed").slice(0, 60) };
  } catch { return { notification: "unconfirmed", provider_status: "exception" }; }
}
// Client confirmation after a real pending→confirmed transition. One claim per booking (primary key), the customer's own
// number only (never the admin number), tokens stored as hashes. Never throws: an SMS failure leaves the visit confirmed.
type ClientBooking = { id: string; contractor_id: string; client_phone: string | null; client_language: string | null; scheduled_start: string; scheduled_end: string };
// deno-lint-ignore no-explicit-any
async function clientConfirmationSms(db: any, bk: ClientBooking): Promise<{ status: string; detail: string }> {
  let claimed = false;
  const settle = async (status: string, detail: string) => {
    if (claimed) { try { await db.from("signature_booking_confirmations").update({ sms_status: status, sms_detail: detail, updated_at: new Date().toISOString() }).eq("booking_id", bk.id); } catch { /* reported below */ } }
    return { status, detail };
  };
  try {
    const lang = bk.client_language === "en" ? "en" : "fr";
    const view = signatureToken();
    // Single client link. The legacy calendar_token_hash column gets the hash of a random value that is never issued.
    const { error: claimError } = await db.from("signature_booking_confirmations").insert({
      booking_id: bk.id, view_token_hash: await sha256Hex(view), calendar_token_hash: await sha256Hex(signatureToken()),
      slot_start: bk.scheduled_start, slot_end: bk.scheduled_end, language: lang, sms_status: "pending",
      expires_at: new Date(Date.parse(bk.scheduled_end) + 86400000).toISOString(),
    });
    if (claimError) return { status: "not_sent", detail: claimError.code === "23505" ? "already_claimed" : "claim_failed" };
    claimed = true;
    const to = normalizeCallbackPhone(bk.client_phone);
    if (!to) return await settle("not_sent", "no_client_phone");
    const { data: admins, error: adminError } = await db.from("system_settings").select("value").eq("key", "painting_request_sms_to").maybeSingle();
    if (adminError) return await settle("not_sent", "recipient_unverified");
    if (typeof admins?.value === "string" && normalizeCallbackPhone(admins.value) === to) return await settle("not_sent", "admin_number_refused");
    const result = await sendSms({ to, body: signatureClientSms(bk.scheduled_start, lang, view), message_type: "transactional",
      template_key: "signature_booking_confirmed_client", contractor_id: bk.contractor_id, customer_transactional: true, private_body: true,
      log_preview: "Confirmation de rendez-vous Signature (" + lang + ") — lien privé masqué",
      metadata: { booking_id: bk.id, source: "signature_confirm", language: lang, route: "signature_client" } });
    return result.twilio_sid ? await settle("provider_accepted", String(result.status || "accepted").slice(0, 60))
      : await settle("not_sent", String(result.error_code || result.status || "failed").slice(0, 60));
  } catch { return await settle("unconfirmed", "exception"); }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json({ error: "authentication_required" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const body = await req.json().catch(() => ({}));
    if (body?.action === "direct_receipt") {
      // Read-only. Neither a booking id nor a contractor-visible digest is a receipt.
      const skip = () => json({ ad_measurable: false });
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (typeof body.id !== "string" || !uuid.test(body.id) ||
          typeof body.nonce !== "string" || !uuid.test(body.nonce)) return skip();
      const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      let account = "guest";
      const publicClient = auth === "Bearer " + Deno.env.get("SUPABASE_ANON_KEY") ||
        (auth.startsWith("Bearer sb_publishable_") && auth.slice(7) === req.headers.get("apikey"));
      if (body.guest !== true || !publicClient) {
        const { data: { user: owner }, error } = await client.auth.getUser();
        if (error || !owner || owner.app_metadata?.e2e_test === true ||
            !(owner.email_confirmed_at || owner.phone_confirmed_at)) return skip();
        const roles = await db.from("user_roles").select("role").eq("user_id",owner.id).eq("role","admin").limit(1);
        if (roles.error || roles.data?.length !== 0) return skip();
        account = owner.id;
      }
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([body.id,body.nonce,account].join(":")));
      const digest = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
      const { data: row, error } = await db.from("smart_bookings")
        .select("contractor_id,appointment_type_id,created_at,updated_at,confirmed_at,cancelled_at,client_email,client_name")
        .eq("id",body.id).eq("source","public_page").eq("source_campaign","peinture_interieure")
        .eq("source_detail","chatgpt-paid-v1:" + digest).eq("status","confirmed").maybeSingle();
      if (error || !row || row.cancelled_at ||
          /(^|\s)(test|qa|demo|démo|essai|fictif)(\s|$)/i.test(row.client_name ?? "") ||
          /@(?:example\.(?:com|net|org)|[^@]+\.(?:test|invalid))$/i.test(row.client_email ?? "")) return skip();
      const created = Date.parse(row.created_at), confirmed = Date.parse(row.confirmed_at ?? row.updated_at);
      if (!(created > Date.now() - 30 * 86400000 && confirmed > created && confirmed <= Date.now() &&
          Date.parse(row.updated_at) > created)) return skip();
      const [company, visit] = await Promise.all([
        db.from("contractors").select("user_id").eq("id",row.contractor_id).eq("slug","la-boite-a-outils").maybeSingle(),
        db.from("booking_appointment_types").select("id").eq("id",row.appointment_type_id)
          .eq("contractor_id",row.contractor_id).eq("slug","soumission-gratuite").eq("is_free",true).maybeSingle(),
      ]);
      if (company.error || !company.data || company.data.user_id === account || visit.error || !visit.data) return skip();
      return json({ booking_id: body.id, status: "confirmed", ad_measurable: true });
    }
    if (body?.action === "signature_link") {
      // Read-only, for the holder of a private link. The token is never logged; only its hash is compared.
      const refuse = (reason: string) => json({ valid: false, reason });
      const kind = body.kind === "confirmation" ? "confirmation" : "";
      if (!kind || !validSignatureToken(body.token)) return refuse("invalid");
      const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { data: link, error: linkError } = await db.from("signature_booking_confirmations")
        .select("booking_id,slot_start,slot_end,expires_at,language,created_at")
        .eq("view_token_hash", await sha256Hex(body.token)).maybeSingle();
      if (linkError) return json({ error: "request_failed" }, 500);
      if (!link) return refuse("invalid");
      if (!(Date.parse(link.expires_at) > Date.now())) return refuse("expired");
      const { data: visit, error: visitError } = await db.from("smart_bookings").select("status,scheduled_start,scheduled_end,cancelled_at").eq("id", link.booking_id).maybeSingle();
      if (visitError) return json({ error: "request_failed" }, 500);
      if (!visit) return refuse("invalid");
      if (visit.cancelled_at || /cancel|declin|archiv/i.test(String(visit.status))) return refuse("cancelled");
      if (visit.status !== "confirmed") return refuse("invalid");
      if (Date.parse(visit.scheduled_start) !== Date.parse(link.slot_start) || Date.parse(visit.scheduled_end) !== Date.parse(link.slot_end)) return refuse("changed");
      return json({ valid: true, kind, status: "confirmed", company: SIGNATURE_COMPANY, service: "interior_painting_estimate", language: link.language,
        start: new Date(visit.scheduled_start).toISOString(), end: new Date(visit.scheduled_end).toISOString(), timezone: "America/Toronto",
        uid: await signatureCalendarUid(link.booking_id), issued_at: new Date(link.created_at).toISOString() });
    }
    if (body?.action === "booking_notice" || body?.action === "signature_confirm" || body?.action === "signature_pro_view") {
      // Signature booking of La Boîte à Outils (free estimate) only. The recipient is never taken from the request.
      // signature_pro_view (read-only) and signature_confirm are open to an administrator or the account that owns the company.
      const confirming = body.action === "signature_confirm", viewing = body.action === "signature_pro_view";
      const secured = confirming || viewing;
      if (typeof body.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)) return json({ error: "invalid_request" }, 400);
      const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      let actorId = "", isAdmin = false;
      if (secured) {
        const { data: { user: actor }, error } = await client.auth.getUser();
        if (error || !actor?.id) return json({ error: "authentication_required" }, 401);
        const roles = await db.from("user_roles").select("role").eq("user_id", actor.id).eq("role", "admin").limit(1);
        if (roles.error) return json({ error: "not_authorized" }, 403);
        isAdmin = roles.data?.length === 1;
        if (confirming && body.confirm !== true) return json({ error: "confirmation_required" }, 400);
        actorId = actor.id;
      }
      // A signed-in account that is neither admin nor owner gets the same answer whether or not the visit exists.
      const none = () => !secured ? json({ notification: "not_applicable" }) : isAdmin ? json({ error: "not_found" }, 404) : json({ error: "not_authorized" }, 403);
      const { data: bk, error: bkError } = await db.from("smart_bookings")
        .select("id,contractor_id,appointment_type_id,source,status,client_name,client_phone,client_language,scheduled_start,scheduled_end,created_at,confirmed_at,cancelled_at").eq("id", body.id).maybeSingle();
      if (bkError) return json({ error: "request_failed" }, 500);
      if (!bk) return none();
      const [company, visit] = await Promise.all([
        db.from("contractors").select("id,user_id").eq("id", bk.contractor_id).eq("slug", "la-boite-a-outils").maybeSingle(),
        db.from("booking_appointment_types").select("id").eq("id", bk.appointment_type_id).eq("contractor_id", bk.contractor_id).eq("slug", "soumission-gratuite").maybeSingle(),
      ]);
      if (company.error || visit.error) return json({ error: "request_failed" }, 500);
      if (!company.data || !visit.data) return none();
      if (secured && !isAdmin && (!company.data.user_id || company.data.user_id !== actorId)) return json({ error: "not_authorized" }, 403);
      const isTest = isSignatureTestName(bk.client_name);
      const start = Date.parse(bk.scheduled_start ?? ""), end = Date.parse(bk.scheduled_end ?? ""), created = Date.parse(bk.created_at ?? "");
      const open = bk.status === "pending" && !bk.cancelled_at && start > Date.now() && end > start;
      if (viewing) {
        // Read-only state for the confirmation page: no client name, phone, email or address.
        const state = bk.cancelled_at || /cancel|declin|archiv/i.test(String(bk.status)) ? "cancelled"
          : ["confirmed", "scheduled"].includes(String(bk.status)) ? "confirmed" : bk.status === "pending" ? (open ? "pending" : "passed") : "other";
        const stamp = Date.parse(bk.confirmed_at ?? bk.created_at ?? "");
        return json({ status: state, can_confirm: open, is_test: isTest, company: SIGNATURE_COMPANY, service: "interior_painting_estimate",
          start: Number.isFinite(start) ? new Date(start).toISOString() : null, end: Number.isFinite(end) ? new Date(end).toISOString() : null, timezone: "America/Toronto",
          uid: await signatureCalendarUid(bk.id), issued_at: new Date(Number.isFinite(stamp) ? stamp : 0).toISOString() });
      }
      if (!confirming) {
        // New public bookings only: nothing older than a day is ever announced.
        if (!open || bk.source !== "public_page" || !(created > Date.now() - 86400000)) return json({ notification: "not_applicable" });
        const claim = await dailyPaintingRequestId("signature-booking", "notice:" + bk.id, new Date(0));
        const { error: claimError } = await db.from("admin_notifications").insert({
          id: claim, type: "signature_booking_pending", severity: "info", title: (isTest ? "TEST — " : "") + "Visite Signature en attente",
          body: "La Boîte à Outils — visite à confirmer. Réf. " + bk.id.slice(0, 8), payload_json: { booking_id: bk.id, is_test: isTest },
        });
        if (claimError && claimError.code !== "23505") return json({ notification: "not_sent", provider_status: "claim_failed" });
        // A repeated call waits on the first claim, never on the age of the booking.
        const claimedAt = claimError ? (await db.from("admin_notifications").select("created_at").eq("id", claim).maybeSingle()).data?.created_at ?? null : bk.created_at;
        const sms = await internalSms(db, "signature-booking", "painting_booking_pending", bk.id, signatureBookingSms(bk.id, bk.scheduled_start, isTest),
          { retry: !!claimError, createdAt: claimedAt, contractorId: bk.contractor_id, source: "signature_booking", isTest, route: "signature" });
        return json({ booking_id: bk.id, status: "pending", is_test: isTest, duplicate: !!claimError, ...sms });
      }
      if (!open) return json({ error: bk.status !== "pending" || bk.cancelled_at ? "not_pending" : "slot_passed", status: bk.status }, 409);
      const slot = { start: bk.scheduled_start, end: bk.scheduled_end };
      const [others, blackouts, busy] = await Promise.all([
        db.from("smart_bookings").select("id,status,scheduled_start,scheduled_end").eq("contractor_id", bk.contractor_id).neq("id", bk.id)
          .in("status", ["confirmed", "scheduled"]).lt("scheduled_start", bk.scheduled_end).gt("scheduled_end", bk.scheduled_start).limit(50),
        db.from("booking_blackouts").select("start_at,end_at").eq("contractor_id", bk.contractor_id).lt("start_at", bk.scheduled_end).gt("end_at", bk.scheduled_start).limit(50),
        db.rpc("contractor_busy_windows", { p_contractor_id: bk.contractor_id, p_from: bk.scheduled_start, p_to: bk.scheduled_end }),
      ]);
      if (others.error || blackouts.error || busy.error) return json({ error: "availability_unverified" }, 503);
      type R = Record<string, string | null>;
      const reason = ((others.data ?? []) as R[]).some(r => r.id !== bk.id && ["confirmed", "scheduled"].includes(String(r.status)) && windowsOverlap(slot, { start: r.scheduled_start, end: r.scheduled_end })) ? "booking"
        : ((blackouts.data ?? []) as R[]).some(r => windowsOverlap(slot, { start: r.start_at, end: r.end_at })) ? "blackout"
        : ((busy.data ?? []) as R[]).some(r => windowsOverlap(slot, { start: r.starts_at, end: r.ends_at })) ? "calendar" : "";
      if (reason) return json({ error: "slot_unavailable", reason }, 409);
      // A test booking is never changed, whatever the caller asks.
      if (body.simulate === true || isTest) return json({ booking_id: bk.id, status: "pending", simulated: true, would_confirm: true, is_test: isTest });
      const upd = await db.from("smart_bookings").update({ status: "confirmed", confirmed_at: new Date().toISOString() })
        .eq("id", bk.id).eq("status", "pending").is("cancelled_at", null).select("id");
      if (upd.error) return json({ error: "request_failed" }, 500);
      if (!upd.data?.length) return json({ error: "not_pending" }, 409);
      // Only this caller won the pending→confirmed transition: the customer is told once, here.
      const clientSms = await clientConfirmationSms(db, bk);
      const told = clientSms.status === "provider_accepted";
      try { await db.from("admin_notifications").insert({ type: "signature_booking_confirmed", severity: told ? "info" : "warning",
        title: told ? "Visite Signature confirmée" : "Visite Signature confirmée — texto client non envoyé",
        body: "Confirmée par " + (isAdmin ? "un administrateur" : "l'entrepreneur") + ". Texto client : " + clientSms.status + " (" + clientSms.detail + "). Réf. " + bk.id.slice(0, 8),
        payload_json: { booking_id: bk.id, confirmed_by: actorId, confirmed_as: isAdmin ? "admin" : "owner", client_sms: clientSms } }); } catch { /* the confirmation itself is saved */ }
      return json({ booking_id: bk.id, status: "confirmed", simulated: false, is_test: false, client_sms: clientSms });
    }
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user || !(user.email_confirmed_at || user.phone_confirmed_at)) return json({ error: "verified_account_required" }, 401);

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const attribution = cleanAttribution(body.attribution);
    // Advertising conversions exclude administrators and QA accounts; internal notices are unaffected.
    // Unreadable roles count as excluded, so a conversion is never reported on doubt.
    const { data: adminRole, error: roleError } = await admin.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").limit(1);
    const adMeasurable = !roleError && !(adminRole ?? []).length && user.app_metadata?.e2e_test !== true;
    const template = "painting_appointment_request";
    const notifySms = (requestId: string, text: string, opts: SmsOpts) => internalSms(admin, user.id, template, requestId, text, opts);
    // Clara (Réno-Bulles) campaign path: the saved request is the caller's own painting lead.
    if (typeof body.lead_id === "string") {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.lead_id)) return json({ error: "invalid_request" }, 400);
      const { data: lead, error: leadError } = await admin.from("leads").select("id,owner_profile_id,project_category,city,payload,created_at").eq("id", body.lead_id).maybeSingle();
      const leadSource = (lead?.payload as { source?: unknown } | null)?.source;
      if (leadError) return json({ error: "request_failed" }, 500);
      if (!lead || lead.owner_profile_id !== user.id || lead.project_category !== "peinture" || leadSource !== "reno_bulles") return json({ error: "not_found" }, 404);
      const leadTest = user.app_metadata?.e2e_test === true;
      const noticeId = await dailyPaintingRequestId(user.id, "lead:" + lead.id, new Date(0));
      const { error: noticeError } = await admin.from("admin_notifications").insert({
        id: noticeId, type: "painting_lead_saved", severity: "info", title: (leadTest ? "TEST — " : "") + "Peinture — demande enregistrée avec Clara",
        body: "Demande de peinture intérieure enregistrée. Ville : " + cleanText(lead.city, 100) + ". Réf. " + lead.id.slice(0, 8),
        payload_json: { source: "reno_bulles", lead_id: lead.id, user_id: user.id, is_test: leadTest, attribution },
      });
      if (noticeError && noticeError.code !== "23505") return json({ error: "not_saved" }, 500);
      const sms = await notifySms(lead.id, paintingInternalSms("Clara, " + cleanText(lead.city, 40), lead.id, leadTest),
        { retry: !!noticeError, createdAt: lead.created_at, source: "reno_bulles", isTest: leadTest, route: "clara" });
      return json({ request_id: lead.id, status: "pending", route: "clara", is_test: leadTest, ad_measurable: adMeasurable && !leadTest, duplicate: !!noticeError, ...sms });
    }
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
    async function ownerFollowup(reason: string) {
      const id = await dailyPaintingRequestId(user!.id, "owner:" + JSON.stringify([postal, address, phone, email, description, preferred]));
      const title = (isTest ? "TEST — " : "") + "Peinture à rappeler — " + reason;
      const details = [name, phone, email, address, city, rawPostal, description, needsTimeReview ? "Horaire à convenir" : new Date(timestamp).toISOString()].filter(Boolean).join("\n");
      const { error } = await admin.from("admin_notifications").insert({
        id, type: "painting_owner_followup", severity: "warning", title, body: details,
        payload_json: { source, is_test: isTest, contact_permission: true, user_id: user!.id, reason, attribution }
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
      let createdAt: string | null = null;
      if (error) createdAt = (await admin.from("admin_notifications").select("created_at").eq("id", id).maybeSingle()).data?.created_at ?? null;
      const sms = await notifySms(id, paintingInternalSms(reason, id, isTest), { retry: !!error, createdAt, source, isTest, route: "unpro" });
      return json({request_id:id, status:"pending", route:"unpro", is_test:isTest, ad_measurable: adMeasurable && !isTest, duplicate: !!error, ...sms});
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
      notes: JSON.stringify({ source, is_test: isTest, service: "peinture_interieure", name, callback_phone: phone, city, postal_code: postal, description, contact_permission: true, attribution }),
    });
    if (insertError && insertError.code !== "23505") return json({ error: "request_not_saved" }, 500);
    const duplicate = !!insertError;
    let createdAt: string | null = null;
    if (duplicate) createdAt = (await admin.from("booking_requests").select("created_at").eq("id", requestId).maybeSingle()).data?.created_at ?? null;
    // Server-side, privately configured destination only. A resubmission resumes a refused SMS without resending an accepted one.
    const sms = await notifySms(requestId, paintingRequestSms(phone, postal, requestId, isTest),
      { retry: duplicate, createdAt, contractorId, source, isTest, route: "contractor" });
    const notification = sms.notification;
    if (duplicate) return json({ request_id: requestId, status: "pending", duplicate: true, is_test: isTest, ad_measurable: adMeasurable && !isTest, ...sms });
    if (notification !== "provider_accepted") {
      try { await admin.from("admin_notifications").insert({
        type: "painting_request_sms_pending", title: isTest ? "TEST peinture — SMS à vérifier" : "Demande peinture — SMS à vérifier",
        body: "Une demande valide est enregistrée; le SMS n’est pas confirmé.",
        severity: "warning", payload_json: { request_id: requestId, is_test: isTest, provider_status: sms.provider_status },
      }); } catch { /* the request itself is already persisted */ }
    }
    return json({ request_id: requestId, status: "pending", is_test: isTest, ad_measurable: adMeasurable && !isTest, ...sms });
  } catch {
    return json({ error: "request_failed" }, 500);
  }
});

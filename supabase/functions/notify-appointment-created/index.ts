import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSms } from "../_shared/twilioSend.ts";
import { dispatchNotice, selectRecipient, type Recipient, type SmsNotice } from "./appointmentSms.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const noticeFields = "id,status,provider_ref,error_message";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false }, 405);
  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const svc = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey);
    const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return json({ ok: false, error: "Unauthorized" }, 401);
    const service = token === serviceKey;
    let caller: string | null = null;
    let admin = false;
    if (!service) {
      const { data, error } = await svc.auth.getUser(token);
      if (error || !data.user || data.user.is_anonymous) return json({ ok: false, error: "Unauthorized" }, 401);
      caller = data.user.id;
      const role = await svc.rpc("has_role", { _user_id: caller, _role: "admin" });
      admin = role.data === true;
    }

    const body = await req.json();
    const appointmentId = body?.appointmentId;
    const retry = body?.retrySms === true;
    if (typeof appointmentId !== "string" || !/^[0-9a-f-]{36}$/i.test(appointmentId)) {
      return json({ ok: false, error: "Appointment ID required" }, 400);
    }
    if (retry && !service && !admin) return json({ ok: false, error: "Forbidden" }, 403);

    const { data: appointment, error } = await svc.from("appointments")
      .select("*, leads(owner_profile_id), contractors(id, user_id, business_name, unpro_registered_at, is_accepting_appointments)")
      .eq("id", appointmentId).single();
    if (error || !appointment) return json({ ok: false, error: "Appointment not found" }, 404);

    const homeownerUserId = appointment.homeowner_user_id ?? appointment.leads?.owner_profile_id ?? null;
    if (!service && !admin && caller !== homeownerUserId) {
      return json({ ok: false, error: "Forbidden" }, 403);
    }
    if (appointment.status === "archived_test" || !["requested", "confirmed", "scheduled"].includes(appointment.status)) {
      return json({ ok: false, error: "Appointment not eligible" }, 409);
    }
    const requested = appointment.status === "requested";
    const contractor = appointment.contractors;
    const contractorUserId = contractor?.user_id ?? null;
    const contractorName = contractor?.business_name || "Un entrepreneur";
    const userIds = [...new Set([homeownerUserId, contractorUserId].filter(Boolean))];
    const { data: profs, error: profileError } = await svc.from("profiles").select("id, user_id").in("user_id", userIds);
    if (profileError) return json({ ok: false, error: "Profile lookup failed" }, 500);
    const profileByUser = new Map<string, string>((profs ?? []).map((p: any) => [p.user_id, p.id]));
    const homeownerProfileId = profileByUser.get(homeownerUserId);
    const contractorProfileId = profileByUser.get(contractorUserId);

    // Persist in-app notices without presenting a pending request as confirmed.
    const notifications: Record<string, unknown>[] = [];
    if (homeownerProfileId) notifications.push({
      profile_id: homeownerProfileId, title: requested ? "Votre demande est enregistrée" : "Nouveau rendez-vous confirmé",
      body: requested ? "L’heure reste à confirmer par l’entrepreneur." : `${contractorName} a planifié un rendez-vous.`,
    });
    if (contractorProfileId && contractorProfileId !== homeownerProfileId) notifications.push({
      profile_id: contractorProfileId, title: requested ? "Nouvelle demande de rendez-vous" : "Nouveau rendez-vous à votre agenda",
      body: requested ? "Consultez la demande dans vos rendez-vous." : "Un rendez-vous a été ajouté à votre calendrier.",
    });
    let inserted = 0;
    let inAppError = false;
    for (const notice of notifications) {
      const existing = await svc.from("notifications").select("id")
        .eq("profile_id", notice.profile_id).eq("entity_id", appointmentId)
        .eq("type", "appointment_created").eq("channel", "in_app").limit(1);
      if (existing.error) { inAppError = true; continue; }
      if (existing.data?.length) continue;
      const result = await svc.from("notifications").insert({
        ...notice, type: "appointment_created", channel: "in_app", status: "pending",
        entity_type: "appointment", entity_id: appointmentId,
        metadata: { appointment_id: appointmentId, lead_id: appointment.lead_id },
      });
      if (result.error) inAppError = true;
      else inserted++;
    }

    // Never sweep historical or test requests automatically. Admins can explicitly
    // recover a genuine request; ordinary callers may only trigger recent requests.
    const ageMs = Date.now() - new Date(appointment.created_at).getTime();
    if (!requested || !contractor?.id || (!retry && !(ageMs >= 0 && ageMs <= 20 * 60 * 1000))) {
      return json({ ok: !inAppError, inserted, sms_status: "not_requested" });
    }
    let recipient: Recipient = { ok: false, reason: "recipient_not_registered" };
    if (contractorUserId && contractorProfileId && contractor.unpro_registered_at && contractor.is_accepting_appointments) {
      const { data: prefs, error: prefError } = await svc.from("notification_preferences")
        .select("notification_type,is_enabled,phone_number").eq("profile_id", contractorProfileId).eq("channel", "sms");
      const { data: userData, error: userError } = await svc.auth.admin.getUserById(contractorUserId);
      recipient = prefError || userError
        ? { ok: false, reason: "recipient_verification_unavailable" }
        : selectRecipient(prefs ?? [], userData.user?.phone_confirmed_at ? userData.user.phone : null);
    }

    const identity = { appointment_id: appointmentId, contractor_id: contractor.id, channel: "sms" };
    const read = async (): Promise<SmsNotice> => {
      const { data, error } = await svc.from("appointment_contractor_notifications").select(noticeFields)
        .match(identity).single();
      if (error || !data) throw new Error("Notice lookup failed");
      return data;
    };
    const sms = await dispatchNotice(recipient, retry, {
      claim: async () => {
        const { data, error } = await svc.from("appointment_contractor_notifications").insert({
          ...identity, status: "pending", sent_by: caller,
        }).select(noticeFields).single();
        if (error?.code === "23505") return null;
        if (error || !data) throw new Error("Notice claim failed");
        return data;
      },
      read,
      reclaim: async (previous) => {
        const { data, error } = await svc.from("appointment_contractor_notifications")
          .update({ status: "pending", error_message: null, sent_by: caller })
          .eq("id", previous.id).eq("status", "failed").is("provider_ref", null)
          .eq("error_message", previous.error_message).select(noticeFields).maybeSingle();
        if (error) throw new Error("Notice reclaim failed");
        return data;
      },
      finish: async (notice, patch) => {
        const { data, error } = await svc.from("appointment_contractor_notifications")
          .update(patch).eq("id", notice.id).select(noticeFields).single();
        if (error || !data) throw new Error("Notice status write failed");
        return data;
      },
      send: (phone, notificationId) => sendSms({
        to: phone,
        body: "UNPRO : Nouvelle demande de rendez-vous. Consultez votre compte : https://unpro.ca/pro/appointments",
        message_type: "transactional", template_key: "contractor_appointment_request",
        contractor_id: contractor.id, lead_id: appointment.lead_id ?? undefined,
        metadata: { notification_id: notificationId, appointment_id: appointmentId },
      }),
    });
    return json({ ok: !inAppError, inserted, sms_status: sms.status,
      ...(admin || service ? { sms_reason: sms.error_message } : {}) });
  } catch {
    return json({ ok: false, error: "Notification processing failed" }, 500);
  }
});

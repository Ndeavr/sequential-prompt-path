import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Content-Type': 'application/json',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401, headers: corsHeaders })
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )

    const serviceSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const token = authHeader.replace('Bearer ', '')
    // Verify against Auth instead of relying on a token-claims decoding path.
    const { data: authData, error: authError } = await supabase.auth.getUser(token)
    if (authError || !authData?.user?.id) {
      return new Response(JSON.stringify({ ok: false, error: 'Session expirée. Reconnectez-vous.' }), { status: 401, headers: corsHeaders })
    }
    const userId = authData.user.id

    const body = await req.json()
    const appointmentId = body?.appointmentId as string | undefined
    const action = body?.action as 'confirm' | 'cancel' | 'reschedule_request' | undefined
    const reason = body?.reason as string | undefined

    if (!appointmentId || !action) {
      return new Response(JSON.stringify({ ok: false, error: 'appointmentId and action required' }), { status: 400, headers: corsHeaders })
    }

    // Fetch the appointment without a fragile embedded PostgREST relationship.
    const { data: appointment, error: apptErr } = await serviceSupabase
      .from('appointments')
      .select('id, homeowner_user_id, lead_id, status, contractor_confirmed, homeowner_confirmed')
      .eq('id', appointmentId)
      .single()

    if (apptErr || !appointment) {
      return new Response(JSON.stringify({ ok: false, error: 'Appointment not found' }), { status: 404, headers: corsHeaders })
    }

    // Keep support for legacy lead-owned appointments, without requiring an
    // embedded relationship that can fail the entire request.
    if (appointment.homeowner_user_id !== userId) {
      if (!appointment.lead_id) {
        return new Response(JSON.stringify({ ok: false, error: 'Forbidden' }), { status: 403, headers: corsHeaders })
      }
      const { data: lead, error: leadError } = await serviceSupabase
        .from('leads')
        .select('owner_profile_id')
        .eq('id', appointment.lead_id)
        .maybeSingle()
      if (leadError || !lead || lead.owner_profile_id !== userId) {
        return new Response(JSON.stringify({ ok: false, error: 'Forbidden' }), { status: 403, headers: corsHeaders })
      }
    }

    // Terminal appointments cannot be reopened by stale buttons.
    if (['cancelled', 'completed', 'archived_test'].includes(appointment.status)) {
      return new Response(JSON.stringify({ ok: false, error: 'Ce rendez-vous est terminé ou annulé. Actualisez la page.' }), { status: 409, headers: corsHeaders })
    }

    if (action === 'confirm') {
      if (!appointment.contractor_confirmed || !['confirmed', 'scheduled'].includes(appointment.status)) {
        return new Response(JSON.stringify({ ok: false, error: "L'entrepreneur doit confirmer le rendez-vous avant vous." }), { status: 409, headers: corsHeaders })
      }
      if (appointment.homeowner_confirmed) {
        return new Response(JSON.stringify({ ok: true, action, already_confirmed: true }), { headers: corsHeaders })
      }
      const { data: changed, error } = await serviceSupabase
        .from('appointments')
        .update({ homeowner_confirmed: true, status: 'confirmed' })
        .eq('id', appointmentId)
        .eq('status', appointment.status)
        .eq('contractor_confirmed', true)
        .select('id')
        .maybeSingle()
      if (error) return new Response(JSON.stringify({ ok: false, error: 'Impossible de confirmer ce rendez-vous.' }), { status: 500, headers: corsHeaders })
      if (!changed) return new Response(JSON.stringify({ ok: false, error: 'Rendez-vous modifié. Actualisez la page.' }), { status: 409, headers: corsHeaders })
      return new Response(JSON.stringify({ ok: true, action }), { headers: corsHeaders })
    }

    if (action === 'cancel') {
      const { data: changed, error } = await serviceSupabase
        .from('appointments')
        .update({ status: 'cancelled', cancellation_reason: reason ?? null })
        .eq('id', appointmentId)
        .eq('status', appointment.status)
        .select('id')
        .maybeSingle()
      if (error) return new Response(JSON.stringify({ ok: false, error: 'Impossible d’annuler la demande.' }), { status: 500, headers: corsHeaders })
      if (!changed) return new Response(JSON.stringify({ ok: false, error: 'Rendez-vous modifié. Actualisez la page.' }), { status: 409, headers: corsHeaders })

      if (appointment.lead_id) {
        await serviceSupabase.from('leads').update({ status: 'contacted', matching_status: 'accepted' }).eq('id', appointment.lead_id)
      }
      return new Response(JSON.stringify({ ok: true, action }), { headers: corsHeaders })
    }

    if (action === 'reschedule_request') {
      if (!['confirmed', 'scheduled'].includes(appointment.status)) {
        return new Response(JSON.stringify({ ok: false, error: 'Aucun rendez-vous confirmé à replanifier.' }), { status: 409, headers: corsHeaders })
      }
      const { data: changed, error } = await serviceSupabase
        .from('appointments')
        .update({ status: 'reschedule_requested', reschedule_reason: reason ?? null })
        .eq('id', appointmentId)
        .eq('status', appointment.status)
        .select('id')
        .maybeSingle()
      if (error) return new Response(JSON.stringify({ ok: false, error: 'Impossible de demander la replanification.' }), { status: 500, headers: corsHeaders })
      if (!changed) return new Response(JSON.stringify({ ok: false, error: 'Rendez-vous modifié. Actualisez la page.' }), { status: 409, headers: corsHeaders })
      return new Response(JSON.stringify({ ok: true, action }), { headers: corsHeaders })
    }

    return new Response(JSON.stringify({ ok: false, error: 'Invalid action' }), { status: 400, headers: corsHeaders })
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }), { status: 500, headers: corsHeaders })
  }
})

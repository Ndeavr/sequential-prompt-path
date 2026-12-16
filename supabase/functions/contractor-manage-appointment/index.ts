import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'
import { checkEntitlement, entitlementDeniedResponse } from '../_shared/entitlements.ts'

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
    // This function pins supabase-js@2.49.1 (auth-js@2.68.0), which does not
    // implement getClaims(). getUser(jwt) verifies the session with Auth.
    const { data: authData, error: authError } = await supabase.auth.getUser(token)
    if (authError || !authData?.user?.id) {
      return new Response(JSON.stringify({ ok: false, error: 'Session expirée. Reconnectez-vous.' }), { status: 401, headers: corsHeaders })
    }
    const userId = authData.user.id

    const body = await req.json()
    const appointmentId = body?.appointmentId as string | undefined
    const action = body?.action as 'confirm' | 'cancel' | 'reschedule' | 'complete' | undefined
    const startsAt = body?.startsAt as string | undefined
    const endsAt = body?.endsAt as string | undefined
    const reason = body?.reason as string | undefined

    if (!appointmentId || !action) {
      return new Response(JSON.stringify({ ok: false, error: 'appointmentId and action required' }), { status: 400, headers: corsHeaders })
    }

    // Get contractor for this user
    const { data: contractor } = await serviceSupabase
      .from('contractors')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()

    if (!contractor) {
      return new Response(JSON.stringify({ ok: false, error: 'Contractor not found' }), { status: 404, headers: corsHeaders })
    }

    const { data: appointment, error: apptErr } = await serviceSupabase
      .from('appointments')
      .select('*')
      .eq('id', appointmentId)
      .single()

    if (apptErr || !appointment) {
      return new Response(JSON.stringify({ ok: false, error: 'Appointment not found' }), { status: 404, headers: corsHeaders })
    }

    if (appointment.contractor_id !== contractor.id) {
      return new Response(JSON.stringify({ ok: false, error: 'Forbidden' }), { status: 403, headers: corsHeaders })
    }

    if (action === 'confirm') {
      // Canonical entitlement enforcement: booking_direct with monthly volume limit.
      const periodStart = new Date()
      periodStart.setUTCDate(1)
      periodStart.setUTCHours(0, 0, 0, 0)
      const { count: confirmedThisMonth } = await serviceSupabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('contractor_id', contractor.id)
        .eq('contractor_confirmed', true)
        .gte('created_at', periodStart.toISOString())

      const access = await checkEntitlement(serviceSupabase, {
        userId,
        contractorId: contractor.id,
        featureKey: 'booking_direct',
        usage: confirmedThisMonth ?? 0,
        surface: 'contractor-manage-appointment',
        context: { appointment_id: appointmentId },
      })
      if (!access.allowed) return entitlementDeniedResponse(access, corsHeaders)

      const { error } = await serviceSupabase
        .from('appointments')
        .update({ contractor_confirmed: true, status: 'confirmed' })
        .eq('id', appointmentId)
      if (error) return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500, headers: corsHeaders })
      return new Response(JSON.stringify({ ok: true, action, plan_code: access.plan_code, remaining: access.unlimited ? null : Math.max(0, access.limit - (confirmedThisMonth ?? 0) - 1) }), { headers: corsHeaders })
    }

    if (action === 'cancel') {
      const { error } = await serviceSupabase
        .from('appointments')
        .update({ status: 'cancelled', cancellation_reason: reason ?? null })
        .eq('id', appointmentId)
      if (error) return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500, headers: corsHeaders })
      return new Response(JSON.stringify({ ok: true, action }), { headers: corsHeaders })
    }

    if (action === 'reschedule') {
      if (!startsAt || !endsAt) {
        return new Response(JSON.stringify({ ok: false, error: 'startsAt and endsAt required for reschedule' }), { status: 400, headers: corsHeaders })
      }
      const { error } = await serviceSupabase
        .from('appointments')
        .update({
          preferred_date: startsAt.split('T')[0],
          preferred_time_window: `${startsAt} - ${endsAt}`,
          status: 'scheduled',
          reschedule_reason: reason ?? null,
        })
        .eq('id', appointmentId)
      if (error) return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500, headers: corsHeaders })
      return new Response(JSON.stringify({ ok: true, action }), { headers: corsHeaders })
    }

    if (action === 'complete') {
      const { error } = await serviceSupabase
        .from('appointments')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', appointmentId)
      if (error) return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500, headers: corsHeaders })

      // Close the lead if linked
      if (appointment.lead_id) {
        await serviceSupabase.from('leads').update({ status: 'closed' }).eq('id', appointment.lead_id)
      }

      // Auto Review Request Engine — gated by the canonical plan matrix
      try {
        const reviewAccess = await checkEntitlement(serviceSupabase, {
          userId,
          contractorId: contractor.id,
          featureKey: 'priority_support',
          surface: 'contractor-manage-appointment:auto-review',
          context: { appointment_id: appointmentId },
        })

        if (reviewAccess.allowed) {
          await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-feedback-request`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
            },
            body: JSON.stringify({ appointmentId }),
          })
        }
      } catch (_) { /* non-blocking */ }

      return new Response(JSON.stringify({ ok: true, action }), { headers: corsHeaders })
    }

    return new Response(JSON.stringify({ ok: false, error: 'Invalid action' }), { status: 400, headers: corsHeaders })
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }), { status: 500, headers: corsHeaders })
  }
})

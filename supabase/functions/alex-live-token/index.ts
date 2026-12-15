/**
 * Retired Gemini transport. Current Clara voice uses voice-get-signed-url.
 * Never return a long-lived provider credential, including to authenticated callers.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "no-store",
};

serve((req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  return new Response(JSON.stringify({
    error: "legacy_voice_endpoint_retired",
    fallback: "chat",
    message: "Ce parcours vocal n’est plus disponible. Réessayez avec Clara.",
  }), {
    status: 410,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

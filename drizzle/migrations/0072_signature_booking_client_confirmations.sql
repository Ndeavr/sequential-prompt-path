ALTER TABLE public.smart_bookings ADD COLUMN IF NOT EXISTS client_language text;
ALTER TABLE public.smart_bookings ADD CONSTRAINT smart_bookings_client_language_check CHECK (client_language IS NULL OR client_language IN ('fr','en'));

CREATE TABLE public.signature_booking_confirmations (
  booking_id uuid PRIMARY KEY REFERENCES public.smart_bookings(id) ON DELETE CASCADE,
  view_token_hash text NOT NULL UNIQUE,
  calendar_token_hash text NOT NULL UNIQUE,
  slot_start timestamptz NOT NULL,
  slot_end timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  language text NOT NULL DEFAULT 'fr' CHECK (language IN ('fr','en')),
  sms_status text NOT NULL DEFAULT 'pending',
  sms_detail text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.signature_booking_confirmations IS 'One row per admin-confirmed Signature booking: single client SMS claim, hashed private link tokens (never plaintext), confirmed slot snapshot and SMS outcome.';
GRANT SELECT ON public.signature_booking_confirmations TO authenticated;
GRANT ALL ON public.signature_booking_confirmations TO service_role;
ALTER TABLE public.signature_booking_confirmations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read signature confirmations" ON public.signature_booking_confirmations
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE TABLE public.contractor_lead_archive (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  fingerprint text NOT NULL,
  payload jsonb NOT NULL,
  CONSTRAINT contractor_lead_archive_fingerprint_len CHECK (length(fingerprint) = 64),
  CONSTRAINT contractor_lead_archive_payload_object CHECK (jsonb_typeof(payload) = 'object'),
  CONSTRAINT contractor_lead_archive_payload_size CHECK (octet_length(payload::text) <= 12000),
  CONSTRAINT contractor_lead_archive_owner_fingerprint_key UNIQUE (owner_id, fingerprint)
);

REVOKE ALL ON public.contractor_lead_archive FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.contractor_lead_archive TO authenticated;

ALTER TABLE public.contractor_lead_archive ENABLE ROW LEVEL SECURITY;

CREATE POLICY contractor_lead_archive_select_own ON public.contractor_lead_archive
  FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()));

CREATE POLICY contractor_lead_archive_insert_own ON public.contractor_lead_archive
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (select auth.uid())
    AND EXISTS (SELECT 1 FROM public.contractors c WHERE c.user_id = (select auth.uid()))
  );

CREATE POLICY contractor_lead_archive_delete_own ON public.contractor_lead_archive
  FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()));
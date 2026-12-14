-- Staged pilot: private delivery of an original PDF into the existing home passport.
-- Apply only through the managed migration process after isolated RLS/storage tests.
BEGIN;

CREATE TABLE public.document_deliveries (
  id uuid PRIMARY KEY,
  sender_user_id uuid NOT NULL,
  recipient_email text NOT NULL CHECK (recipient_email = lower(btrim(recipient_email)) AND length(recipient_email) BETWEEN 3 AND 254),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 150),
  document_type text NOT NULL CHECK (document_type IN ('invoice','quote','contract','warranty','inspection','attestation','other')),
  storage_path text NOT NULL UNIQUE,
  file_size integer NOT NULL CHECK (file_size BETWEEN 1 AND 20971520),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  accepted_by uuid,
  accepted_at timestamptz,
  property_id uuid REFERENCES public.properties(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  CHECK ((accepted_by IS NULL) = (accepted_at IS NULL)),
  CHECK (property_id IS NULL OR accepted_by IS NOT NULL),
  CHECK (revoked_at IS NULL OR accepted_at IS NULL)
);
ALTER TABLE public.document_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.document_deliveries FROM PUBLIC, anon, authenticated;
CREATE INDEX document_deliveries_recipient_idx ON public.document_deliveries (recipient_email);
CREATE INDEX document_deliveries_account_idx ON public.document_deliveries (accepted_by);

CREATE FUNCTION public.document_delivery_verified_email()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT lower(btrim(u.email)) FROM auth.users u
  WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL AND u.email IS NOT NULL
$$;

CREATE FUNCTION public.create_document_delivery(p_id uuid, p_recipient_email text, p_title text, p_document_type text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  recipient text := lower(btrim(p_recipient_email));
  title_clean text := btrim(p_title);
  object_path text;
  object_meta jsonb;
  size_bytes integer;
  existing public.document_deliveries%ROWTYPE;
BEGIN
  IF actor IS NULL OR NOT COALESCE(public.has_role(actor, 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'access_denied' USING ERRCODE = '42501';
  END IF;
  IF p_id IS NULL OR recipient IS NULL OR length(recipient) > 254 OR recipient !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    OR title_clean IS NULL OR length(title_clean) NOT BETWEEN 1 AND 150
    OR p_document_type IS NULL OR p_document_type NOT IN ('invoice','quote','contract','warranty','inspection','attestation','other') THEN
    RAISE EXCEPTION 'invalid_document_delivery';
  END IF;
  object_path := actor::text || '/document-deliveries/' || p_id::text || '.pdf';
  SELECT o.metadata INTO object_meta FROM storage.objects o
    WHERE o.bucket_id = 'property-documents' AND o.name = object_path AND o.owner_id = actor::text;
  IF NOT FOUND OR COALESCE(object_meta->>'mimetype','') <> 'application/pdf'
     OR COALESCE(object_meta->>'size','') !~ '^[0-9]{1,8}$' THEN
    RAISE EXCEPTION 'private_pdf_not_verified';
  END IF;
  size_bytes := (object_meta->>'size')::integer;
  IF size_bytes NOT BETWEEN 1 AND 20971520 THEN RAISE EXCEPTION 'invalid_document_size'; END IF;
  INSERT INTO public.document_deliveries(id,sender_user_id,recipient_email,title,document_type,storage_path,file_size)
    VALUES (p_id,actor,recipient,title_clean,p_document_type,object_path,size_bytes)
    ON CONFLICT (id) DO NOTHING;
  SELECT d.* INTO existing FROM public.document_deliveries d WHERE d.id = p_id;
  IF NOT FOUND OR existing.sender_user_id <> actor OR existing.recipient_email <> recipient
     OR existing.title <> title_clean OR existing.document_type <> p_document_type
     OR existing.storage_path <> object_path OR existing.file_size <> size_bytes OR existing.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'document_delivery_conflict';
  END IF;
  RETURN p_id;
END
$$;

CREATE FUNCTION public.list_received_documents()
RETURNS TABLE(id uuid,title text,document_type text,storage_path text,file_size integer,created_at timestamptz,expires_at timestamptz,accepted_at timestamptz,property_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT d.id,d.title,d.document_type,d.storage_path,d.file_size,d.created_at,d.expires_at,d.accepted_at,d.property_id
  FROM public.document_deliveries d
  WHERE auth.uid() IS NOT NULL AND d.revoked_at IS NULL AND
    (d.accepted_by = auth.uid() OR (d.accepted_at IS NULL AND d.expires_at > now() AND d.recipient_email = public.document_delivery_verified_email()))
  ORDER BY d.created_at DESC
$$;

CREATE FUNCTION public.list_sent_documents()
RETURNS TABLE(id uuid,title text,document_type text,recipient_email text,created_at timestamptz,expires_at timestamptz,accepted_at timestamptz,revoked_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT d.id,d.title,d.document_type,d.recipient_email,d.created_at,d.expires_at,d.accepted_at,d.revoked_at
  FROM public.document_deliveries d
  WHERE d.sender_user_id = auth.uid() AND COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role),false)
  ORDER BY d.created_at DESC
$$;

CREATE FUNCTION public.can_read_document_delivery_object(p_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.document_deliveries d
    WHERE d.storage_path = p_path AND d.revoked_at IS NULL AND
      (d.accepted_by = auth.uid() OR (d.accepted_at IS NULL AND d.expires_at > now() AND d.recipient_email = public.document_delivery_verified_email()))
  )
$$;

CREATE FUNCTION public.is_locked_document_delivery_object(p_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.document_deliveries d
    WHERE d.sender_user_id = auth.uid() AND d.storage_path = p_path AND d.revoked_at IS NULL)
$$;

CREATE FUNCTION public.accept_received_document(p_id uuid, p_property_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  delivery public.document_deliveries%ROWTYPE;
  attached public.property_documents%ROWTYPE;
  internal_link text;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'access_denied' USING ERRCODE = '42501'; END IF;
  SELECT d.* INTO delivery FROM public.document_deliveries d WHERE d.id = p_id FOR UPDATE;
  IF NOT FOUND OR delivery.revoked_at IS NOT NULL OR NOT COALESCE(
    delivery.accepted_by = actor OR (delivery.accepted_at IS NULL AND delivery.expires_at > now()
      AND delivery.recipient_email = public.document_delivery_verified_email()), false) THEN
    RAISE EXCEPTION 'document_unavailable' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'property-documents' AND o.name = delivery.storage_path) THEN
    RAISE EXCEPTION 'document_file_missing';
  END IF;
  IF p_property_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.properties p WHERE p.id = p_property_id AND p.user_id = actor
  ) THEN RAISE EXCEPTION 'property_access_denied' USING ERRCODE = '42501'; END IF;
  IF p_property_id IS NOT NULL AND delivery.property_id IS NOT NULL AND delivery.property_id <> p_property_id THEN
    RAISE EXCEPTION 'document_already_attached';
  END IF;
  IF p_property_id IS NOT NULL THEN
    internal_link := '/documents-recus/' || p_id::text;
    INSERT INTO public.property_documents(id,property_id,user_id,title,document_type,file_url,file_size)
      VALUES (p_id,p_property_id,actor,delivery.title,delivery.document_type,internal_link,delivery.file_size)
      ON CONFLICT (id) DO NOTHING;
    SELECT d.* INTO attached FROM public.property_documents d WHERE d.id = p_id;
    IF NOT FOUND OR attached.user_id IS DISTINCT FROM actor OR attached.property_id IS DISTINCT FROM p_property_id
       OR attached.file_url IS DISTINCT FROM internal_link THEN RAISE EXCEPTION 'document_attachment_conflict'; END IF;
  END IF;
  UPDATE public.document_deliveries
    SET accepted_by = actor, accepted_at = COALESCE(accepted_at,now()),
        property_id = COALESCE(p_property_id,property_id)
    WHERE id = p_id;
  RETURN p_id;
END
$$;

CREATE FUNCTION public.revoke_document_delivery(p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.has_role(auth.uid(),'admin'::public.app_role),false) THEN
    RAISE EXCEPTION 'access_denied' USING ERRCODE = '42501';
  END IF;
  UPDATE public.document_deliveries
    SET revoked_at = COALESCE(revoked_at,now())
    WHERE id = p_id AND sender_user_id = auth.uid() AND accepted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'document_unavailable'; END IF;
  RETURN p_id;
END
$$;

REVOKE ALL ON FUNCTION public.document_delivery_verified_email() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_document_delivery(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_received_documents() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_sent_documents() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_read_document_delivery_object(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_locked_document_delivery_object(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.accept_received_document(uuid,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revoke_document_delivery(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_document_delivery(uuid,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_received_documents() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_sent_documents() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_read_document_delivery_object(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_locked_document_delivery_object(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_received_document(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_document_delivery(uuid) TO authenticated;

-- Add only the exact recipient read path, without public storage access.
CREATE POLICY "Document delivery recipient can read original"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'property-documents' AND public.can_read_document_delivery_object(name));
-- Keep an original immutable through the normal authenticated storage API.
CREATE POLICY "Registered delivery original cannot be updated"
  ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (bucket_id <> 'property-documents' OR NOT public.is_locked_document_delivery_object(name))
  WITH CHECK (bucket_id <> 'property-documents' OR NOT public.is_locked_document_delivery_object(name));
CREATE POLICY "Registered delivery original cannot be deleted"
  ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (bucket_id <> 'property-documents' OR NOT public.is_locked_document_delivery_object(name));

COMMIT;

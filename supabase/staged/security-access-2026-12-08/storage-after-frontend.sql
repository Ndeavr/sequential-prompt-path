-- Apply only after the guest browser flow uploads to guest/<uuid>/<file>
-- and analyze-painting-photo accepts storage_path. No file or bucket is changed.
DROP POLICY IF EXISTS "Public can read guest painting photos" ON storage.objects;
DROP POLICY IF EXISTS "Public can upload painting photos to guest folder" ON storage.objects;

CREATE POLICY "Owners and isolated guests upload painting photos"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'painting-photos'
  AND char_length(name) <= 300
  AND position('..' in name) = 0
  AND (
    (
      auth.uid() IS NOT NULL
      AND (storage.foldername(name))[1] = (auth.uid())::text
      AND owner_id = (auth.uid())::text
    )
    OR
    (
      auth.uid() IS NULL
      AND owner_id IS NULL
      AND array_length(storage.foldername(name), 1) = 2
      AND (storage.foldername(name))[1] = 'guest'
      AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND char_length(split_part(name, '/', 3)) BETWEEN 1 AND 120
    )
  )
);

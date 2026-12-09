-- Staff check evaluated once per query (initplan) instead of per stored file; per-row checks caused photo folder listings to time out.
DROP POLICY IF EXISTS "Verified booking file readers" ON storage.objects;
CREATE POLICY "Verified booking file readers" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = ANY (ARRAY['vehicle-photos'::text, 'signed-agreements'::text])
  AND (
    (SELECT public.has_role(auth.uid(), 'admin'::app_role))
    OR (SELECT public.has_role(auth.uid(), 'moderator'::app_role))
    OR public.can_read_booking_file(name)
  )
);
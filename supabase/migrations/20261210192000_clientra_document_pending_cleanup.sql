-- Allow uploaders to remove only their own unfinished document metadata when
-- no Storage object was created.

CREATE OR REPLACE FUNCTION public.business_discard_document_upload(_document_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _document public.business_documents%ROWTYPE;
BEGIN
  SELECT * INTO _document
  FROM public.business_documents
  WHERE id = _document_id
  FOR UPDATE;
  IF NOT FOUND OR _document.upload_status <> 'pending'
     OR _document.created_by IS DISTINCT FROM auth.uid()
     OR NOT public.business_has_permission(_document.workspace_id, 'documents', 'create') THEN
    RAISE EXCEPTION 'Document upload cannot be discarded' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM storage.objects AS object
    WHERE object.bucket_id = 'business-client-documents'
      AND object.name = _document.storage_path
  ) THEN
    RAISE EXCEPTION 'An uploaded object exists; finish the upload instead' USING ERRCODE = '22023';
  END IF;
  DELETE FROM public.business_documents WHERE id = _document_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.business_discard_document_upload(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_discard_document_upload(uuid) TO authenticated;

-- Private workspace-bound business documents. Public portfolio assets remain
-- in the existing studio-assets bucket and are not modified here.

CREATE TABLE public.business_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  client_id uuid,
  project_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 240),
  description text NOT NULL DEFAULT '',
  storage_path text NOT NULL UNIQUE,
  file_name text NOT NULL CHECK (length(btrim(file_name)) BETWEEN 1 AND 255),
  mime_type text NOT NULL CHECK (mime_type IN (
    'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 26214400),
  upload_status text NOT NULL DEFAULT 'pending' CHECK (upload_status IN ('pending', 'ready')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (client_id IS NOT NULL OR project_id IS NOT NULL),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE INDEX business_documents_workspace_created_idx
  ON public.business_documents (workspace_id, created_at DESC);
CREATE INDEX business_documents_project_idx
  ON public.business_documents (workspace_id, project_id, created_at DESC);
CREATE INDEX business_documents_client_idx
  ON public.business_documents (workspace_id, client_id, created_at DESC);

CREATE TRIGGER business_documents_updated_at
  BEFORE UPDATE ON public.business_documents
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

ALTER TABLE public.business_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY business_documents_select ON public.business_documents
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'documents', 'read')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
    AND (upload_status = 'ready' OR created_by = (SELECT auth.uid()))
  );
CREATE POLICY business_documents_insert ON public.business_documents
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'documents', 'create')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
    AND upload_status = 'pending'
    AND created_by = (SELECT auth.uid())
  );
CREATE POLICY business_documents_update ON public.business_documents
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'documents', 'update')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'documents', 'update')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
  );
CREATE POLICY business_documents_delete ON public.business_documents
  FOR DELETE TO authenticated USING (public.business_has_permission(workspace_id, 'documents', 'delete'));

CREATE OR REPLACE FUNCTION public.business_finalize_document_upload(_document_id uuid, _storage_path text)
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
  IF NOT FOUND OR _document.storage_path <> _storage_path
     OR _document.upload_status <> 'pending'
     OR _document.created_by IS DISTINCT FROM auth.uid()
     OR NOT public.business_has_permission(_document.workspace_id, 'documents', 'create') THEN
    RAISE EXCEPTION 'Document upload cannot be finalized' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM storage.objects AS object
    WHERE object.bucket_id = 'business-client-documents'
      AND object.name = _storage_path
  ) THEN
    RAISE EXCEPTION 'Uploaded file was not found' USING ERRCODE = '22023';
  END IF;
  UPDATE public.business_documents
  SET upload_status = 'ready'
  WHERE id = _document_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.business_finalize_document_upload(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_finalize_document_upload(uuid, text) TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.business_documents TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-client-documents', 'business-client-documents', false, 26214400,
  ARRAY[
    'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY business_documents_storage_insert ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'business-client-documents'
    AND split_part(name, '/', 1) IN (
      SELECT allowed.id::text FROM public.business_workspace_ids() AS allowed(id)
    )
    AND EXISTS (
      SELECT 1 FROM public.business_documents AS document
      WHERE document.workspace_id::text = split_part(name, '/', 1)
        AND document.id::text = split_part(name, '/', 2)
        AND document.storage_path = name
        AND document.upload_status = 'pending'
        AND document.created_by = (SELECT auth.uid())
        AND public.business_has_permission(document.workspace_id, 'documents', 'create')
    )
  );
CREATE POLICY business_documents_storage_select ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'business-client-documents'
    AND EXISTS (
      SELECT 1 FROM public.business_documents AS document
      WHERE document.workspace_id::text = split_part(name, '/', 1)
        AND document.id::text = split_part(name, '/', 2)
        AND document.storage_path = name
        AND document.upload_status = 'ready'
        AND public.business_has_permission(document.workspace_id, 'documents', 'read')
        AND (document.client_id IS NULL OR public.business_has_permission(document.workspace_id, 'clients', 'read'))
        AND (document.project_id IS NULL OR public.business_has_permission(document.workspace_id, 'projects', 'read'))
    )
  );
CREATE POLICY business_documents_storage_delete ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'business-client-documents'
    AND EXISTS (
      SELECT 1 FROM public.business_documents AS document
      WHERE document.workspace_id::text = split_part(name, '/', 1)
        AND document.id::text = split_part(name, '/', 2)
        AND document.storage_path = name
        AND public.business_has_permission(document.workspace_id, 'documents', 'delete')
    )
  );

COMMENT ON TABLE public.business_documents IS
  'Private workspace-scoped client and project files; metadata and Storage objects share the same access checks.';

-- Public portfolio enquiries become workspace-scoped CRM leads. Public callers
-- can only submit through the rate-limited function; they cannot read lead data.
CREATE TABLE public.business_public_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 160),
  email text NOT NULL CHECK (length(email) BETWEEN 3 AND 320),
  company text NOT NULL DEFAULT '' CHECK (length(company) <= 160),
  message text NOT NULL CHECK (length(btrim(message)) BETWEEN 10 AND 5000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'converted', 'closed')),
  converted_client_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, id),
  FOREIGN KEY (workspace_id, converted_client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE SET NULL (converted_client_id)
);
CREATE INDEX business_public_leads_workspace_created_idx
  ON public.business_public_leads (workspace_id, created_at DESC);
ALTER TABLE public.business_public_leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY business_public_leads_select ON public.business_public_leads
  FOR SELECT TO authenticated USING (
    workspace_id IN (SELECT public.business_workspace_ids())
    AND public.business_has_permission(workspace_id, 'clients', 'read')
  );
CREATE POLICY business_public_leads_update ON public.business_public_leads
  FOR UPDATE TO authenticated USING (
    workspace_id IN (SELECT public.business_workspace_ids())
    AND public.business_has_permission(workspace_id, 'clients', 'update')
  ) WITH CHECK (
    workspace_id IN (SELECT public.business_workspace_ids())
    AND public.business_has_permission(workspace_id, 'clients', 'update')
  );
CREATE POLICY business_public_leads_delete ON public.business_public_leads
  FOR DELETE TO authenticated USING (
    workspace_id IN (SELECT public.business_workspace_ids())
    AND public.business_has_permission(workspace_id, 'clients', 'delete')
  );
GRANT SELECT, UPDATE, DELETE ON public.business_public_leads TO authenticated;
REVOKE ALL ON public.business_public_leads FROM PUBLIC, anon;

CREATE TABLE public.business_public_lead_rate_limits (
  ip_digest text PRIMARY KEY CHECK (length(ip_digest) = 64),
  window_started_at timestamptz NOT NULL,
  submission_count integer NOT NULL CHECK (submission_count BETWEEN 1 AND 6),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.business_public_lead_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_public_lead_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.business_submit_public_lead(
  _full_name text,
  _email text,
  _company text,
  _message text,
  _website text,
  _ip_digest text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _workspace_id uuid;
  _window timestamptz;
  _count integer;
  _owner_id uuid;
BEGIN
  IF COALESCE(_website, '') <> '' THEN RETURN true; END IF;
  IF length(btrim(COALESCE(_full_name, ''))) NOT BETWEEN 1 AND 160
     OR length(COALESCE(_email, '')) NOT BETWEEN 3 AND 320
     OR _email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     OR length(COALESCE(_company, '')) > 160
     OR length(btrim(COALESCE(_message, ''))) NOT BETWEEN 10 AND 5000
     OR COALESCE(_ip_digest, '') !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Please check the enquiry details.' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.business_public_lead_rate_limits
  WHERE updated_at < now() - interval '30 days';
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(_ip_digest, 0));
  INSERT INTO public.business_public_lead_rate_limits (ip_digest, window_started_at, submission_count)
  VALUES (_ip_digest, now(), 1)
  ON CONFLICT (ip_digest) DO UPDATE SET
    window_started_at = CASE
      WHEN business_public_lead_rate_limits.window_started_at < now() - interval '24 hours' THEN now()
      ELSE business_public_lead_rate_limits.window_started_at END,
    submission_count = CASE
      WHEN business_public_lead_rate_limits.window_started_at < now() - interval '24 hours' THEN 1
      ELSE business_public_lead_rate_limits.submission_count + 1 END,
    updated_at = now()
  RETURNING window_started_at, submission_count INTO _window, _count;
  IF _window >= now() - interval '24 hours' AND _count > 5 THEN
    RAISE EXCEPTION 'Too many enquiries. Please try again tomorrow.' USING ERRCODE = 'P0001';
  END IF;

  SELECT workspace.id, workspace.owner_user_id INTO _workspace_id, _owner_id
  FROM public.business_workspaces workspace ORDER BY workspace.created_at LIMIT 1;
  IF _workspace_id IS NULL THEN
    RAISE EXCEPTION 'Enquiry form is temporarily unavailable.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.business_public_leads (workspace_id, full_name, email, company, message)
  VALUES (_workspace_id, btrim(_full_name), lower(btrim(_email)), btrim(COALESCE(_company, '')), btrim(_message));
  INSERT INTO public.business_notifications (workspace_id, recipient_user_id, event_type, title, body, href)
  VALUES (_workspace_id, _owner_id, 'public_lead', 'New project enquiry',
    btrim(_full_name) || ' sent a project enquiry.', '/console/clients');
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.business_submit_public_lead(text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_submit_public_lead(text, text, text, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.business_convert_public_lead(_lead_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _lead public.business_public_leads%ROWTYPE;
  _client_id uuid;
BEGIN
  SELECT * INTO _lead FROM public.business_public_leads WHERE id = _lead_id FOR UPDATE;
  IF NOT FOUND OR NOT public.business_has_permission(_lead.workspace_id, 'clients', 'create')
     OR NOT public.business_has_permission(_lead.workspace_id, 'clients', 'update') THEN
    RAISE EXCEPTION 'Lead access denied' USING ERRCODE = '42501';
  END IF;
  IF _lead.converted_client_id IS NOT NULL THEN RETURN _lead.converted_client_id; END IF;
  INSERT INTO public.business_clients (
    workspace_id, client_name, company_name, primary_contact_name, email, notes
  ) VALUES (
    _lead.workspace_id, _lead.full_name, NULLIF(_lead.company, ''), _lead.full_name,
    _lead.email, 'Public project enquiry: ' || _lead.message
  ) RETURNING id INTO _client_id;
  UPDATE public.business_public_leads
  SET status = 'converted', converted_client_id = _client_id, updated_at = now()
  WHERE id = _lead.id;
  RETURN _client_id;
END;
$$;
REVOKE ALL ON FUNCTION public.business_convert_public_lead(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.business_convert_public_lead(uuid) TO authenticated;

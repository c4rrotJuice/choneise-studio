-- Token-scoped client project updates and feedback. Public clients can only
-- read the project snapshot behind a valid link and submit bounded comments.

CREATE TABLE public.business_project_portal_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE INDEX business_project_portal_tokens_project_idx
  ON public.business_project_portal_tokens (workspace_id, project_id, created_at DESC);

CREATE TABLE public.business_project_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id uuid NOT NULL,
  portal_token_id uuid NOT NULL,
  comment_type text NOT NULL CHECK (comment_type IN ('comment', 'change_request')),
  author_name text NOT NULL CHECK (length(btrim(author_name)) BETWEEN 1 AND 200),
  author_email text NOT NULL CHECK (length(btrim(author_email)) BETWEEN 3 AND 320),
  message text NOT NULL CHECK (length(btrim(message)) BETWEEN 1 AND 12000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  studio_response text,
  responded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, portal_token_id)
    REFERENCES public.business_project_portal_tokens(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE INDEX business_project_comments_project_idx
  ON public.business_project_comments (workspace_id, project_id, created_at DESC);

ALTER TABLE public.business_project_portal_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_project_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_project_portal_tokens_select ON public.business_project_portal_tokens
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'projects', 'update')
  );
CREATE POLICY business_project_portal_tokens_insert ON public.business_project_portal_tokens
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'projects', 'update')
    AND created_by = (SELECT auth.uid())
    AND expires_at > now()
    AND EXISTS (
      SELECT 1 FROM public.business_projects project
      WHERE project.workspace_id = business_project_portal_tokens.workspace_id
        AND project.id = business_project_portal_tokens.project_id
        AND project.client_id IS NOT NULL
    )
  );
CREATE POLICY business_project_portal_tokens_update ON public.business_project_portal_tokens
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'projects', 'update')
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'projects', 'update')
    AND (responded_by IS NULL OR responded_by = (SELECT auth.uid()))
  );
GRANT SELECT, INSERT, UPDATE ON TABLE public.business_project_portal_tokens TO authenticated;
REVOKE ALL ON TABLE public.business_project_portal_tokens FROM anon;

CREATE POLICY business_project_comments_select ON public.business_project_comments
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'projects', 'read')
  );
CREATE POLICY business_project_comments_update ON public.business_project_comments
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'projects', 'update')
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'projects', 'update')
  );
GRANT SELECT ON TABLE public.business_project_comments TO authenticated;
GRANT UPDATE (status, studio_response, responded_by, responded_at)
  ON TABLE public.business_project_comments TO authenticated;
REVOKE ALL ON TABLE public.business_project_comments FROM anon;

ALTER TABLE public.business_notifications
  DROP CONSTRAINT business_notifications_event_type_check;
ALTER TABLE public.business_notifications
  ADD CONSTRAINT business_notifications_event_type_check CHECK (event_type IN (
    'task_assigned', 'proposal_response', 'contract_signed', 'invoice_payment',
    'project_comment'
  ));

CREATE OR REPLACE FUNCTION public.business_portal_project(_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF _token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
    'id', project.id,
    'name', project.name,
    'description', project.description,
    'status', project.status,
    'start_date', project.start_date,
    'due_date', project.due_date,
    'milestones', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'title', milestone.title,
        'description', milestone.description,
        'status', milestone.status,
        'due_date', milestone.due_date
      ) ORDER BY milestone.sort_order, milestone.due_date NULLS LAST, milestone.created_at)
      FROM public.business_milestones milestone
      WHERE milestone.workspace_id = project.workspace_id
        AND milestone.project_id = project.id
        AND milestone.status <> 'cancelled'
    ), '[]'::jsonb),
    'task_progress', jsonb_build_object(
      'completed', (
        SELECT count(*) FROM public.business_tasks task
        WHERE task.workspace_id = project.workspace_id
          AND task.project_id = project.id AND task.status = 'done'
      ),
      'total', (
        SELECT count(*) FROM public.business_tasks task
        WHERE task.workspace_id = project.workspace_id
          AND task.project_id = project.id AND task.status <> 'cancelled'
      )
    ),
    'comments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', comment.id,
        'comment_type', comment.comment_type,
        'author_name', comment.author_name,
        'message', comment.message,
        'status', comment.status,
        'studio_response', comment.studio_response,
        'responded_at', comment.responded_at,
        'created_at', comment.created_at
      ) ORDER BY comment.created_at)
      FROM public.business_project_comments comment
      WHERE comment.workspace_id = project.workspace_id
        AND comment.project_id = project.id
    ), '[]'::jsonb)
  ) INTO _result
  FROM public.business_project_portal_tokens token
  JOIN public.business_projects project
    ON project.workspace_id = token.workspace_id AND project.id = token.project_id
  WHERE token.token_hash = _token_hash
    AND token.revoked_at IS NULL
    AND token.expires_at > now()
    AND project.client_id IS NOT NULL;

  IF _result IS NOT NULL THEN
    UPDATE public.business_project_portal_tokens
    SET last_used_at = now()
    WHERE token_hash = _token_hash;
  END IF;
  RETURN _result;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_portal_project_comment(
  _token_hash text,
  _author_name text,
  _author_email text,
  _comment_type text,
  _message text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _token_id uuid;
  _workspace_id uuid;
  _project_id uuid;
  _comment_id uuid;
  _created_at timestamptz;
  _recent_count integer;
BEGIN
  IF _token_hash !~ '^[0-9a-f]{64}$'
     OR _comment_type NOT IN ('comment', 'change_request')
     OR length(btrim(COALESCE(_author_name, ''))) NOT BETWEEN 1 AND 200
     OR length(btrim(COALESCE(_author_email, ''))) NOT BETWEEN 3 AND 320
     OR position('@' IN btrim(COALESCE(_author_email, ''))) < 2
     OR length(btrim(COALESCE(_message, ''))) NOT BETWEEN 1 AND 12000 THEN
    RAISE EXCEPTION 'Project feedback is invalid' USING ERRCODE = '22023';
  END IF;

  SELECT token.id, token.workspace_id, token.project_id
  INTO _token_id, _workspace_id, _project_id
  FROM public.business_project_portal_tokens token
  JOIN public.business_projects project
    ON project.workspace_id = token.workspace_id AND project.id = token.project_id
  WHERE token.token_hash = _token_hash
    AND token.revoked_at IS NULL
    AND token.expires_at > now()
    AND project.client_id IS NOT NULL
  FOR UPDATE OF token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project link is unavailable' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO _recent_count
  FROM public.business_project_comments comment
  WHERE comment.workspace_id = _workspace_id
    AND comment.portal_token_id = _token_id
    AND comment.created_at > now() - interval '15 minutes';
  IF _recent_count >= 8 THEN
    RAISE EXCEPTION 'Too many messages. Please try again later.' USING ERRCODE = '54000';
  END IF;

  INSERT INTO public.business_project_comments (
    workspace_id, project_id, portal_token_id, comment_type,
    author_name, author_email, message
  ) VALUES (
    _workspace_id, _project_id, _token_id, _comment_type,
    btrim(_author_name), lower(btrim(_author_email)), btrim(_message)
  ) RETURNING id, created_at INTO _comment_id, _created_at;
  UPDATE public.business_project_portal_tokens
  SET last_used_at = now()
  WHERE id = _token_id;
  RETURN jsonb_build_object('id', _comment_id, 'created_at', _created_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.business_notify_project_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _project_name text;
BEGIN
  SELECT project.name INTO _project_name
  FROM public.business_projects project
  WHERE project.workspace_id = NEW.workspace_id AND project.id = NEW.project_id;
  PERFORM public.business_notify_workspace_owner(
    NEW.workspace_id,
    'project_comment',
    CASE WHEN NEW.comment_type = 'change_request'
      THEN 'Project change request received' ELSE 'Project comment received' END,
    'A client left feedback on ' || COALESCE(_project_name, 'a project') || '.',
    '/console/client-projects'
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER business_project_comments_notify_owner
  AFTER INSERT ON public.business_project_comments
  FOR EACH ROW EXECUTE FUNCTION public.business_notify_project_comment();

REVOKE ALL ON FUNCTION public.business_portal_project(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_portal_project_comment(text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_notify_project_comment() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_portal_project(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_portal_project_comment(text, text, text, text, text) TO anon, authenticated;

COMMENT ON TABLE public.business_project_portal_tokens IS
  'Hash-only client project links; raw bearer tokens never enter the database.';
COMMENT ON TABLE public.business_project_comments IS
  'Token-authenticated client comments/change requests and workspace replies for business projects.';

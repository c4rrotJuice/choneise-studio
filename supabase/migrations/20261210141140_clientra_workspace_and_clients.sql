-- Clientra business workspace and client foundation.
-- Additive only: Choneise's portfolio `projects`, `assets`, and `studio-assets`
-- bucket remain unchanged. Business records live in their own namespace and
-- are scoped to a workspace rooted in the existing Supabase Auth user.

CREATE TABLE public.business_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Choneise Studio'
    CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  default_currency text NOT NULL DEFAULT 'UGX'
    CHECK (default_currency IN ('UGX', 'USD')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, owner_user_id)
);

CREATE TABLE public.business_workspace_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  invited_email text,
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  role text NOT NULL DEFAULT 'custom'
    CHECK (role IN ('admin', 'manager', 'contributor', 'viewer', 'custom')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'revoked')),
  can_view_financials boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (invited_email IS NULL OR length(btrim(invited_email)) BETWEEN 3 AND 320),
  CHECK (
    (status = 'pending' AND user_id IS NULL AND invited_email IS NOT NULL)
    OR (status = 'active' AND user_id IS NOT NULL)
    OR status = 'revoked'
  ),
  UNIQUE (workspace_id, id)
);

CREATE UNIQUE INDEX business_workspace_members_active_user_uidx
  ON public.business_workspace_members (workspace_id, user_id)
  WHERE user_id IS NOT NULL AND status = 'active';

CREATE UNIQUE INDEX business_workspace_members_pending_email_uidx
  ON public.business_workspace_members (workspace_id, lower(btrim(invited_email)))
  WHERE status = 'pending' AND invited_email IS NOT NULL;

CREATE TABLE public.business_member_permissions (
  workspace_id uuid NOT NULL,
  team_member_id uuid NOT NULL,
  module text NOT NULL CHECK (module IN (
    'clients', 'projects', 'tasks', 'proposals', 'contracts', 'templates',
    'timesheets', 'invoices', 'expenses', 'notes', 'documents', 'notifications', 'settings'
  )),
  can_create boolean NOT NULL DEFAULT false,
  can_read boolean NOT NULL DEFAULT false,
  can_update boolean NOT NULL DEFAULT false,
  can_delete boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_member_id, module),
  FOREIGN KEY (workspace_id, team_member_id)
    REFERENCES public.business_workspace_members(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE public.business_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  client_name text NOT NULL CHECK (length(btrim(client_name)) BETWEEN 1 AND 200),
  company_name text,
  primary_contact_name text,
  email text,
  phone text,
  billing_address text,
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_client_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  client_id uuid NOT NULL,
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 200),
  title text,
  email text,
  phone text,
  is_primary boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE UNIQUE INDEX business_client_contacts_primary_uidx
  ON public.business_client_contacts (workspace_id, client_id)
  WHERE is_primary;

CREATE INDEX business_workspace_members_user_idx
  ON public.business_workspace_members (user_id, status)
  WHERE user_id IS NOT NULL;

CREATE INDEX business_clients_workspace_status_updated_idx
  ON public.business_clients (workspace_id, status, updated_at DESC);

CREATE INDEX business_client_contacts_workspace_client_idx
  ON public.business_client_contacts (workspace_id, client_id, full_name);

CREATE OR REPLACE FUNCTION public.business_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER business_workspaces_updated_at
  BEFORE UPDATE ON public.business_workspaces
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

CREATE TRIGGER business_workspace_members_updated_at
  BEFORE UPDATE ON public.business_workspace_members
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

CREATE TRIGGER business_member_permissions_updated_at
  BEFORE UPDATE ON public.business_member_permissions
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

CREATE TRIGGER business_clients_updated_at
  BEFORE UPDATE ON public.business_clients
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

CREATE TRIGGER business_client_contacts_updated_at
  BEFORE UPDATE ON public.business_client_contacts
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

CREATE OR REPLACE FUNCTION public.business_workspace_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT w.id
  FROM public.business_workspaces AS w
  WHERE w.owner_user_id = (SELECT auth.uid())
  UNION
  SELECT m.workspace_id
  FROM public.business_workspace_members AS m
  WHERE m.user_id = (SELECT auth.uid())
    AND m.status = 'active'
$$;

CREATE OR REPLACE FUNCTION public.business_has_permission(
  _workspace_id uuid,
  _module text,
  _action text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN _action NOT IN ('create', 'read', 'update', 'delete') THEN false
    ELSE
      EXISTS (
        SELECT 1
        FROM public.business_workspaces AS w
        WHERE w.id = _workspace_id
          AND w.owner_user_id = (SELECT auth.uid())
      )
      OR EXISTS (
        SELECT 1
        FROM public.business_workspace_members AS m
        LEFT JOIN public.business_member_permissions AS p
          ON p.workspace_id = m.workspace_id
          AND p.team_member_id = m.id
          AND p.module = _module
        WHERE m.workspace_id = _workspace_id
          AND m.user_id = (SELECT auth.uid())
          AND m.status = 'active'
          AND (
            m.role IN ('admin', 'manager')
            OR CASE _action
              WHEN 'create' THEN COALESCE(p.can_create, false)
              WHEN 'read' THEN COALESCE(p.can_read, false)
              WHEN 'update' THEN COALESCE(p.can_update, false)
              WHEN 'delete' THEN COALESCE(p.can_delete, false)
              ELSE false
            END
          )
      )
  END
$$;

CREATE OR REPLACE FUNCTION public.business_can_manage_team(_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_workspaces AS w
    WHERE w.id = _workspace_id
      AND w.owner_user_id = (SELECT auth.uid())
  ) OR EXISTS (
    SELECT 1
    FROM public.business_workspace_members AS m
    WHERE m.workspace_id = _workspace_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND m.role = 'admin'
  )
$$;

CREATE OR REPLACE FUNCTION public.business_ensure_workspace(_workspace_name text DEFAULT 'Choneise Studio')
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _owner_id uuid := auth.uid();
  _workspace_id uuid;
BEGIN
  IF _owner_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to create a workspace'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.business_workspaces (owner_user_id, name)
  VALUES (
    _owner_id,
    COALESCE(NULLIF(btrim(_workspace_name), ''), 'Choneise Studio')
  )
  ON CONFLICT (owner_user_id) DO NOTHING;

  SELECT w.id INTO _workspace_id
  FROM public.business_workspaces AS w
  WHERE w.owner_user_id = _owner_id;

  RETURN _workspace_id;
END;
$$;

ALTER TABLE public.business_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_member_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_client_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_workspaces_select_member
  ON public.business_workspaces FOR SELECT TO authenticated
  USING (id IN (SELECT public.business_workspace_ids()));
CREATE POLICY business_workspaces_insert_owner
  ON public.business_workspaces FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = (SELECT auth.uid()));
CREATE POLICY business_workspaces_update_owner
  ON public.business_workspaces FOR UPDATE TO authenticated
  USING (owner_user_id = (SELECT auth.uid()))
  WITH CHECK (owner_user_id = (SELECT auth.uid()));
CREATE POLICY business_workspaces_delete_owner
  ON public.business_workspaces FOR DELETE TO authenticated
  USING (owner_user_id = (SELECT auth.uid()));

CREATE POLICY business_workspace_members_select_self_or_admin
  ON public.business_workspace_members FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.business_can_manage_team(workspace_id)
  );
CREATE POLICY business_workspace_members_insert_invitation
  ON public.business_workspace_members FOR INSERT TO authenticated
  WITH CHECK (
    public.business_can_manage_team(workspace_id)
    AND status = 'pending'
    AND user_id IS NULL
    AND invited_by = (SELECT auth.uid())
  );
CREATE POLICY business_workspace_members_update_admin
  ON public.business_workspace_members FOR UPDATE TO authenticated
  USING (public.business_can_manage_team(workspace_id))
  WITH CHECK (public.business_can_manage_team(workspace_id));
CREATE POLICY business_workspace_members_delete_admin
  ON public.business_workspace_members FOR DELETE TO authenticated
  USING (public.business_can_manage_team(workspace_id));

CREATE POLICY business_member_permissions_select_self_or_admin
  ON public.business_member_permissions FOR SELECT TO authenticated
  USING (
    public.business_can_manage_team(workspace_id)
    OR EXISTS (
      SELECT 1 FROM public.business_workspace_members AS m
      WHERE m.id = team_member_id
        AND m.workspace_id = business_member_permissions.workspace_id
        AND m.user_id = (SELECT auth.uid())
        AND m.status = 'active'
    )
  );
CREATE POLICY business_member_permissions_insert_admin
  ON public.business_member_permissions FOR INSERT TO authenticated
  WITH CHECK (public.business_can_manage_team(workspace_id));
CREATE POLICY business_member_permissions_update_admin
  ON public.business_member_permissions FOR UPDATE TO authenticated
  USING (public.business_can_manage_team(workspace_id))
  WITH CHECK (public.business_can_manage_team(workspace_id));
CREATE POLICY business_member_permissions_delete_admin
  ON public.business_member_permissions FOR DELETE TO authenticated
  USING (public.business_can_manage_team(workspace_id));

CREATE POLICY business_clients_select
  ON public.business_clients FOR SELECT TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'read'));
CREATE POLICY business_clients_insert
  ON public.business_clients FOR INSERT TO authenticated
  WITH CHECK (public.business_has_permission(workspace_id, 'clients', 'create'));
CREATE POLICY business_clients_update
  ON public.business_clients FOR UPDATE TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'update'))
  WITH CHECK (public.business_has_permission(workspace_id, 'clients', 'update'));
CREATE POLICY business_clients_delete
  ON public.business_clients FOR DELETE TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'delete'));

CREATE POLICY business_client_contacts_select
  ON public.business_client_contacts FOR SELECT TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'read'));
CREATE POLICY business_client_contacts_insert
  ON public.business_client_contacts FOR INSERT TO authenticated
  WITH CHECK (public.business_has_permission(workspace_id, 'clients', 'create'));
CREATE POLICY business_client_contacts_update
  ON public.business_client_contacts FOR UPDATE TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'update'))
  WITH CHECK (public.business_has_permission(workspace_id, 'clients', 'update'));
CREATE POLICY business_client_contacts_delete
  ON public.business_client_contacts FOR DELETE TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'delete'));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.business_workspaces,
  public.business_workspace_members,
  public.business_member_permissions,
  public.business_clients,
  public.business_client_contacts
TO authenticated;

REVOKE ALL ON FUNCTION public.business_workspace_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_has_permission(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_can_manage_team(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_ensure_workspace(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_workspace_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION public.business_has_permission(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.business_can_manage_team(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.business_ensure_workspace(text) TO authenticated;

COMMENT ON TABLE public.business_workspaces IS
  'Clientra business workspaces. Separate from Choneise Studio portfolio content.';
COMMENT ON TABLE public.business_clients IS
  'Private business clients, scoped to a business workspace.';
COMMENT ON TABLE public.business_client_contacts IS
  'Client contact history and additional contacts, scoped to the client workspace.';

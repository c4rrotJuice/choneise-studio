-- Client contact history for the Clientra client module.

CREATE TABLE public.business_client_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  client_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('call', 'email', 'meeting', 'note', 'other')),
  subject text NOT NULL CHECK (length(btrim(subject)) BETWEEN 1 AND 240),
  details text NOT NULL DEFAULT '',
  happened_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE INDEX business_client_interactions_timeline_idx
  ON public.business_client_interactions (workspace_id, client_id, happened_at DESC, created_at DESC);

CREATE TRIGGER business_client_interactions_updated_at
  BEFORE UPDATE ON public.business_client_interactions
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

ALTER TABLE public.business_client_interactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_client_interactions_select
  ON public.business_client_interactions FOR SELECT TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'read'));
CREATE POLICY business_client_interactions_insert
  ON public.business_client_interactions FOR INSERT TO authenticated
  WITH CHECK (public.business_has_permission(workspace_id, 'clients', 'create'));
CREATE POLICY business_client_interactions_update
  ON public.business_client_interactions FOR UPDATE TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'update'))
  WITH CHECK (public.business_has_permission(workspace_id, 'clients', 'update'));
CREATE POLICY business_client_interactions_delete
  ON public.business_client_interactions FOR DELETE TO authenticated
  USING (public.business_has_permission(workspace_id, 'clients', 'delete'));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.business_client_interactions TO authenticated;

COMMENT ON TABLE public.business_client_interactions IS
  'Timestamped client touchpoints and notes, scoped to its business workspace.';

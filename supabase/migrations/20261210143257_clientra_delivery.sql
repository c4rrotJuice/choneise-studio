-- Clientra delivery records: intentionally separate from Choneise portfolio
-- projects, which remain the source of truth for public studio work.

CREATE TABLE public.business_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  client_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'planning'
    CHECK (status IN ('planning', 'active', 'on_hold', 'completed', 'cancelled')),
  billing_type text NOT NULL DEFAULT 'fixed'
    CHECK (billing_type IN ('fixed', 'hourly', 'retainer', 'non_billable')),
  budget_amount numeric(16, 2) CHECK (budget_amount IS NULL OR budget_amount >= 0),
  currency text NOT NULL DEFAULT 'UGX' CHECK (currency IN ('UGX', 'USD')),
  start_date date,
  due_date date,
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_date IS NULL OR due_date IS NULL OR due_date >= start_date),
  CHECK (budget_amount IS NULL OR currency <> 'UGX' OR budget_amount = trunc(budget_amount)),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE SET NULL (client_id),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id uuid NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  due_date date,
  sort_order integer NOT NULL DEFAULT 0,
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, id, project_id)
);

CREATE TABLE public.business_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  project_id uuid,
  milestone_id uuid,
  assigned_member_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 240),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'blocked', 'done')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  due_date date,
  completed_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, milestone_id, project_id)
    REFERENCES public.business_milestones(workspace_id, id, project_id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, assigned_member_id)
    REFERENCES public.business_workspace_members(workspace_id, id) ON DELETE SET NULL (assigned_member_id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, id, project_id)
);

CREATE TABLE public.business_time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  project_id uuid,
  task_id uuid,
  team_member_id uuid,
  description text NOT NULL DEFAULT '',
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer NOT NULL CHECK (duration_seconds > 0 AND duration_seconds <= 604800),
  billable boolean NOT NULL DEFAULT true,
  entry_date date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (started_at IS NULL OR ended_at IS NULL OR ended_at > started_at),
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, task_id, project_id)
    REFERENCES public.business_tasks(workspace_id, id, project_id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, team_member_id)
    REFERENCES public.business_workspace_members(workspace_id, id) ON DELETE SET NULL (team_member_id),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  client_id uuid,
  project_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 240),
  body text NOT NULL DEFAULT '',
  pinned boolean NOT NULL DEFAULT false,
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

CREATE INDEX business_projects_workspace_status_idx
  ON public.business_projects (workspace_id, status, updated_at DESC);
CREATE INDEX business_projects_client_idx
  ON public.business_projects (workspace_id, client_id, updated_at DESC);
CREATE INDEX business_milestones_project_due_idx
  ON public.business_milestones (workspace_id, project_id, due_date, sort_order);
CREATE INDEX business_tasks_workspace_status_due_idx
  ON public.business_tasks (workspace_id, status, due_date, sort_order);
CREATE INDEX business_tasks_project_idx
  ON public.business_tasks (workspace_id, project_id, status, sort_order);
CREATE INDEX business_tasks_assigned_idx
  ON public.business_tasks (workspace_id, assigned_member_id, status, due_date);
CREATE INDEX business_time_entries_project_date_idx
  ON public.business_time_entries (workspace_id, project_id, entry_date DESC);
CREATE INDEX business_time_entries_member_date_idx
  ON public.business_time_entries (workspace_id, team_member_id, entry_date DESC);
CREATE INDEX business_notes_client_idx
  ON public.business_notes (workspace_id, client_id, pinned DESC, updated_at DESC);
CREATE INDEX business_notes_project_idx
  ON public.business_notes (workspace_id, project_id, pinned DESC, updated_at DESC);

CREATE TRIGGER business_projects_updated_at
  BEFORE UPDATE ON public.business_projects
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_milestones_updated_at
  BEFORE UPDATE ON public.business_milestones
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_tasks_updated_at
  BEFORE UPDATE ON public.business_tasks
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_time_entries_updated_at
  BEFORE UPDATE ON public.business_time_entries
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_notes_updated_at
  BEFORE UPDATE ON public.business_notes
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

CREATE OR REPLACE FUNCTION public.business_sync_task_links()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  _milestone_project_id uuid;
BEGIN
  IF NEW.milestone_id IS NOT NULL THEN
    SELECT m.project_id INTO _milestone_project_id
    FROM public.business_milestones AS m
    WHERE m.workspace_id = NEW.workspace_id AND m.id = NEW.milestone_id;
    IF _milestone_project_id IS NULL THEN
      RAISE EXCEPTION 'Milestone is not available in this workspace'
        USING ERRCODE = '23503';
    END IF;
    IF NEW.project_id IS NULL THEN
      NEW.project_id := _milestone_project_id;
    ELSIF NEW.project_id <> _milestone_project_id THEN
      RAISE EXCEPTION 'Task and milestone must belong to the same project'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER business_tasks_sync_links
  BEFORE INSERT OR UPDATE OF workspace_id, project_id, milestone_id ON public.business_tasks
  FOR EACH ROW EXECUTE FUNCTION public.business_sync_task_links();

CREATE OR REPLACE FUNCTION public.business_sync_time_entry_links()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  _task_project_id uuid;
BEGIN
  IF NEW.task_id IS NOT NULL THEN
    SELECT t.project_id INTO _task_project_id
    FROM public.business_tasks AS t
    WHERE t.workspace_id = NEW.workspace_id AND t.id = NEW.task_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Task is not available in this workspace'
        USING ERRCODE = '23503';
    END IF;
    IF NEW.project_id IS NULL THEN
      NEW.project_id := _task_project_id;
    ELSIF NEW.project_id IS DISTINCT FROM _task_project_id THEN
      RAISE EXCEPTION 'Time entry and task must belong to the same project'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER business_time_entries_sync_links
  BEFORE INSERT OR UPDATE OF workspace_id, project_id, task_id ON public.business_time_entries
  FOR EACH ROW EXECUTE FUNCTION public.business_sync_time_entry_links();

CREATE OR REPLACE FUNCTION public.business_sync_task_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'done' AND OLD.status IS DISTINCT FROM NEW.status THEN
    NEW.completed_at := now();
  ELSIF NEW.status <> 'done' THEN
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER business_tasks_sync_state
  BEFORE UPDATE OF status ON public.business_tasks
  FOR EACH ROW EXECUTE FUNCTION public.business_sync_task_state();

CREATE OR REPLACE FUNCTION public.business_sync_milestone_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM NEW.status THEN
    NEW.completed_at := now();
  ELSIF NEW.status <> 'completed' THEN
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER business_milestones_sync_state
  BEFORE UPDATE OF status ON public.business_milestones
  FOR EACH ROW EXECUTE FUNCTION public.business_sync_milestone_state();

ALTER TABLE public.business_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_projects_select ON public.business_projects
  FOR SELECT TO authenticated USING (public.business_has_permission(workspace_id, 'projects', 'read'));
CREATE POLICY business_projects_insert ON public.business_projects
  FOR INSERT TO authenticated WITH CHECK (public.business_has_permission(workspace_id, 'projects', 'create'));
CREATE POLICY business_projects_update ON public.business_projects
  FOR UPDATE TO authenticated USING (public.business_has_permission(workspace_id, 'projects', 'update'))
  WITH CHECK (public.business_has_permission(workspace_id, 'projects', 'update'));
CREATE POLICY business_projects_delete ON public.business_projects
  FOR DELETE TO authenticated USING (public.business_has_permission(workspace_id, 'projects', 'delete'));

CREATE POLICY business_milestones_select ON public.business_milestones
  FOR SELECT TO authenticated USING (public.business_has_permission(workspace_id, 'projects', 'read'));
CREATE POLICY business_milestones_insert ON public.business_milestones
  FOR INSERT TO authenticated WITH CHECK (public.business_has_permission(workspace_id, 'projects', 'create'));
CREATE POLICY business_milestones_update ON public.business_milestones
  FOR UPDATE TO authenticated USING (public.business_has_permission(workspace_id, 'projects', 'update'))
  WITH CHECK (public.business_has_permission(workspace_id, 'projects', 'update'));
CREATE POLICY business_milestones_delete ON public.business_milestones
  FOR DELETE TO authenticated USING (public.business_has_permission(workspace_id, 'projects', 'delete'));

CREATE POLICY business_tasks_select ON public.business_tasks
  FOR SELECT TO authenticated USING (public.business_has_permission(workspace_id, 'tasks', 'read'));
CREATE POLICY business_tasks_insert ON public.business_tasks
  FOR INSERT TO authenticated WITH CHECK (public.business_has_permission(workspace_id, 'tasks', 'create'));
CREATE POLICY business_tasks_update ON public.business_tasks
  FOR UPDATE TO authenticated USING (public.business_has_permission(workspace_id, 'tasks', 'update'))
  WITH CHECK (public.business_has_permission(workspace_id, 'tasks', 'update'));
CREATE POLICY business_tasks_delete ON public.business_tasks
  FOR DELETE TO authenticated USING (public.business_has_permission(workspace_id, 'tasks', 'delete'));

CREATE POLICY business_time_entries_select ON public.business_time_entries
  FOR SELECT TO authenticated USING (public.business_has_permission(workspace_id, 'timesheets', 'read'));
CREATE POLICY business_time_entries_insert ON public.business_time_entries
  FOR INSERT TO authenticated WITH CHECK (public.business_has_permission(workspace_id, 'timesheets', 'create'));
CREATE POLICY business_time_entries_update ON public.business_time_entries
  FOR UPDATE TO authenticated USING (public.business_has_permission(workspace_id, 'timesheets', 'update'))
  WITH CHECK (public.business_has_permission(workspace_id, 'timesheets', 'update'));
CREATE POLICY business_time_entries_delete ON public.business_time_entries
  FOR DELETE TO authenticated USING (public.business_has_permission(workspace_id, 'timesheets', 'delete'));

CREATE POLICY business_notes_select ON public.business_notes
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'notes', 'read')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
  );
CREATE POLICY business_notes_insert ON public.business_notes
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'notes', 'create')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
  );
CREATE POLICY business_notes_update ON public.business_notes
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'notes', 'update')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'notes', 'update')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
  );
CREATE POLICY business_notes_delete ON public.business_notes
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'notes', 'delete')
    AND (client_id IS NULL OR public.business_has_permission(workspace_id, 'clients', 'read'))
    AND (project_id IS NULL OR public.business_has_permission(workspace_id, 'projects', 'read'))
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.business_projects,
  public.business_milestones,
  public.business_tasks,
  public.business_time_entries,
  public.business_notes
TO authenticated;

COMMENT ON TABLE public.business_projects IS
  'Clientra client delivery projects, kept separate from the public portfolio projects table.';
COMMENT ON TABLE public.business_time_entries IS
  'Workspace-scoped task and project time tracking records.';

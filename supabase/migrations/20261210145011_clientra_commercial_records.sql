-- Proposal, contract, reusable template, approval and signing records.

CREATE OR REPLACE FUNCTION public.business_can_view_financials(_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_workspaces AS w
    WHERE w.id = _workspace_id AND w.owner_user_id = (SELECT auth.uid())
  ) OR EXISTS (
    SELECT 1 FROM public.business_workspace_members AS m
    WHERE m.workspace_id = _workspace_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND m.can_view_financials
  )
$$;

REVOKE ALL ON FUNCTION public.business_can_view_financials(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_can_view_financials(uuid) TO authenticated;

CREATE TABLE public.business_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('proposal', 'contract')),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  content jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, id)
);

CREATE UNIQUE INDEX business_templates_default_kind_uidx
  ON public.business_templates (workspace_id, kind) WHERE is_default;

CREATE TABLE public.business_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  project_id uuid,
  template_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 240),
  content jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'sent', 'approved', 'rejected', 'changes_requested', 'expired', 'archived')),
  currency text NOT NULL DEFAULT 'UGX' CHECK (currency IN ('UGX', 'USD')),
  valid_until date,
  sent_at timestamptz,
  responded_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE SET NULL (project_id),
  FOREIGN KEY (workspace_id, template_id)
    REFERENCES public.business_templates(workspace_id, id) ON DELETE SET NULL (template_id),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_proposal_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  proposal_id uuid NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 500),
  quantity numeric(14, 6) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(18, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  tax_rate numeric(7, 4) NOT NULL DEFAULT 0 CHECK (tax_rate BETWEEN 0 AND 100),
  currency text NOT NULL CHECK (currency IN ('UGX', 'USD')),
  line_subtotal numeric(24, 2) GENERATED ALWAYS AS
    (round(quantity * unit_price, CASE WHEN currency = 'UGX' THEN 0 ELSE 2 END)) STORED,
  tax_amount numeric(24, 2) GENERATED ALWAYS AS
    (round(quantity * unit_price * tax_rate / 100, CASE WHEN currency = 'UGX' THEN 0 ELSE 2 END)) STORED,
  line_total numeric(24, 2) GENERATED ALWAYS AS
    (round(quantity * unit_price * (1 + tax_rate / 100), CASE WHEN currency = 'UGX' THEN 0 ELSE 2 END)) STORED,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, proposal_id)
    REFERENCES public.business_proposals(workspace_id, id) ON DELETE CASCADE,
  CHECK (currency <> 'UGX' OR unit_price = trunc(unit_price)),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_proposal_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  proposal_id uuid NOT NULL,
  response_type text NOT NULL CHECK (response_type IN ('comment', 'change_request', 'approved', 'rejected')),
  author_name text NOT NULL CHECK (length(btrim(author_name)) BETWEEN 1 AND 200),
  author_email text,
  message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, proposal_id)
    REFERENCES public.business_proposals(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_proposal_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  proposal_id uuid NOT NULL,
  from_status text,
  to_status text NOT NULL,
  note text NOT NULL DEFAULT '',
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  changed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, proposal_id)
    REFERENCES public.business_proposals(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE public.business_proposal_portal_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  proposal_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  FOREIGN KEY (workspace_id, proposal_id)
    REFERENCES public.business_proposals(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  project_id uuid,
  proposal_id uuid,
  template_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 240),
  contract_type text NOT NULL DEFAULT 'fixed' CHECK (contract_type IN ('fixed', 'retainer', 'hourly', 'amc', 'other')),
  content jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'sent', 'signed', 'active', 'pending_renewal', 'ended', 'expired', 'cancelled')),
  currency text NOT NULL DEFAULT 'UGX' CHECK (currency IN ('UGX', 'USD')),
  start_date date,
  end_date date,
  renewal_frequency text CHECK (renewal_frequency IN ('monthly', 'quarterly', 'yearly')),
  sent_at timestamptz,
  signed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE SET NULL (project_id),
  FOREIGN KEY (workspace_id, proposal_id)
    REFERENCES public.business_proposals(workspace_id, id) ON DELETE SET NULL (proposal_id),
  FOREIGN KEY (workspace_id, template_id)
    REFERENCES public.business_templates(workspace_id, id) ON DELETE SET NULL (template_id),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_contract_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  signer_name text NOT NULL CHECK (length(btrim(signer_name)) BETWEEN 1 AND 200),
  signer_email text NOT NULL CHECK (length(btrim(signer_email)) BETWEEN 3 AND 320),
  signature_data text NOT NULL CHECK (length(signature_data) BETWEEN 1 AND 500000),
  signature_hash text NOT NULL CHECK (length(signature_hash) = 64),
  terms_acknowledged boolean NOT NULL DEFAULT false CHECK (terms_acknowledged),
  signer_ip inet,
  user_agent text,
  signed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, contract_id)
    REFERENCES public.business_contracts(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, contract_id)
);

CREATE TABLE public.business_contract_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  from_status text,
  to_status text NOT NULL,
  note text NOT NULL DEFAULT '',
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  changed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, contract_id)
    REFERENCES public.business_contracts(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE public.business_contract_portal_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  FOREIGN KEY (workspace_id, contract_id)
    REFERENCES public.business_contracts(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE OR REPLACE FUNCTION public.business_validate_client_project_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  _project_client_id uuid;
BEGIN
  IF NEW.project_id IS NULL THEN RETURN NEW; END IF;
  SELECT p.client_id INTO _project_client_id
  FROM public.business_projects AS p
  WHERE p.workspace_id = NEW.workspace_id AND p.id = NEW.project_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project is not available in this workspace' USING ERRCODE = '23503';
  END IF;
  IF _project_client_id IS NOT NULL AND _project_client_id <> NEW.client_id THEN
    RAISE EXCEPTION 'Client and project must match' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_validate_proposal_item_currency()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  _proposal_currency text;
BEGIN
  SELECT p.currency INTO _proposal_currency
  FROM public.business_proposals AS p
  WHERE p.workspace_id = NEW.workspace_id AND p.id = NEW.proposal_id;
  IF NOT FOUND OR _proposal_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Proposal items must use their proposal currency'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_log_proposal_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.business_proposal_status_history
      (workspace_id, proposal_id, from_status, to_status, changed_by)
    VALUES (NEW.workspace_id, NEW.id, NULL, NEW.status, auth.uid());
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.business_proposal_status_history
      (workspace_id, proposal_id, from_status, to_status, changed_by)
    VALUES (NEW.workspace_id, NEW.id, OLD.status, NEW.status, auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_log_contract_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.business_contract_status_history
      (workspace_id, contract_id, from_status, to_status, changed_by)
    VALUES (NEW.workspace_id, NEW.id, NULL, NEW.status, auth.uid());
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.business_contract_status_history
      (workspace_id, contract_id, from_status, to_status, changed_by)
    VALUES (NEW.workspace_id, NEW.id, OLD.status, NEW.status, auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER business_proposals_validate_project
  BEFORE INSERT OR UPDATE OF workspace_id, client_id, project_id ON public.business_proposals
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_client_project_link();
CREATE TRIGGER business_contracts_validate_project
  BEFORE INSERT OR UPDATE OF workspace_id, client_id, project_id ON public.business_contracts
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_client_project_link();
CREATE TRIGGER business_proposal_items_validate_currency
  BEFORE INSERT OR UPDATE OF workspace_id, proposal_id, currency ON public.business_proposal_items
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_proposal_item_currency();
CREATE TRIGGER business_proposals_log_status
  AFTER INSERT OR UPDATE OF status ON public.business_proposals
  FOR EACH ROW EXECUTE FUNCTION public.business_log_proposal_status();
CREATE TRIGGER business_contracts_log_status
  AFTER INSERT OR UPDATE OF status ON public.business_contracts
  FOR EACH ROW EXECUTE FUNCTION public.business_log_contract_status();

CREATE INDEX business_proposals_client_status_idx
  ON public.business_proposals (workspace_id, client_id, status, updated_at DESC);
CREATE INDEX business_proposals_project_idx
  ON public.business_proposals (workspace_id, project_id);
CREATE INDEX business_proposal_items_order_idx
  ON public.business_proposal_items (workspace_id, proposal_id, sort_order);
CREATE INDEX business_proposal_responses_timeline_idx
  ON public.business_proposal_responses (workspace_id, proposal_id, created_at DESC);
CREATE INDEX business_contracts_client_status_idx
  ON public.business_contracts (workspace_id, client_id, status, end_date);
CREATE INDEX business_contracts_renewal_idx
  ON public.business_contracts (workspace_id, end_date) WHERE status IN ('active', 'pending_renewal');

CREATE TRIGGER business_templates_updated_at BEFORE UPDATE ON public.business_templates
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_proposals_updated_at BEFORE UPDATE ON public.business_proposals
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_contracts_updated_at BEFORE UPDATE ON public.business_contracts
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();

ALTER TABLE public.business_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_proposal_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_proposal_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_proposal_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_proposal_portal_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_contract_signatures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_contract_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_contract_portal_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_templates_select ON public.business_templates
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'templates', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_templates_insert ON public.business_templates
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'templates', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_templates_update ON public.business_templates
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'templates', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'templates', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_templates_delete ON public.business_templates
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'templates', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_proposals_select ON public.business_proposals
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_proposals_insert ON public.business_proposals
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'proposals', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_proposals_update ON public.business_proposals
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'proposals', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_proposals_delete ON public.business_proposals
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_proposal_items_select ON public.business_proposal_items
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_proposal_items_insert ON public.business_proposal_items
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'proposals', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_proposal_items_update ON public.business_proposal_items
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'proposals', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_proposal_items_delete ON public.business_proposal_items
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_proposal_responses_select ON public.business_proposal_responses
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_proposal_responses_delete ON public.business_proposal_responses
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_proposal_history_select ON public.business_proposal_status_history
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_contracts_select ON public.business_contracts
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'contracts', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_contracts_insert ON public.business_contracts
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'contracts', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_contracts_update ON public.business_contracts
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'contracts', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'contracts', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_contracts_delete ON public.business_contracts
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'contracts', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_contract_signatures_select ON public.business_contract_signatures
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'contracts', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_contract_history_select ON public.business_contract_status_history
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'contracts', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.business_templates,
  public.business_proposals,
  public.business_proposal_items,
  public.business_contracts
TO authenticated;
GRANT SELECT, DELETE ON TABLE public.business_proposal_responses TO authenticated;
GRANT SELECT ON TABLE
  public.business_proposal_status_history,
  public.business_contract_status_history,
  public.business_contract_signatures
TO authenticated;
REVOKE ALL ON TABLE
  public.business_proposal_portal_tokens,
  public.business_contract_portal_tokens
FROM anon, authenticated;
GRANT ALL ON TABLE
  public.business_proposal_portal_tokens,
  public.business_contract_portal_tokens,
  public.business_proposal_responses,
  public.business_contract_signatures
TO service_role;

COMMENT ON TABLE public.business_proposals IS
  'Clientra proposals with rich-text content, currency, line items and client response history.';
COMMENT ON TABLE public.business_contract_signatures IS
  'Immutable client e-signature audit records; browser clients cannot create or alter signatures.';

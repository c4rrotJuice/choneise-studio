-- Workspace-scoped in-app notifications. Email delivery remains separate and
-- is intentionally not attempted until an email provider is configured.

CREATE TABLE public.business_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'task_assigned', 'proposal_response', 'contract_signed', 'invoice_payment'
  )),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 1000),
  href text NOT NULL CHECK (href LIKE '/console/%'),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX business_notifications_recipient_idx
  ON public.business_notifications (recipient_user_id, created_at DESC);
CREATE INDEX business_notifications_unread_idx
  ON public.business_notifications (recipient_user_id, created_at DESC)
  WHERE read_at IS NULL;

ALTER TABLE public.business_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY business_notifications_select_own ON public.business_notifications
  FOR SELECT TO authenticated USING (
    recipient_user_id = (SELECT auth.uid())
    AND workspace_id IN (SELECT public.business_workspace_ids())
  );
CREATE POLICY business_notifications_update_own ON public.business_notifications
  FOR UPDATE TO authenticated USING (
    recipient_user_id = (SELECT auth.uid())
    AND workspace_id IN (SELECT public.business_workspace_ids())
  ) WITH CHECK (
    recipient_user_id = (SELECT auth.uid())
    AND workspace_id IN (SELECT public.business_workspace_ids())
  );
REVOKE ALL ON TABLE public.business_notifications FROM authenticated;
GRANT SELECT ON TABLE public.business_notifications TO authenticated;
GRANT UPDATE (read_at) ON TABLE public.business_notifications TO authenticated;

CREATE OR REPLACE FUNCTION public.business_notify_workspace_owner(
  _workspace_id uuid,
  _event_type text,
  _title text,
  _body text,
  _href text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _owner_id uuid;
BEGIN
  SELECT owner_user_id INTO _owner_id
  FROM public.business_workspaces
  WHERE id = _workspace_id;
  IF _owner_id IS NULL OR _owner_id = auth.uid() THEN RETURN; END IF;
  INSERT INTO public.business_notifications (
    workspace_id, recipient_user_id, actor_user_id, event_type, title, body, href
  ) VALUES (
    _workspace_id, _owner_id, auth.uid(), _event_type, _title, _body, _href
  );
END;
$$;
REVOKE ALL ON FUNCTION public.business_notify_workspace_owner(uuid, text, text, text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.business_notify_task_assignee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _recipient_id uuid;
BEGIN
  IF NEW.assigned_member_id IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.assigned_member_id IS NOT DISTINCT FROM OLD.assigned_member_id) THEN
    RETURN NEW;
  END IF;
  SELECT member.user_id INTO _recipient_id
  FROM public.business_workspace_members AS member
  WHERE member.workspace_id = NEW.workspace_id
    AND member.id = NEW.assigned_member_id
    AND member.status = 'active';
  IF _recipient_id IS NULL OR _recipient_id = auth.uid() THEN RETURN NEW; END IF;
  INSERT INTO public.business_notifications (
    workspace_id, recipient_user_id, actor_user_id, event_type, title, body, href
  ) VALUES (
    NEW.workspace_id, _recipient_id, auth.uid(), 'task_assigned', 'Task assigned',
    'You were assigned: ' || NEW.title, '/console/tasks'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER business_tasks_notify_assignee
  AFTER INSERT OR UPDATE OF assigned_member_id ON public.business_tasks
  FOR EACH ROW EXECUTE FUNCTION public.business_notify_task_assignee();

CREATE OR REPLACE FUNCTION public.business_notify_proposal_response()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _title text;
BEGIN
  SELECT proposal.title INTO _title
  FROM public.business_proposals AS proposal
  WHERE proposal.workspace_id = NEW.workspace_id AND proposal.id = NEW.proposal_id;
  PERFORM public.business_notify_workspace_owner(
    NEW.workspace_id, 'proposal_response', 'Proposal response received',
    'A client responded to ' || COALESCE(_title, 'a proposal') || '.', '/console/proposals'
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER business_proposal_responses_notify_owner
  AFTER INSERT ON public.business_proposal_responses
  FOR EACH ROW EXECUTE FUNCTION public.business_notify_proposal_response();

CREATE OR REPLACE FUNCTION public.business_notify_contract_signature()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _title text;
BEGIN
  SELECT contract.title INTO _title
  FROM public.business_contracts AS contract
  WHERE contract.workspace_id = NEW.workspace_id AND contract.id = NEW.contract_id;
  PERFORM public.business_notify_workspace_owner(
    NEW.workspace_id, 'contract_signed', 'Contract signed',
    COALESCE(_title, 'A contract') || ' received a client signature.', '/console/contracts'
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER business_contract_signatures_notify_owner
  AFTER INSERT ON public.business_contract_signatures
  FOR EACH ROW EXECUTE FUNCTION public.business_notify_contract_signature();

CREATE OR REPLACE FUNCTION public.business_notify_invoice_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _invoice_number text;
BEGIN
  SELECT invoice.invoice_number INTO _invoice_number
  FROM public.business_invoices AS invoice
  WHERE invoice.workspace_id = NEW.workspace_id AND invoice.id = NEW.invoice_id;
  PERFORM public.business_notify_workspace_owner(
    NEW.workspace_id, 'invoice_payment', 'Invoice payment recorded',
    'A payment was recorded for ' || COALESCE(_invoice_number, 'an invoice') || '.', '/console/payments'
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER business_invoice_payments_notify_owner
  AFTER INSERT ON public.business_invoice_payments
  FOR EACH ROW EXECUTE FUNCTION public.business_notify_invoice_payment();

REVOKE ALL ON FUNCTION public.business_notify_task_assignee() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_notify_proposal_response() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_notify_contract_signature() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_notify_invoice_payment() FROM PUBLIC;

COMMENT ON TABLE public.business_notifications IS
  'Private in-app workspace notifications for the current user; no email delivery is implied.';

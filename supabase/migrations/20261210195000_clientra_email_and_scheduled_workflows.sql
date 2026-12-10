-- Email alerts and daily business workflows run inside the existing Supabase
-- project. Secrets live in Vault; pg_cron handles database-local automation.

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA vault;

GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres;

ALTER TABLE public.business_workspaces
  ADD COLUMN email_notifications_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.business_workspace_members
  ADD COLUMN email_notifications_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE public.business_notifications ADD COLUMN dedupe_key text;
CREATE UNIQUE INDEX business_notifications_dedupe_uidx
  ON public.business_notifications (workspace_id, recipient_user_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;
ALTER TABLE public.business_notifications
  DROP CONSTRAINT business_notifications_event_type_check;
ALTER TABLE public.business_notifications
  ADD CONSTRAINT business_notifications_event_type_check CHECK (event_type IN (
    'task_assigned', 'proposal_response', 'contract_signed', 'invoice_payment',
    'project_comment', 'invoice_due', 'proposal_expiring', 'contract_renewal',
    'task_due', 'recurring_schedule_error', 'public_lead'
  ));

CREATE TABLE public.business_email_send_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  event_key text NOT NULL UNIQUE CHECK (length(event_key) BETWEEN 1 AND 240),
  recipient_email text NOT NULL CHECK (length(recipient_email) BETWEEN 3 AND 320),
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 240),
  status text NOT NULL CHECK (status IN ('queued', 'failed')),
  provider_request_id bigint,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.business_email_send_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.business_email_send_events FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.business_escape_email_html(_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT replace(replace(replace(replace(replace(
    COALESCE(_value, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;')
$$;

CREATE OR REPLACE FUNCTION public.business_send_email(
  _workspace_id uuid,
  _event_key text,
  _recipient_email text,
  _subject text,
  _text_body text,
  _html_body text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _api_key text;
  _from text;
  _event_id uuid;
  _request_id bigint;
BEGIN
  IF _recipient_email IS NULL OR length(btrim(_recipient_email)) NOT BETWEEN 3 AND 320
     OR position('@' IN _recipient_email) < 2
     OR _event_key IS NULL OR length(_event_key) NOT BETWEEN 1 AND 240
     OR _subject IS NULL OR length(_subject) NOT BETWEEN 1 AND 240 THEN
    RETURN false;
  END IF;

  SELECT secret.decrypted_secret INTO _api_key
  FROM vault.decrypted_secrets secret
  WHERE secret.name = 'business_resend_api_key';
  SELECT secret.decrypted_secret INTO _from
  FROM vault.decrypted_secrets secret
  WHERE secret.name = 'business_email_from_address';
  IF COALESCE(_api_key, '') = '' OR COALESCE(_from, '') = '' THEN
    RETURN false;
  END IF;

  INSERT INTO public.business_email_send_events (
    workspace_id, event_key, recipient_email, subject, status
  ) VALUES (
    _workspace_id, _event_key, lower(btrim(_recipient_email)), _subject, 'queued'
  ) ON CONFLICT (event_key) DO NOTHING
  RETURNING id INTO _event_id;
  IF _event_id IS NULL THEN RETURN false; END IF;

  SELECT net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || _api_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      'from', _from,
      'to', jsonb_build_array(lower(btrim(_recipient_email))),
      'subject', _subject,
      'text', COALESCE(_text_body, ''),
      'html', COALESCE(_html_body, '')
    )
  ) INTO _request_id;
  UPDATE public.business_email_send_events
  SET provider_request_id = _request_id
  WHERE id = _event_id;
  RETURN true;
EXCEPTION WHEN OTHERS THEN
  IF _event_id IS NOT NULL THEN
    UPDATE public.business_email_send_events
    SET status = 'failed', error_code = SQLSTATE
    WHERE id = _event_id;
  END IF;
  RAISE WARNING 'Business email could not be queued (SQLSTATE %)', SQLSTATE;
  RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION public.business_send_email(uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.business_email_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _owner_id uuid;
  _email text;
  _workspace_name text;
  _email_enabled boolean;
  _app_url text;
  _text text;
  _html text;
BEGIN
  SELECT workspace.owner_user_id, workspace.name
  INTO _owner_id, _workspace_name
  FROM public.business_workspaces workspace
  WHERE workspace.id = NEW.workspace_id;
  IF _owner_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.recipient_user_id = _owner_id THEN
    SELECT workspace.email_notifications_enabled INTO _email_enabled
    FROM public.business_workspaces workspace WHERE workspace.id = NEW.workspace_id;
  ELSE
    SELECT member.email_notifications_enabled INTO _email_enabled
    FROM public.business_workspace_members member
    WHERE member.workspace_id = NEW.workspace_id
      AND member.user_id = NEW.recipient_user_id
      AND member.status = 'active';
  END IF;
  IF NOT COALESCE(_email_enabled, false) THEN RETURN NEW; END IF;

  SELECT account.email INTO _email
  FROM auth.users account WHERE account.id = NEW.recipient_user_id;
  SELECT secret.decrypted_secret INTO _app_url
  FROM vault.decrypted_secrets secret WHERE secret.name = 'business_app_url';
  IF COALESCE(_email, '') = '' OR COALESCE(_app_url, '') = '' THEN RETURN NEW; END IF;

  _text := NEW.title || E'\n\n' || NEW.body || E'\n\nOpen ' || _workspace_name || ': '
    || regexp_replace(_app_url, '/+$', '') || NEW.href;
  _html := '<main style="font-family:Arial,sans-serif;line-height:1.5">'
    || '<h1>' || public.business_escape_email_html(NEW.title) || '</h1>'
    || '<p>' || replace(public.business_escape_email_html(NEW.body), E'\n', '<br>') || '</p>'
    || '<p><a href="' || public.business_escape_email_html(regexp_replace(_app_url, '/+$', '') || NEW.href)
    || '">Open ' || public.business_escape_email_html(_workspace_name) || '</a></p></main>';
  PERFORM public.business_send_email(
    NEW.workspace_id, 'notification:' || NEW.id::text, _email, NEW.title, _text, _html
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.business_email_notification() FROM PUBLIC;
CREATE TRIGGER business_notifications_email
  AFTER INSERT ON public.business_notifications
  FOR EACH ROW EXECUTE FUNCTION public.business_email_notification();

CREATE OR REPLACE FUNCTION public.business_get_email_notifications(_workspace_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _enabled boolean;
BEGIN
  SELECT workspace.email_notifications_enabled INTO _enabled
  FROM public.business_workspaces workspace
  WHERE workspace.id = _workspace_id AND workspace.owner_user_id = (SELECT auth.uid());
  IF FOUND THEN RETURN _enabled; END IF;
  SELECT member.email_notifications_enabled INTO _enabled
  FROM public.business_workspace_members member
  WHERE member.workspace_id = _workspace_id
    AND member.user_id = (SELECT auth.uid())
    AND member.status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  RETURN _enabled;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_set_email_notifications(
  _workspace_id uuid,
  _enabled boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.business_workspaces
  SET email_notifications_enabled = _enabled
  WHERE id = _workspace_id AND owner_user_id = (SELECT auth.uid());
  IF FOUND THEN RETURN _enabled; END IF;
  UPDATE public.business_workspace_members
  SET email_notifications_enabled = _enabled
  WHERE workspace_id = _workspace_id
    AND user_id = (SELECT auth.uid())
    AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  RETURN _enabled;
END;
$$;
REVOKE ALL ON FUNCTION public.business_get_email_notifications(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_set_email_notifications(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_get_email_notifications(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.business_set_email_notifications(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.business_process_scheduled_workflows()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _schedule record;
  _owner_id uuid;
  _invoice record;
  _proposal record;
  _contract record;
  _task record;
  _client_email text;
  _balance text;
  _invoice_count integer := 0;
  _expense_count integer := 0;
  _reminder_count integer := 0;
  _today date := current_date;
BEGIN
  -- Generate due recurring invoices under the workspace owner's identity.
  FOR _schedule IN
    SELECT schedule.id, schedule.workspace_id
    FROM public.business_recurring_invoices schedule
    WHERE schedule.is_active AND schedule.next_run_date <= _today
    ORDER BY schedule.next_run_date, schedule.id
    LIMIT 500
  LOOP
    SELECT workspace.owner_user_id INTO _owner_id
    FROM public.business_workspaces workspace WHERE workspace.id = _schedule.workspace_id;
    IF _owner_id IS NULL THEN CONTINUE; END IF;
    PERFORM set_config('request.jwt.claim.sub', _owner_id::text, true);
    BEGIN
      PERFORM public.business_generate_recurring_invoice(_schedule.id);
      _invoice_count := _invoice_count + 1;
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.business_notifications (
        workspace_id, recipient_user_id, event_type, title, body, href, dedupe_key
      ) VALUES (
        _schedule.workspace_id, _owner_id, 'recurring_schedule_error',
        'Recurring invoice needs attention',
        'A due recurring invoice could not be generated. Check its client, line items and schedule.',
        '/console/invoices', 'recurring-invoice-error:' || _schedule.id::text || ':' || _today::text
      ) ON CONFLICT (workspace_id, recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    END;
  END LOOP;

  FOR _schedule IN
    SELECT schedule.id, schedule.workspace_id
    FROM public.business_recurring_expenses schedule
    WHERE schedule.is_active AND schedule.next_run_date <= _today
    ORDER BY schedule.next_run_date, schedule.id
    LIMIT 500
  LOOP
    SELECT workspace.owner_user_id INTO _owner_id
    FROM public.business_workspaces workspace WHERE workspace.id = _schedule.workspace_id;
    IF _owner_id IS NULL THEN CONTINUE; END IF;
    PERFORM set_config('request.jwt.claim.sub', _owner_id::text, true);
    BEGIN
      PERFORM public.business_generate_recurring_expense(_schedule.id);
      _expense_count := _expense_count + 1;
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.business_notifications (
        workspace_id, recipient_user_id, event_type, title, body, href, dedupe_key
      ) VALUES (
        _schedule.workspace_id, _owner_id, 'recurring_schedule_error',
        'Recurring expense needs attention',
        'A due recurring expense could not be generated. Check its schedule and workspace permissions.',
        '/console/expenses', 'recurring-expense-error:' || _schedule.id::text || ':' || _today::text
      ) ON CONFLICT (workspace_id, recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    END;
  END LOOP;

  -- In-app and email reminders: invoices are reminded on the due date and
  -- weekly thereafter; proposals and contracts have one reminder per term.
  FOR _invoice IN
    SELECT invoice.id, invoice.workspace_id, invoice.client_id,
      invoice.invoice_number, invoice.currency, invoice.due_date,
      workspace.owner_user_id, client.client_name,
      totals.balance::text AS balance
    FROM public.business_invoices invoice
    JOIN public.business_workspaces workspace ON workspace.id = invoice.workspace_id
    JOIN public.business_clients client
      ON client.workspace_id = invoice.workspace_id AND client.id = invoice.client_id
    JOIN public.business_invoice_totals totals
      ON totals.workspace_id = invoice.workspace_id AND totals.invoice_id = invoice.id
    WHERE invoice.status IN ('sent', 'partial')
      AND invoice.due_date <= _today
      AND (invoice.due_reminder_sent_for IS DISTINCT FROM _today)
      AND (invoice.due_date = _today OR mod((_today - invoice.due_date), 7) = 0)
    ORDER BY invoice.due_date, invoice.id
    LIMIT 1000
  LOOP
    PERFORM set_config('request.jwt.claim.sub', _invoice.owner_user_id::text, true);
    INSERT INTO public.business_notifications (
      workspace_id, recipient_user_id, event_type, title, body, href, dedupe_key
    ) VALUES (
      _invoice.workspace_id, _invoice.owner_user_id, 'invoice_due',
      'Invoice payment reminder',
      'Invoice ' || _invoice.invoice_number || ' for ' || _invoice.client_name || ' is due or overdue.',
      '/console/invoices', 'invoice-due:' || _invoice.id::text || ':' || _today::text
    ) ON CONFLICT (workspace_id, recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;

    UPDATE public.business_invoices SET due_reminder_sent_for = _today
    WHERE id = _invoice.id AND workspace_id = _invoice.workspace_id;

    SELECT client.email INTO _client_email
    FROM public.business_clients client
    WHERE client.workspace_id = _invoice.workspace_id AND client.id = _invoice.client_id;
    IF COALESCE(_client_email, '') <> '' THEN
      PERFORM public.business_send_email(
        _invoice.workspace_id,
        'invoice-client-due:' || _invoice.id::text || ':' || _today::text,
        _client_email,
        'Payment reminder: invoice ' || _invoice.invoice_number,
        'Invoice ' || _invoice.invoice_number || ' from ' || _invoice.client_name
          || ' is due. Balance: ' || _invoice.currency || ' ' || _invoice.balance
          || '. Please use your invoice link or contact the studio if you have questions.',
        '<main style="font-family:Arial,sans-serif;line-height:1.5"><h1>Invoice payment reminder</h1><p>Invoice '
          || public.business_escape_email_html(_invoice.invoice_number) || ' from '
          || public.business_escape_email_html(_invoice.client_name) || ' is due.</p><p>Balance: '
          || public.business_escape_email_html(_invoice.currency || ' ' || _invoice.balance)
          || '.</p><p>Please use your invoice link or contact the studio if you have questions.</p></main>'
      );
    END IF;
    _reminder_count := _reminder_count + 1;
  END LOOP;

  FOR _proposal IN
    SELECT proposal.id, proposal.workspace_id, proposal.title, proposal.valid_until,
      workspace.owner_user_id
    FROM public.business_proposals proposal
    JOIN public.business_workspaces workspace ON workspace.id = proposal.workspace_id
    WHERE proposal.status = 'sent'
      AND proposal.valid_until = _today + 3
    LIMIT 1000
  LOOP
    PERFORM set_config('request.jwt.claim.sub', _proposal.owner_user_id::text, true);
    INSERT INTO public.business_notifications (
      workspace_id, recipient_user_id, event_type, title, body, href, dedupe_key
    ) VALUES (
      _proposal.workspace_id, _proposal.owner_user_id, 'proposal_expiring',
      'Proposal expires soon', _proposal.title || ' expires in three days.',
      '/console/proposals', 'proposal-expiring:' || _proposal.id::text || ':' || _proposal.valid_until::text
    ) ON CONFLICT (workspace_id, recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    _reminder_count := _reminder_count + 1;
  END LOOP;

  FOR _contract IN
    SELECT contract.id, contract.workspace_id, contract.title, contract.end_date,
      workspace.owner_user_id
    FROM public.business_contracts contract
    JOIN public.business_workspaces workspace ON workspace.id = contract.workspace_id
    WHERE contract.status IN ('signed', 'active', 'pending_renewal')
      AND contract.end_date = _today + 30
    LIMIT 1000
  LOOP
    PERFORM set_config('request.jwt.claim.sub', _contract.owner_user_id::text, true);
    INSERT INTO public.business_notifications (
      workspace_id, recipient_user_id, event_type, title, body, href, dedupe_key
    ) VALUES (
      _contract.workspace_id, _contract.owner_user_id, 'contract_renewal',
      'Contract renewal coming up', _contract.title || ' ends in 30 days.',
      '/console/contracts', 'contract-renewal:' || _contract.id::text || ':' || _contract.end_date::text
    ) ON CONFLICT (workspace_id, recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    _reminder_count := _reminder_count + 1;
  END LOOP;

  FOR _task IN
    SELECT task.id, task.workspace_id, task.title, task.due_date,
      workspace.owner_user_id
    FROM public.business_tasks task
    JOIN public.business_workspaces workspace ON workspace.id = task.workspace_id
    WHERE task.status NOT IN ('done', 'cancelled')
      AND task.due_date = _today
    LIMIT 1000
  LOOP
    PERFORM set_config('request.jwt.claim.sub', _task.owner_user_id::text, true);
    INSERT INTO public.business_notifications (
      workspace_id, recipient_user_id, event_type, title, body, href, dedupe_key
    ) VALUES (
      _task.workspace_id, _task.owner_user_id, 'task_due',
      'Task due today', _task.title || ' is due today.',
      '/console/tasks', 'task-due:' || _task.id::text || ':' || _task.due_date::text
    ) ON CONFLICT (workspace_id, recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    _reminder_count := _reminder_count + 1;
  END LOOP;

  PERFORM set_config('request.jwt.claim.sub', '', true);
  RETURN jsonb_build_object(
    'recurring_invoices_generated', _invoice_count,
    'recurring_expenses_generated', _expense_count,
    'reminders_created', _reminder_count,
    'processed_date', _today
  );
END;
$$;
REVOKE ALL ON FUNCTION public.business_process_scheduled_workflows() FROM PUBLIC, anon, authenticated, service_role;

SELECT cron.schedule(
  'clientra-business-daily-workflows',
  '0 5 * * *',
  'SELECT public.business_process_scheduled_workflows();'
);

COMMENT ON FUNCTION public.business_process_scheduled_workflows() IS
  'Daily owner-authorized recurring generation and idempotent due-date reminders, scheduled with Supabase Cron at 05:00 UTC.';
COMMENT ON TABLE public.business_email_send_events IS
  'Idempotent audit of outbound Resend API requests. Email bodies and provider secrets are not stored.';

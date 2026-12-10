-- Remind the workspace owner about open tasks due seven days ago and each
-- week thereafter. The existing daily workflow already reminds on the due
-- date; this keeps overdue follow-up predictable and idempotent.
CREATE OR REPLACE FUNCTION public.business_process_overdue_task_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _task record;
  _today date := current_date;
  _inserted integer;
  _reminder_count integer := 0;
BEGIN
  FOR _task IN
    SELECT task.id, task.workspace_id, task.title, task.due_date,
      workspace.owner_user_id
    FROM public.business_tasks task
    JOIN public.business_workspaces workspace ON workspace.id = task.workspace_id
    WHERE task.status NOT IN ('done', 'cancelled')
      AND task.due_date < _today
      AND mod((_today - task.due_date), 7) = 0
    ORDER BY task.due_date, task.id
    LIMIT 1000
  LOOP
    PERFORM set_config('request.jwt.claim.sub', _task.owner_user_id::text, true);
    INSERT INTO public.business_notifications (
      workspace_id, recipient_user_id, event_type, title, body, href, dedupe_key
    ) VALUES (
      _task.workspace_id, _task.owner_user_id, 'task_due',
      'Task overdue',
      _task.title || ' has been overdue since ' || _task.due_date::text || '.',
      '/console/tasks',
      'task-overdue:' || _task.id::text || ':' || _today::text
    ) ON CONFLICT (workspace_id, recipient_user_id, dedupe_key)
      WHERE dedupe_key IS NOT NULL DO NOTHING;
    GET DIAGNOSTICS _inserted = ROW_COUNT;
    _reminder_count := _reminder_count + _inserted;
  END LOOP;

  PERFORM set_config('request.jwt.claim.sub', '', true);
  RETURN _reminder_count;
END;
$$;

REVOKE ALL ON FUNCTION public.business_process_overdue_task_reminders()
  FROM PUBLIC, anon, authenticated, service_role;

SELECT cron.schedule(
  'clientra-business-overdue-task-reminders',
  '5 5 * * *',
  'SELECT public.business_process_overdue_task_reminders();'
);

COMMENT ON FUNCTION public.business_process_overdue_task_reminders() IS
  'Creates an idempotent in-app and configured email reminder on the due date and every seventh overdue day for open tasks.';

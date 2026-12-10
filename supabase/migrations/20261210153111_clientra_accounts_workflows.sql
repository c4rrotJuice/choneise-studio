-- Transactional invoice creation and manual execution of due recurring records.

CREATE OR REPLACE FUNCTION public.business_create_invoice(
  _workspace_id uuid,
  _client_id uuid,
  _currency text,
  _items jsonb,
  _project_id uuid DEFAULT NULL,
  _contract_id uuid DEFAULT NULL,
  _issued_date date DEFAULT CURRENT_DATE,
  _due_date date DEFAULT NULL,
  _payment_terms text DEFAULT '30 days',
  _notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _invoice_id uuid;
  _invoice_number text;
BEGIN
  IF NOT public.business_has_permission(_workspace_id, 'invoices', 'create')
     OR NOT public.business_can_view_financials(_workspace_id) THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;
  IF _currency NOT IN ('UGX', 'USD')
     OR _items IS NULL
     OR jsonb_typeof(_items) <> 'array'
     OR jsonb_array_length(_items) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invoice details are invalid' USING ERRCODE = '22023';
  END IF;
  _invoice_number := public.business_generate_invoice_number(_workspace_id);
  INSERT INTO public.business_invoices (
    workspace_id, client_id, project_id, contract_id, invoice_number,
    currency, issued_date, due_date, payment_terms, notes
  ) VALUES (
    _workspace_id, _client_id, _project_id, _contract_id, _invoice_number,
    _currency, COALESCE(_issued_date, CURRENT_DATE), _due_date,
    COALESCE(NULLIF(btrim(_payment_terms), ''), '30 days'), COALESCE(_notes, '')
  ) RETURNING id INTO _invoice_id;

  INSERT INTO public.business_invoice_items (
    workspace_id, invoice_id, description, quantity, unit_price, tax_rate, currency, sort_order
  )
  SELECT
    _workspace_id, _invoice_id, btrim(item.description), item.quantity,
    item.unit_price, COALESCE(item.tax_rate, 0), _currency,
    COALESCE(item.sort_order, item.ordinality::integer - 1)
  FROM jsonb_to_recordset(_items) WITH ORDINALITY AS item(
    description text,
    quantity numeric,
    unit_price numeric,
    tax_rate numeric,
    sort_order integer,
    ordinality bigint
  );
  RETURN _invoice_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_advance_recurring_date(
  _current_date date,
  _frequency text,
  _day_of_month integer
)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  _base date;
  _month_start date;
  _month_end date;
  _day integer;
BEGIN
  _base := CASE _frequency
    WHEN 'weekly' THEN _current_date + 7
    WHEN 'monthly' THEN (_current_date + interval '1 month')::date
    WHEN 'quarterly' THEN (_current_date + interval '3 months')::date
    WHEN 'yearly' THEN (_current_date + interval '1 year')::date
    ELSE NULL
  END;
  IF _base IS NULL THEN RAISE EXCEPTION 'Unsupported recurring frequency'; END IF;
  IF _frequency = 'weekly' THEN RETURN _base; END IF;
  _month_start := date_trunc('month', _base::timestamp)::date;
  _month_end := (date_trunc('month', _base::timestamp) + interval '1 month - 1 day')::date;
  _day := LEAST(COALESCE(_day_of_month, EXTRACT(day FROM _current_date)::integer), EXTRACT(day FROM _month_end)::integer);
  RETURN _month_start + (_day - 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.business_generate_recurring_invoice(_schedule_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _schedule public.business_recurring_invoices%ROWTYPE;
  _invoice_id uuid;
  _invoice_number text;
  _next_run date;
BEGIN
  SELECT * INTO _schedule
  FROM public.business_recurring_invoices
  WHERE id = _schedule_id
  FOR UPDATE;
  IF NOT FOUND OR NOT _schedule.is_active THEN
    RAISE EXCEPTION 'Recurring invoice schedule is not active' USING ERRCODE = '22023';
  END IF;
  IF NOT public.business_has_permission(_schedule.workspace_id, 'invoices', 'create')
     OR NOT public.business_can_view_financials(_schedule.workspace_id) THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;
  IF _schedule.next_run_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Recurring invoice is not due yet' USING ERRCODE = '22023';
  END IF;
  IF _schedule.end_date IS NOT NULL AND _schedule.next_run_date > _schedule.end_date THEN
    UPDATE public.business_recurring_invoices SET is_active = false WHERE id = _schedule_id;
    RAISE EXCEPTION 'Recurring invoice schedule has ended' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_recurring_invoice_items AS item
    WHERE item.workspace_id = _schedule.workspace_id AND item.recurring_invoice_id = _schedule.id
  ) THEN
    RAISE EXCEPTION 'Add at least one line item before generating an invoice' USING ERRCODE = '22023';
  END IF;
  _invoice_number := public.business_generate_invoice_number(_schedule.workspace_id);
  INSERT INTO public.business_invoices (
    workspace_id, client_id, project_id, recurring_invoice_id,
    invoice_number, currency, issued_date, due_date, payment_terms, notes
  ) VALUES (
    _schedule.workspace_id, _schedule.client_id, _schedule.project_id, _schedule.id,
    _invoice_number, _schedule.currency, CURRENT_DATE, NULL,
    _schedule.payment_terms, _schedule.notes
  ) RETURNING id INTO _invoice_id;
  INSERT INTO public.business_invoice_items (
    workspace_id, invoice_id, description, quantity, unit_price, tax_rate, currency, sort_order
  )
  SELECT item.workspace_id, _invoice_id, item.description, item.quantity,
         item.unit_price, item.tax_rate, item.currency, item.sort_order
  FROM public.business_recurring_invoice_items AS item
  WHERE item.workspace_id = _schedule.workspace_id
    AND item.recurring_invoice_id = _schedule.id;
  _next_run := public.business_advance_recurring_date(
    _schedule.next_run_date, _schedule.frequency, _schedule.day_of_month
  );
  UPDATE public.business_recurring_invoices
  SET next_run_date = _next_run,
      last_generated_invoice_id = _invoice_id,
      is_active = (_schedule.end_date IS NULL OR _next_run <= _schedule.end_date)
  WHERE id = _schedule.id;
  RETURN _invoice_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_generate_recurring_expense(_schedule_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _schedule public.business_recurring_expenses%ROWTYPE;
  _expense_id uuid;
  _next_run date;
BEGIN
  SELECT * INTO _schedule
  FROM public.business_recurring_expenses
  WHERE id = _schedule_id
  FOR UPDATE;
  IF NOT FOUND OR NOT _schedule.is_active THEN
    RAISE EXCEPTION 'Recurring expense schedule is not active' USING ERRCODE = '22023';
  END IF;
  IF NOT public.business_has_permission(_schedule.workspace_id, 'expenses', 'create')
     OR NOT public.business_can_view_financials(_schedule.workspace_id) THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;
  IF _schedule.next_run_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Recurring expense is not due yet' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.business_expenses (
    workspace_id, project_id, client_id, recurring_expense_id, expense_date,
    category, vendor, description, currency, amount
  ) VALUES (
    _schedule.workspace_id, _schedule.project_id, _schedule.client_id, _schedule.id,
    CURRENT_DATE, _schedule.category, _schedule.vendor, _schedule.description,
    _schedule.currency, _schedule.amount
  ) RETURNING id INTO _expense_id;
  _next_run := public.business_advance_recurring_date(
    _schedule.next_run_date, _schedule.frequency, NULL
  );
  UPDATE public.business_recurring_expenses
  SET next_run_date = _next_run,
      last_generated_expense_id = _expense_id,
      is_active = (_schedule.end_date IS NULL OR _next_run <= _schedule.end_date)
  WHERE id = _schedule.id;
  RETURN _expense_id;
END;
$$;

REVOKE ALL ON FUNCTION public.business_create_invoice(uuid, uuid, text, jsonb, uuid, uuid, date, date, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_generate_recurring_invoice(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_generate_recurring_expense(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_advance_recurring_date(date, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_create_invoice(uuid, uuid, text, jsonb, uuid, uuid, date, date, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.business_generate_recurring_invoice(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.business_generate_recurring_expense(uuid) TO authenticated;

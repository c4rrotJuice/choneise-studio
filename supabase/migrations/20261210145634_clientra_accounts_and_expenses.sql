-- Invoicing, payments, expense records and recurring schedules. Financial
-- totals are kept in a separate RLS-protected relation so ordinary invoice
-- access never reveals balances to team members without financial access.

CREATE TABLE public.business_invoice_settings (
  workspace_id uuid PRIMARY KEY REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  invoice_prefix text NOT NULL DEFAULT 'INV-' CHECK (length(invoice_prefix) BETWEEN 1 AND 24),
  next_invoice_number bigint NOT NULL DEFAULT 1 CHECK (next_invoice_number > 0),
  number_padding smallint NOT NULL DEFAULT 4 CHECK (number_padding BETWEEN 1 AND 12),
  default_payment_terms text NOT NULL DEFAULT '30 days',
  payment_instructions text NOT NULL DEFAULT '',
  terms_and_conditions text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.business_recurring_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  project_id uuid,
  frequency text NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'yearly')),
  day_of_month smallint NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  start_date date NOT NULL,
  next_run_date date NOT NULL,
  end_date date,
  currency text NOT NULL DEFAULT 'UGX' CHECK (currency IN ('UGX', 'USD')),
  payment_terms text NOT NULL DEFAULT '30 days',
  notes text NOT NULL DEFAULT '',
  auto_send boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  last_generated_invoice_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE SET NULL (project_id),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  project_id uuid,
  contract_id uuid,
  recurring_invoice_id uuid,
  invoice_number text NOT NULL CHECK (length(btrim(invoice_number)) BETWEEN 1 AND 64),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'partial', 'paid', 'void')),
  currency text NOT NULL DEFAULT 'UGX' CHECK (currency IN ('UGX', 'USD')),
  issued_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  payment_terms text NOT NULL DEFAULT '30 days',
  notes text NOT NULL DEFAULT '',
  sent_at timestamptz,
  paid_at timestamptz,
  due_reminder_sent_for date,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE SET NULL (project_id),
  FOREIGN KEY (workspace_id, contract_id)
    REFERENCES public.business_contracts(workspace_id, id) ON DELETE SET NULL (contract_id),
  FOREIGN KEY (workspace_id, recurring_invoice_id)
    REFERENCES public.business_recurring_invoices(workspace_id, id) ON DELETE SET NULL (recurring_invoice_id),
  UNIQUE (workspace_id, id),
  UNIQUE (workspace_id, invoice_number)
);

ALTER TABLE public.business_recurring_invoices
  ADD CONSTRAINT business_recurring_invoices_last_generated_fkey
  FOREIGN KEY (workspace_id, last_generated_invoice_id)
  REFERENCES public.business_invoices(workspace_id, id) ON DELETE SET NULL (last_generated_invoice_id);

CREATE TABLE public.business_invoice_totals (
  workspace_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  currency text NOT NULL CHECK (currency IN ('UGX', 'USD')),
  subtotal numeric(24, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  tax_total numeric(24, 2) NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
  total_amount numeric(24, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  amount_paid numeric(24, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0 AND amount_paid <= total_amount),
  balance numeric(24, 2) GENERATED ALWAYS AS (total_amount - amount_paid) STORED,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, invoice_id)
    REFERENCES public.business_invoices(workspace_id, id) ON DELETE CASCADE,
  CHECK (currency <> 'UGX' OR (
    subtotal = trunc(subtotal) AND tax_total = trunc(tax_total)
    AND total_amount = trunc(total_amount) AND amount_paid = trunc(amount_paid)
  )),
  PRIMARY KEY (workspace_id, invoice_id)
);

CREATE TABLE public.business_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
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
  FOREIGN KEY (workspace_id, invoice_id)
    REFERENCES public.business_invoices(workspace_id, id) ON DELETE CASCADE,
  CHECK (currency <> 'UGX' OR unit_price = trunc(unit_price)),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  currency text NOT NULL CHECK (currency IN ('UGX', 'USD')),
  amount numeric(24, 2) NOT NULL CHECK (amount > 0),
  tax_deducted_amount numeric(24, 2) NOT NULL DEFAULT 0 CHECK (tax_deducted_amount >= 0),
  bank_charges numeric(24, 2) NOT NULL DEFAULT 0 CHECK (bank_charges >= 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'other'
    CHECK (payment_method IN ('cash', 'bank_transfer', 'mobile_money', 'card', 'cheque', 'other')),
  reference_number text,
  notes text NOT NULL DEFAULT '',
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, invoice_id)
    REFERENCES public.business_invoices(workspace_id, id) ON DELETE RESTRICT,
  CHECK (currency <> 'UGX' OR (
    amount = trunc(amount) AND tax_deducted_amount = trunc(tax_deducted_amount)
    AND bank_charges = trunc(bank_charges)
  )),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_invoice_portal_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  FOREIGN KEY (workspace_id, invoice_id)
    REFERENCES public.business_invoices(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_recurring_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  recurring_invoice_id uuid NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 500),
  quantity numeric(14, 6) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(18, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  tax_rate numeric(7, 4) NOT NULL DEFAULT 0 CHECK (tax_rate BETWEEN 0 AND 100),
  currency text NOT NULL CHECK (currency IN ('UGX', 'USD')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, recurring_invoice_id)
    REFERENCES public.business_recurring_invoices(workspace_id, id) ON DELETE CASCADE,
  CHECK (currency <> 'UGX' OR unit_price = trunc(unit_price)),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  project_id uuid,
  client_id uuid,
  recurring_expense_id uuid,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  category text NOT NULL DEFAULT 'other'
    CHECK (category IN ('software', 'equipment', 'travel', 'contractor', 'marketing', 'office', 'tax', 'other')),
  vendor text,
  description text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'UGX' CHECK (currency IN ('UGX', 'USD')),
  amount numeric(24, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  receipt_path text,
  receipt_name text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE SET NULL (project_id),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE SET NULL (client_id),
  CHECK (currency <> 'UGX' OR amount = trunc(amount)),
  UNIQUE (workspace_id, id)
);

CREATE TABLE public.business_recurring_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.business_workspaces(id) ON DELETE CASCADE,
  project_id uuid,
  client_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  category text NOT NULL DEFAULT 'other'
    CHECK (category IN ('software', 'equipment', 'travel', 'contractor', 'marketing', 'office', 'tax', 'other')),
  vendor text,
  description text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'UGX' CHECK (currency IN ('UGX', 'USD')),
  amount numeric(24, 2) NOT NULL CHECK (amount >= 0),
  frequency text NOT NULL CHECK (frequency IN ('weekly', 'monthly', 'quarterly', 'yearly')),
  start_date date NOT NULL,
  next_run_date date NOT NULL,
  end_date date,
  is_active boolean NOT NULL DEFAULT true,
  last_generated_expense_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, project_id)
    REFERENCES public.business_projects(workspace_id, id) ON DELETE SET NULL (project_id),
  FOREIGN KEY (workspace_id, client_id)
    REFERENCES public.business_clients(workspace_id, id) ON DELETE SET NULL (client_id),
  CHECK (end_date IS NULL OR end_date >= start_date),
  CHECK (currency <> 'UGX' OR amount = trunc(amount)),
  UNIQUE (workspace_id, id)
);

ALTER TABLE public.business_expenses
  ADD CONSTRAINT business_expenses_recurring_fkey
  FOREIGN KEY (workspace_id, recurring_expense_id)
  REFERENCES public.business_recurring_expenses(workspace_id, id) ON DELETE SET NULL (recurring_expense_id);
ALTER TABLE public.business_recurring_expenses
  ADD CONSTRAINT business_recurring_expenses_last_generated_fkey
  FOREIGN KEY (workspace_id, last_generated_expense_id)
  REFERENCES public.business_expenses(workspace_id, id) ON DELETE SET NULL (last_generated_expense_id);

CREATE TABLE public.business_expense_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  expense_id uuid NOT NULL,
  storage_path text NOT NULL UNIQUE,
  file_name text NOT NULL CHECK (length(btrim(file_name)) BETWEEN 1 AND 255),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 10485760),
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, expense_id)
    REFERENCES public.business_expenses(workspace_id, id) ON DELETE CASCADE,
  UNIQUE (workspace_id, expense_id)
);

CREATE OR REPLACE FUNCTION public.business_generate_invoice_number(_workspace_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _prefix text;
  _number bigint;
  _padding smallint;
BEGIN
  IF NOT public.business_has_permission(_workspace_id, 'invoices', 'create')
     OR NOT public.business_can_view_financials(_workspace_id) THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.business_invoice_settings (workspace_id)
  VALUES (_workspace_id) ON CONFLICT (workspace_id) DO NOTHING;
  UPDATE public.business_invoice_settings
  SET next_invoice_number = next_invoice_number + 1
  WHERE workspace_id = _workspace_id
  RETURNING invoice_prefix, next_invoice_number - 1, number_padding
  INTO _prefix, _number, _padding;
  RETURN _prefix || lpad(_number::text, _padding, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.business_refresh_invoice_totals()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _workspace_id uuid;
  _invoice_id uuid;
  _currency text;
  _subtotal numeric(24, 2);
  _tax_total numeric(24, 2);
  _total numeric(24, 2);
  _paid numeric(24, 2);
BEGIN
  IF TG_TABLE_NAME = 'business_invoices' THEN
    _workspace_id := NEW.workspace_id;
    _invoice_id := NEW.id;
    _currency := NEW.currency;
  ELSIF TG_OP = 'DELETE' THEN
    _workspace_id := OLD.workspace_id;
    _invoice_id := OLD.invoice_id;
  ELSE
    _workspace_id := NEW.workspace_id;
    _invoice_id := NEW.invoice_id;
  END IF;

  IF _currency IS NULL THEN
    SELECT i.currency INTO _currency FROM public.business_invoices AS i
    WHERE i.workspace_id = _workspace_id AND i.id = _invoice_id;
    IF NOT FOUND THEN
      IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;
  END IF;

  SELECT COALESCE(sum(item.line_subtotal), 0),
         COALESCE(sum(item.tax_amount), 0),
         COALESCE(sum(item.line_total), 0)
  INTO _subtotal, _tax_total, _total
  FROM public.business_invoice_items AS item
  WHERE item.workspace_id = _workspace_id AND item.invoice_id = _invoice_id;
  SELECT COALESCE(sum(payment.amount), 0) INTO _paid
  FROM public.business_invoice_payments AS payment
  WHERE payment.workspace_id = _workspace_id AND payment.invoice_id = _invoice_id;

  INSERT INTO public.business_invoice_totals
    (workspace_id, invoice_id, currency, subtotal, tax_total, total_amount, amount_paid)
  VALUES (_workspace_id, _invoice_id, _currency, _subtotal, _tax_total, _total, _paid)
  ON CONFLICT (workspace_id, invoice_id) DO UPDATE
    SET currency = EXCLUDED.currency,
        subtotal = EXCLUDED.subtotal,
        tax_total = EXCLUDED.tax_total,
        total_amount = EXCLUDED.total_amount,
        amount_paid = EXCLUDED.amount_paid,
        updated_at = now();

  UPDATE public.business_invoices AS i
  SET status = CASE
        WHEN i.status = 'void' THEN 'void'
        WHEN _total > 0 AND _paid >= _total THEN 'paid'
        WHEN _paid > 0 THEN 'partial'
        WHEN i.status IN ('paid', 'partial') THEN 'sent'
        ELSE i.status
      END,
      paid_at = CASE WHEN _total > 0 AND _paid >= _total THEN COALESCE(i.paid_at, now()) ELSE NULL END
  WHERE i.workspace_id = _workspace_id AND i.id = _invoice_id;
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_validate_invoice_item_currency()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  _invoice_currency text;
BEGIN
  SELECT i.currency INTO _invoice_currency
  FROM public.business_invoices AS i
  WHERE i.workspace_id = NEW.workspace_id AND i.id = NEW.invoice_id;
  IF NOT FOUND OR _invoice_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Invoice items must use their invoice currency' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_validate_payment_currency()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  _invoice_currency text;
BEGIN
  SELECT i.currency INTO _invoice_currency
  FROM public.business_invoices AS i
  WHERE i.workspace_id = NEW.workspace_id AND i.id = NEW.invoice_id;
  IF NOT FOUND OR _invoice_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Payments must use their invoice currency' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_validate_recurring_invoice_item_currency()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  _schedule_currency text;
BEGIN
  SELECT r.currency INTO _schedule_currency
  FROM public.business_recurring_invoices AS r
  WHERE r.workspace_id = NEW.workspace_id AND r.id = NEW.recurring_invoice_id;
  IF NOT FOUND OR _schedule_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Recurring invoice items must use their schedule currency' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_validate_invoice_currency_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.currency <> OLD.currency THEN
    RAISE EXCEPTION 'Invoice currency cannot be changed after creation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER business_invoices_currency_immutable
  BEFORE UPDATE OF currency ON public.business_invoices
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_invoice_currency_change();

CREATE TRIGGER business_recurring_invoice_items_validate_currency
  BEFORE INSERT OR UPDATE OF workspace_id, recurring_invoice_id, currency ON public.business_recurring_invoice_items
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_recurring_invoice_item_currency();

CREATE TRIGGER business_invoices_validate_project
  BEFORE INSERT OR UPDATE OF workspace_id, client_id, project_id ON public.business_invoices
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_client_project_link();
CREATE TRIGGER business_recurring_invoices_validate_project
  BEFORE INSERT OR UPDATE OF workspace_id, client_id, project_id ON public.business_recurring_invoices
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_client_project_link();
CREATE TRIGGER business_expenses_validate_project
  BEFORE INSERT OR UPDATE OF workspace_id, client_id, project_id ON public.business_expenses
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_client_project_link();
CREATE TRIGGER business_recurring_expenses_validate_project
  BEFORE INSERT OR UPDATE OF workspace_id, client_id, project_id ON public.business_recurring_expenses
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_client_project_link();

CREATE TRIGGER business_invoice_settings_updated_at BEFORE UPDATE ON public.business_invoice_settings
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_recurring_invoices_updated_at BEFORE UPDATE ON public.business_recurring_invoices
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_invoices_updated_at BEFORE UPDATE ON public.business_invoices
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_expenses_updated_at BEFORE UPDATE ON public.business_expenses
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_recurring_expenses_updated_at BEFORE UPDATE ON public.business_recurring_expenses
  FOR EACH ROW EXECUTE FUNCTION public.business_touch_updated_at();
CREATE TRIGGER business_invoice_totals_after_invoice_insert
  AFTER INSERT ON public.business_invoices FOR EACH ROW EXECUTE FUNCTION public.business_refresh_invoice_totals();
CREATE TRIGGER business_invoice_items_validate_currency
  BEFORE INSERT OR UPDATE OF workspace_id, invoice_id, currency ON public.business_invoice_items
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_invoice_item_currency();
CREATE TRIGGER business_invoice_items_refresh_totals
  AFTER INSERT OR UPDATE OR DELETE ON public.business_invoice_items
  FOR EACH ROW EXECUTE FUNCTION public.business_refresh_invoice_totals();
CREATE TRIGGER business_invoice_payments_validate_currency
  BEFORE INSERT ON public.business_invoice_payments
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_payment_currency();
CREATE TRIGGER business_invoice_payments_refresh_totals
  AFTER INSERT OR DELETE ON public.business_invoice_payments
  FOR EACH ROW EXECUTE FUNCTION public.business_refresh_invoice_totals();

CREATE INDEX business_invoices_client_dates_idx
  ON public.business_invoices (workspace_id, client_id, issued_date DESC);
CREATE INDEX business_invoices_due_idx
  ON public.business_invoices (workspace_id, due_date) WHERE status IN ('sent', 'partial');
CREATE INDEX business_invoice_items_order_idx
  ON public.business_invoice_items (workspace_id, invoice_id, sort_order);
CREATE INDEX business_invoice_payments_ledger_idx
  ON public.business_invoice_payments (workspace_id, invoice_id, payment_date DESC);
CREATE INDEX business_recurring_invoices_due_idx
  ON public.business_recurring_invoices (next_run_date) WHERE is_active;
CREATE INDEX business_expenses_workspace_date_idx
  ON public.business_expenses (workspace_id, expense_date DESC, category);
CREATE INDEX business_recurring_expenses_due_idx
  ON public.business_recurring_expenses (next_run_date) WHERE is_active;

ALTER TABLE public.business_invoice_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_recurring_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invoice_totals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invoice_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invoice_portal_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_recurring_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_recurring_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_expense_receipts ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_invoice_settings_select ON public.business_invoice_settings
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_invoice_settings_insert ON public.business_invoice_settings
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_invoice_settings_update ON public.business_invoice_settings
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_recurring_invoices_select ON public.business_recurring_invoices
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_invoices_insert ON public.business_recurring_invoices
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_invoices_update ON public.business_recurring_invoices
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_invoices_delete ON public.business_recurring_invoices
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_invoices_select ON public.business_invoices
  FOR SELECT TO authenticated USING (public.business_has_permission(workspace_id, 'invoices', 'read'));
CREATE POLICY business_invoices_insert ON public.business_invoices
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_invoices_update ON public.business_invoices
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_invoices_delete ON public.business_invoices
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'delete')
    AND public.business_can_view_financials(workspace_id)
    AND status = 'draft'
  );

CREATE POLICY business_invoice_totals_select ON public.business_invoice_totals
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_invoice_totals_insert ON public.business_invoice_totals
  FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY business_invoice_totals_update ON public.business_invoice_totals
  FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
CREATE POLICY business_invoice_totals_delete ON public.business_invoice_totals
  FOR DELETE TO authenticated USING (false);

CREATE POLICY business_invoice_items_select ON public.business_invoice_items
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_invoice_items_insert ON public.business_invoice_items
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'create')
    AND public.business_can_view_financials(workspace_id)
    AND EXISTS (SELECT 1 FROM public.business_invoices i WHERE i.workspace_id = business_invoice_items.workspace_id AND i.id = business_invoice_items.invoice_id AND i.status = 'draft')
  );
CREATE POLICY business_invoice_items_update ON public.business_invoice_items
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
    AND EXISTS (SELECT 1 FROM public.business_invoices i WHERE i.workspace_id = business_invoice_items.workspace_id AND i.id = business_invoice_items.invoice_id AND i.status = 'draft')
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
    AND EXISTS (SELECT 1 FROM public.business_invoices i WHERE i.workspace_id = business_invoice_items.workspace_id AND i.id = business_invoice_items.invoice_id AND i.status = 'draft')
  );
CREATE POLICY business_invoice_items_delete ON public.business_invoice_items
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'delete')
    AND public.business_can_view_financials(workspace_id)
    AND EXISTS (SELECT 1 FROM public.business_invoices i WHERE i.workspace_id = business_invoice_items.workspace_id AND i.id = business_invoice_items.invoice_id AND i.status = 'draft')
  );

CREATE POLICY business_invoice_payments_select ON public.business_invoice_payments
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_invoice_payments_insert ON public.business_invoice_payments
  FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY business_invoice_payments_update ON public.business_invoice_payments
  FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
CREATE POLICY business_invoice_payments_delete ON public.business_invoice_payments
  FOR DELETE TO authenticated USING (false);

CREATE POLICY business_recurring_invoice_items_select ON public.business_recurring_invoice_items
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_invoice_items_insert ON public.business_recurring_invoice_items
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_invoice_items_update ON public.business_recurring_invoice_items
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_invoice_items_delete ON public.business_recurring_invoice_items
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_expenses_select ON public.business_expenses
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'expenses', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_expenses_insert ON public.business_expenses
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'expenses', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_expenses_update ON public.business_expenses
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'expenses', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'expenses', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_expenses_delete ON public.business_expenses
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'expenses', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_recurring_expenses_select ON public.business_recurring_expenses
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'expenses', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_expenses_insert ON public.business_recurring_expenses
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'expenses', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_expenses_update ON public.business_recurring_expenses
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'expenses', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'expenses', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_recurring_expenses_delete ON public.business_recurring_expenses
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'expenses', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

CREATE POLICY business_expense_receipts_select ON public.business_expense_receipts
  FOR SELECT TO authenticated USING (
    public.business_has_permission(workspace_id, 'expenses', 'read')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_expense_receipts_insert ON public.business_expense_receipts
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'expenses', 'create')
    AND public.business_can_view_financials(workspace_id)
  );
CREATE POLICY business_expense_receipts_delete ON public.business_expense_receipts
  FOR DELETE TO authenticated USING (
    public.business_has_permission(workspace_id, 'expenses', 'delete')
    AND public.business_can_view_financials(workspace_id)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.business_invoice_settings,
  public.business_recurring_invoices,
  public.business_invoices,
  public.business_invoice_items,
  public.business_recurring_invoice_items,
  public.business_expenses,
  public.business_recurring_expenses,
  public.business_expense_receipts
TO authenticated;
GRANT SELECT ON TABLE
  public.business_invoice_totals,
  public.business_invoice_payments
TO authenticated;
REVOKE ALL ON TABLE public.business_invoice_portal_tokens FROM anon, authenticated;
GRANT ALL ON TABLE public.business_invoice_portal_tokens TO service_role;

REVOKE ALL ON FUNCTION public.business_generate_invoice_number(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_generate_invoice_number(uuid) TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-expense-receipts',
  'business-expense-receipts',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY business_expense_receipts_storage_insert ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'business-expense-receipts'
    AND split_part(name, '/', 1) IN (
      SELECT allowed.id::text FROM public.business_workspace_ids() AS allowed(id)
    )
    AND EXISTS (
      SELECT 1 FROM public.business_expenses e
      WHERE e.workspace_id::text = split_part(name, '/', 1)
        AND e.id::text = split_part(name, '/', 2)
        AND public.business_has_permission(e.workspace_id, 'expenses', 'create')
        AND public.business_can_view_financials(e.workspace_id)
    )
  );
CREATE POLICY business_expense_receipts_storage_select ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'business-expense-receipts'
    AND EXISTS (
      SELECT 1 FROM public.business_expenses e
      WHERE e.workspace_id::text = split_part(name, '/', 1)
        AND e.id::text = split_part(name, '/', 2)
        AND public.business_has_permission(e.workspace_id, 'expenses', 'read')
        AND public.business_can_view_financials(e.workspace_id)
    )
  );
CREATE POLICY business_expense_receipts_storage_delete ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'business-expense-receipts'
    AND EXISTS (
      SELECT 1 FROM public.business_expenses e
      WHERE e.workspace_id::text = split_part(name, '/', 1)
        AND e.id::text = split_part(name, '/', 2)
        AND public.business_has_permission(e.workspace_id, 'expenses', 'delete')
        AND public.business_can_view_financials(e.workspace_id)
    )
  );

CREATE OR REPLACE FUNCTION public.business_record_invoice_payment(
  _invoice_id uuid,
  _amount numeric,
  _currency text,
  _payment_date date DEFAULT CURRENT_DATE,
  _payment_method text DEFAULT 'other',
  _tax_deducted_amount numeric DEFAULT 0,
  _bank_charges numeric DEFAULT 0,
  _reference_number text DEFAULT NULL,
  _notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _workspace_id uuid;
  _invoice_status text;
  _invoice_currency text;
  _balance numeric(24, 2);
  _payment_id uuid;
BEGIN
  SELECT i.workspace_id, i.status, i.currency, t.balance
  INTO _workspace_id, _invoice_status, _invoice_currency, _balance
  FROM public.business_invoices AS i
  JOIN public.business_invoice_totals AS t
    ON t.workspace_id = i.workspace_id AND t.invoice_id = i.id
  WHERE i.id = _invoice_id
  FOR UPDATE OF i;
  IF NOT FOUND OR _invoice_status NOT IN ('sent', 'partial') THEN
    RAISE EXCEPTION 'Invoice is not available for payment' USING ERRCODE = '22023';
  END IF;
  IF NOT public.business_has_permission(_workspace_id, 'invoices', 'update')
     OR NOT public.business_can_view_financials(_workspace_id) THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;
  IF _currency <> _invoice_currency OR _amount IS NULL OR _amount <= 0
     OR _tax_deducted_amount < 0 OR _bank_charges < 0 THEN
    RAISE EXCEPTION 'Payment amount or currency is invalid' USING ERRCODE = '22023';
  END IF;
  IF _invoice_currency = 'UGX' AND (
      _amount <> trunc(_amount)
      OR _tax_deducted_amount <> trunc(_tax_deducted_amount)
      OR _bank_charges <> trunc(_bank_charges)
    ) THEN
    RAISE EXCEPTION 'UGX amounts must use whole shillings' USING ERRCODE = '22023';
  END IF;
  IF _amount > _balance THEN
    RAISE EXCEPTION 'Payment exceeds the outstanding invoice balance' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.business_invoice_payments
    (workspace_id, invoice_id, currency, amount, tax_deducted_amount, bank_charges,
     payment_date, payment_method, reference_number, notes)
  VALUES
    (_workspace_id, _invoice_id, _invoice_currency, _amount, _tax_deducted_amount,
     _bank_charges, COALESCE(_payment_date, CURRENT_DATE), _payment_method,
     _reference_number, COALESCE(_notes, ''))
  RETURNING id INTO _payment_id;
  RETURN _payment_id;
END;
$$;
REVOKE ALL ON FUNCTION public.business_record_invoice_payment(uuid, numeric, text, date, text, numeric, numeric, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_record_invoice_payment(uuid, numeric, text, date, text, numeric, numeric, text, text) TO authenticated;

COMMENT ON TABLE public.business_invoice_totals IS
  'Currency-specific computed invoice totals; visible only to workspace members with financial access.';
COMMENT ON TABLE public.business_expenses IS
  'UGX/USD expense ledger scoped to the business workspace and financial permissions.';

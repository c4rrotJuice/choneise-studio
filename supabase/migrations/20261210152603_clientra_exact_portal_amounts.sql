-- Keep numeric values as decimal strings across JSON/JavaScript boundaries;
-- this prevents IEEE-754 rounding for large UGX amounts or USD cents.

CREATE OR REPLACE FUNCTION public.business_portal_proposal(_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
    'id', p.id,
    'title', p.title,
    'content', p.content,
    'currency', p.currency,
    'status', p.status,
    'valid_until', p.valid_until,
    'client_name', c.client_name,
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'description', i.description,
        'quantity', i.quantity::text,
        'unit_price', i.unit_price::text,
        'tax_rate', i.tax_rate::text,
        'line_subtotal', i.line_subtotal::text,
        'tax_amount', i.tax_amount::text,
        'line_total', i.line_total::text
      ) ORDER BY i.sort_order, i.id)
      FROM public.business_proposal_items AS i
      WHERE i.workspace_id = p.workspace_id AND i.proposal_id = p.id
    ), '[]'::jsonb),
    'responses', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'response_type', r.response_type,
        'author_name', r.author_name,
        'message', r.message,
        'created_at', r.created_at
      ) ORDER BY r.created_at)
      FROM public.business_proposal_responses AS r
      WHERE r.workspace_id = p.workspace_id AND r.proposal_id = p.id
    ), '[]'::jsonb)
  ) INTO _result
  FROM public.business_proposal_portal_tokens AS t
  JOIN public.business_proposals AS p
    ON p.workspace_id = t.workspace_id AND p.id = t.proposal_id
  JOIN public.business_clients AS c
    ON c.workspace_id = p.workspace_id AND c.id = p.client_id
  WHERE t.token_hash = _token_hash
    AND t.revoked_at IS NULL AND t.expires_at > now()
    AND p.status NOT IN ('draft', 'archived');
  IF _result IS NOT NULL THEN
    UPDATE public.business_proposal_portal_tokens
    SET last_used_at = now() WHERE token_hash = _token_hash;
  END IF;
  RETURN _result;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_portal_invoice(_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
    'id', i.id,
    'invoice_number', i.invoice_number,
    'status', i.status,
    'currency', t.currency,
    'issued_date', i.issued_date,
    'due_date', i.due_date,
    'payment_terms', i.payment_terms,
    'notes', i.notes,
    'client_name', c.client_name,
    'subtotal', t.subtotal::text,
    'tax_total', t.tax_total::text,
    'total_amount', t.total_amount::text,
    'amount_paid', t.amount_paid::text,
    'balance', t.balance::text,
    'payment_instructions', COALESCE(s.payment_instructions, ''),
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'description', item.description,
        'quantity', item.quantity::text,
        'unit_price', item.unit_price::text,
        'tax_rate', item.tax_rate::text,
        'line_total', item.line_total::text
      ) ORDER BY item.sort_order, item.id)
      FROM public.business_invoice_items AS item
      WHERE item.workspace_id = i.workspace_id AND item.invoice_id = i.id
    ), '[]'::jsonb),
    'payments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'amount', payment.amount::text,
        'payment_date', payment.payment_date,
        'payment_method', payment.payment_method,
        'reference_number', payment.reference_number
      ) ORDER BY payment.payment_date, payment.created_at)
      FROM public.business_invoice_payments AS payment
      WHERE payment.workspace_id = i.workspace_id AND payment.invoice_id = i.id
    ), '[]'::jsonb)
  ) INTO _result
  FROM public.business_invoice_portal_tokens AS token
  JOIN public.business_invoices AS i
    ON i.workspace_id = token.workspace_id AND i.id = token.invoice_id
  JOIN public.business_clients AS c
    ON c.workspace_id = i.workspace_id AND c.id = i.client_id
  JOIN public.business_invoice_totals AS t
    ON t.workspace_id = i.workspace_id AND t.invoice_id = i.id
  LEFT JOIN public.business_invoice_settings AS s
    ON s.workspace_id = i.workspace_id
  WHERE token.token_hash = _token_hash
    AND token.revoked_at IS NULL AND token.expires_at > now()
    AND i.status IN ('sent', 'partial', 'paid');
  IF _result IS NOT NULL THEN
    UPDATE public.business_invoice_portal_tokens
    SET last_used_at = now() WHERE token_hash = _token_hash;
  END IF;
  RETURN _result;
END;
$$;

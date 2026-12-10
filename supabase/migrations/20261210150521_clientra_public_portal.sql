-- Public client access is token-based. Raw tokens are never stored; clients
-- receive only the records authorized by a high-entropy token hash.

CREATE POLICY business_proposal_portal_tokens_insert ON public.business_proposal_portal_tokens
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'proposals', 'update')
    AND public.business_can_view_financials(workspace_id)
    AND created_by = (SELECT auth.uid())
    AND expires_at > now()
  );
CREATE POLICY business_proposal_portal_tokens_update ON public.business_proposal_portal_tokens
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'proposals', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'proposals', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
GRANT INSERT, UPDATE ON TABLE public.business_proposal_portal_tokens TO authenticated;

CREATE POLICY business_contract_portal_tokens_insert ON public.business_contract_portal_tokens
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'contracts', 'update')
    AND public.business_can_view_financials(workspace_id)
    AND created_by = (SELECT auth.uid())
    AND expires_at > now()
  );
CREATE POLICY business_contract_portal_tokens_update ON public.business_contract_portal_tokens
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'contracts', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'contracts', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
GRANT INSERT, UPDATE ON TABLE public.business_contract_portal_tokens TO authenticated;

CREATE POLICY business_invoice_portal_tokens_insert ON public.business_invoice_portal_tokens
  FOR INSERT TO authenticated WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
    AND created_by = (SELECT auth.uid())
    AND expires_at > now()
  );
CREATE POLICY business_invoice_portal_tokens_update ON public.business_invoice_portal_tokens
  FOR UPDATE TO authenticated USING (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  ) WITH CHECK (
    public.business_has_permission(workspace_id, 'invoices', 'update')
    AND public.business_can_view_financials(workspace_id)
  );
GRANT INSERT, UPDATE ON TABLE public.business_invoice_portal_tokens TO authenticated;

CREATE OR REPLACE FUNCTION public.business_portal_proposal(_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF _token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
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
        'quantity', i.quantity,
        'unit_price', i.unit_price,
        'tax_rate', i.tax_rate,
        'line_subtotal', i.line_subtotal,
        'tax_amount', i.tax_amount,
        'line_total', i.line_total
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
    SET last_used_at = now()
    WHERE token_hash = _token_hash;
  END IF;
  RETURN _result;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_portal_respond_to_proposal(
  _token_hash text,
  _response_type text,
  _author_name text,
  _author_email text,
  _message text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _workspace_id uuid;
  _proposal_id uuid;
  _status text;
  _next_status text;
BEGIN
  IF _token_hash !~ '^[0-9a-f]{64}$'
     OR _response_type NOT IN ('comment', 'change_request', 'approved', 'rejected')
     OR length(btrim(COALESCE(_author_name, ''))) NOT BETWEEN 1 AND 200
     OR length(COALESCE(_message, '')) > 12000
     OR (_author_email IS NOT NULL AND length(_author_email) > 320) THEN
    RAISE EXCEPTION 'Proposal response is invalid' USING ERRCODE = '22023';
  END IF;
  SELECT p.workspace_id, p.id, p.status
  INTO _workspace_id, _proposal_id, _status
  FROM public.business_proposal_portal_tokens AS t
  JOIN public.business_proposals AS p
    ON p.workspace_id = t.workspace_id AND p.id = t.proposal_id
  WHERE t.token_hash = _token_hash
    AND t.revoked_at IS NULL AND t.expires_at > now()
  FOR UPDATE OF p;
  IF NOT FOUND OR _status NOT IN ('sent', 'changes_requested') THEN
    RAISE EXCEPTION 'Proposal is unavailable for a response' USING ERRCODE = '22023';
  END IF;
  _next_status := CASE _response_type
    WHEN 'approved' THEN 'approved'
    WHEN 'rejected' THEN 'rejected'
    WHEN 'change_request' THEN 'changes_requested'
    ELSE _status
  END;
  INSERT INTO public.business_proposal_responses
    (workspace_id, proposal_id, response_type, author_name, author_email, message)
  VALUES
    (_workspace_id, _proposal_id, _response_type, btrim(_author_name), NULLIF(btrim(_author_email), ''), COALESCE(_message, ''));
  UPDATE public.business_proposals
  SET status = _next_status,
      responded_at = CASE WHEN _response_type = 'comment' THEN responded_at ELSE now() END
  WHERE workspace_id = _workspace_id AND id = _proposal_id;
  UPDATE public.business_proposal_portal_tokens
  SET last_used_at = now()
  WHERE token_hash = _token_hash;
  RETURN jsonb_build_object('status', _next_status);
END;
$$;

CREATE OR REPLACE FUNCTION public.business_portal_contract(_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF _token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
    'id', c.id,
    'title', c.title,
    'contract_type', c.contract_type,
    'content', c.content,
    'currency', c.currency,
    'status', c.status,
    'start_date', c.start_date,
    'end_date', c.end_date,
    'client_name', cl.client_name,
    'signed_at', c.signed_at,
    'signature', CASE WHEN s.id IS NULL THEN NULL ELSE jsonb_build_object(
      'signer_name', s.signer_name,
      'signer_email', s.signer_email,
      'signature_data', s.signature_data,
      'signed_at', s.signed_at
    ) END
  ) INTO _result
  FROM public.business_contract_portal_tokens AS t
  JOIN public.business_contracts AS c
    ON c.workspace_id = t.workspace_id AND c.id = t.contract_id
  JOIN public.business_clients AS cl
    ON cl.workspace_id = c.workspace_id AND cl.id = c.client_id
  LEFT JOIN public.business_contract_signatures AS s
    ON s.workspace_id = c.workspace_id AND s.contract_id = c.id
  WHERE t.token_hash = _token_hash
    AND t.revoked_at IS NULL AND t.expires_at > now()
    AND c.status <> 'draft';
  IF _result IS NOT NULL THEN
    UPDATE public.business_contract_portal_tokens
    SET last_used_at = now() WHERE token_hash = _token_hash;
  END IF;
  RETURN _result;
END;
$$;

CREATE OR REPLACE FUNCTION public.business_portal_sign_contract(
  _token_hash text,
  _signer_name text,
  _signer_email text,
  _signature_data text,
  _signature_hash text,
  _terms_acknowledged boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _workspace_id uuid;
  _contract_id uuid;
  _status text;
  _signed_at timestamptz := now();
BEGIN
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$'
     OR length(btrim(COALESCE(_signer_name, ''))) NOT BETWEEN 1 AND 200
     OR length(btrim(COALESCE(_signer_email, ''))) NOT BETWEEN 3 AND 320 THEN
    RAISE EXCEPTION 'Signer details are invalid' USING ERRCODE = '22023';
  END IF;
  IF _signature_data IS NULL OR length(_signature_data) NOT BETWEEN 1 AND 500000
     OR _signature_hash !~ '^[0-9a-f]{64}$' OR _terms_acknowledged IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Signature or terms acknowledgement is invalid' USING ERRCODE = '22023';
  END IF;
  SELECT c.workspace_id, c.id, c.status
  INTO _workspace_id, _contract_id, _status
  FROM public.business_contract_portal_tokens AS t
  JOIN public.business_contracts AS c
    ON c.workspace_id = t.workspace_id AND c.id = t.contract_id
  WHERE t.token_hash = _token_hash
    AND t.revoked_at IS NULL AND t.expires_at > now()
  FOR UPDATE OF c;
  IF NOT FOUND OR _status <> 'sent' THEN
    RAISE EXCEPTION 'Contract is unavailable for signing' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.business_contract_signatures
    (workspace_id, contract_id, signer_name, signer_email, signature_data,
     signature_hash, terms_acknowledged, signed_at)
  VALUES
    (_workspace_id, _contract_id, btrim(_signer_name), btrim(_signer_email),
     _signature_data, _signature_hash, true, _signed_at);
  UPDATE public.business_contracts
  SET status = 'signed', signed_at = _signed_at
  WHERE workspace_id = _workspace_id AND id = _contract_id;
  UPDATE public.business_contract_portal_tokens
  SET last_used_at = _signed_at
  WHERE token_hash = _token_hash;
  RETURN jsonb_build_object('status', 'signed', 'signed_at', _signed_at);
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
  IF _token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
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
    'subtotal', t.subtotal,
    'tax_total', t.tax_total,
    'total_amount', t.total_amount,
    'amount_paid', t.amount_paid,
    'balance', t.balance,
    'payment_instructions', COALESCE(s.payment_instructions, ''),
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'description', item.description,
        'quantity', item.quantity,
        'unit_price', item.unit_price,
        'tax_rate', item.tax_rate,
        'line_total', item.line_total
      ) ORDER BY item.sort_order, item.id)
      FROM public.business_invoice_items AS item
      WHERE item.workspace_id = i.workspace_id AND item.invoice_id = i.id
    ), '[]'::jsonb),
    'payments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'amount', payment.amount,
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

REVOKE ALL ON FUNCTION public.business_portal_proposal(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_portal_respond_to_proposal(text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_portal_contract(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_portal_sign_contract(text, text, text, text, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.business_portal_invoice(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_portal_proposal(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_portal_respond_to_proposal(text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_portal_contract(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_portal_sign_contract(text, text, text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_portal_invoice(text) TO anon, authenticated;

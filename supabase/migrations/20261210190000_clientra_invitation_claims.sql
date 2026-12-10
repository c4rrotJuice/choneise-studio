-- Let a signed-in user claim only pending workspace invitations for their
-- confirmed Auth email address. Invitation creation remains workspace-admin-only.

CREATE OR REPLACE FUNCTION public.business_claim_workspace_invites()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _user_id uuid := auth.uid();
  _email text;
  _confirmed_at timestamptz;
  _claimed integer := 0;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
  END IF;
  SELECT lower(btrim(u.email)), u.email_confirmed_at
  INTO _email, _confirmed_at
  FROM auth.users AS u
  WHERE u.id = _user_id;
  IF _email IS NULL OR _confirmed_at IS NULL THEN
    RETURN 0;
  END IF;
  UPDATE public.business_workspace_members AS invite
  SET user_id = _user_id,
      status = 'active'
  WHERE invite.status = 'pending'
    AND lower(btrim(invite.invited_email)) = _email
    AND NOT EXISTS (
      SELECT 1 FROM public.business_workspace_members AS active
      WHERE active.workspace_id = invite.workspace_id
        AND active.user_id = _user_id
        AND active.status = 'active'
    );
  GET DIAGNOSTICS _claimed = ROW_COUNT;
  RETURN _claimed;
END;
$$;

REVOKE ALL ON FUNCTION public.business_claim_workspace_invites() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_claim_workspace_invites() TO authenticated;

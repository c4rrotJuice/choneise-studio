-- Supabase's public-schema default ACL currently gives anon and authenticated
-- every table privilege. Row-level policies do not protect TRUNCATE, so strip
-- non-application privileges from existing public tables and future tables.
DO $$
DECLARE
  _relation record;
BEGIN
  FOR _relation IN
    SELECT n.nspname AS schema_name, c.relname AS relation_name
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format(
      'REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE %I.%I FROM anon, authenticated',
      _relation.schema_name, _relation.relation_name
    );
  END LOOP;

  -- Public client portal access is implemented through token-checking RPCs.
  -- Anonymous callers do not need direct access to CRM relations.
  FOR _relation IN
    SELECT n.nspname AS schema_name, c.relname AS relation_name
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname LIKE 'business\_%' ESCAPE '\'
      AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
  LOOP
    EXECUTE format(
      'REVOKE ALL PRIVILEGES ON TABLE %I.%I FROM anon',
      _relation.schema_name, _relation.relation_name
    );
  END LOOP;
END;
$$;

-- Public enquiries are written only by the rate-limited service-role RPC.
-- Workspace members can update the lead status, but cannot forge conversion
-- links by writing converted_client_id directly.
REVOKE ALL PRIVILEGES ON TABLE public.business_public_leads FROM authenticated;
GRANT SELECT, DELETE ON TABLE public.business_public_leads TO authenticated;
GRANT UPDATE (status, updated_at) ON TABLE public.business_public_leads TO authenticated;

-- Keep the same elevated privileges out of future public tables created by
-- the migration role. Existing Choneise CRUD and public SELECT grants stay
-- intact, and each new business table still must define RLS explicitly.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES FROM anon, authenticated;

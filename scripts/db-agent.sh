#!/usr/bin/env bash

# Root database workflow for direct, reviewed remote SQL and metadata reads.
# Do not route schema work through the legacy db pull/push workflow: db pull
# requires Docker, while db push can apply unreviewed pending migrations.

if [[ -z "${1:-}" || "${1:-}" == "help" ]]; then
  cat <<'USAGE'
Usage:
  ./scripts/db-agent.sh remote-list
  ./scripts/db-agent.sh fetch-migrations
  ./scripts/db-agent.sh inspect-tables|inspect-security|inspect-storage
  ./scripts/db-agent.sh apply-migration <migration-file.sql>
  ./scripts/db-agent.sh repair-applied <migration-version>

Remote schema reads use catalog metadata and migration history only.
apply-migration runs the reviewed SQL file directly against the linked DB.
Docker-dependent pull/plan/migrate and db-agent push/full-cycle are disabled.
USAGE
  exit 0
fi

case "${1:-}" in
  push|full-cycle)
    echo "Disabled: do not use db-agent push/full-cycle. Apply reviewed SQL directly with apply-migration." >&2
    exit 2
    ;;
  plan|migrate)
    echo "Disabled: this legacy workflow runs db pull and requires Docker. Use fetch-migrations and inspect-* instead." >&2
    exit 2
    ;;
esac

if [[ "${1:-}" == "fetch-migrations" ]]; then
  REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
  SUPABASE_CLI="$REPO_ROOT/node_modules/.bin/supabase"
  if [[ ! -x "$SUPABASE_CLI" ]]; then
    echo "Supabase CLI is not installed at $SUPABASE_CLI" >&2
    exit 1
  fi
  exec env SUPABASE_TELEMETRY_DISABLED=1 SUPABASE_NO_UPDATE_NOTIFIER=1 \
    "$SUPABASE_CLI" migration fetch --linked --yes
fi

if [[ "${1:-}" == "apply-migration" ]]; then
  migration_name="${2:-}"
  if [[ ! "$migration_name" =~ ^[0-9]{14}_[a-z0-9_]+\.sql$ ]]; then
    echo "Usage: ./scripts/db-agent.sh apply-migration <migration-file.sql>" >&2
    exit 2
  fi

  migration_file="supabase/migrations/$migration_name"
  if [[ ! -f "$migration_file" ]]; then
    echo "Migration file not found: $migration_file" >&2
    exit 2
  fi

  REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
  SUPABASE_CLI="$REPO_ROOT/node_modules/.bin/supabase"
  if [[ ! -x "$SUPABASE_CLI" ]]; then
    echo "Supabase CLI is not installed at $SUPABASE_CLI" >&2
    exit 1
  fi

  exec env SUPABASE_TELEMETRY_DISABLED=1 SUPABASE_NO_UPDATE_NOTIFIER=1 \
    "$SUPABASE_CLI" db query --linked --yes --output=json --file "$migration_file"
fi

if [[ "${1:-}" == "repair-applied" ]]; then
  migration_version="${2:-}"
  if [[ ! "$migration_version" =~ ^[0-9]{14}$ ]]; then
    echo "Usage: ./scripts/db-agent.sh repair-applied <migration-version>" >&2
    exit 2
  fi

  REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
  SUPABASE_CLI="$REPO_ROOT/node_modules/.bin/supabase"
  if [[ ! -x "$SUPABASE_CLI" ]]; then
    echo "Supabase CLI is not installed at $SUPABASE_CLI" >&2
    exit 1
  fi

  exec env SUPABASE_TELEMETRY_DISABLED=1 SUPABASE_NO_UPDATE_NOTIFIER=1 \
    "$SUPABASE_CLI" migration repair --linked --status applied --yes "$migration_version"
fi

if [[ "${1:-}" == "inspect-tables" ]]; then
  sql="SELECT jsonb_pretty(jsonb_build_object(
    'tables', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'schema', n.nspname, 'name', c.relname, 'kind', c.relkind,
      'row_security', c.relrowsecurity, 'force_row_security', c.relforcerowsecurity
    ) ORDER BY n.nspname, c.relname)
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f')), '[]'::jsonb),
    'columns', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'schema', table_schema, 'table', table_name, 'ordinal', ordinal_position,
      'name', column_name, 'type', data_type, 'udt', udt_name,
      'nullable', is_nullable, 'default', column_default,
      'generated', is_generated, 'identity', is_identity
    ) ORDER BY table_schema, table_name, ordinal_position)
      FROM information_schema.columns WHERE table_schema = 'public'), '[]'::jsonb),
    'constraints', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'schema', n.nspname, 'table', c.relname, 'name', con.conname,
      'type', con.contype, 'definition', pg_get_constraintdef(con.oid, true)
    ) ORDER BY n.nspname, c.relname, con.conname)
      FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'), '[]'::jsonb),
    'views', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'schema', schemaname, 'name', viewname, 'definition', definition
    ) ORDER BY schemaname, viewname) FROM pg_views
      WHERE schemaname = 'public'), '[]'::jsonb)
  )) AS schema_metadata;"
elif [[ "${1:-}" == "inspect-security" ]]; then
  sql="SELECT jsonb_pretty(jsonb_build_object(
    'policies', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'schema', schemaname, 'table', tablename, 'name', policyname,
      'permissive', permissive, 'roles', roles, 'command', cmd,
      'using', qual, 'with_check', with_check
    ) ORDER BY schemaname, tablename, policyname) FROM pg_policies
      WHERE schemaname IN ('public', 'storage')), '[]'::jsonb),
    'triggers', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'schema', n.nspname, 'table', c.relname, 'name', t.tgname,
      'definition', pg_get_triggerdef(t.oid, true)
    ) ORDER BY n.nspname, c.relname, t.tgname)
      FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE NOT t.tgisinternal AND n.nspname = 'public'), '[]'::jsonb),
    'functions', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'schema', n.nspname, 'name', p.proname,
      'arguments', pg_get_function_identity_arguments(p.oid),
      'returns', pg_get_function_result(p.oid), 'security_definer', p.prosecdef,
      'config', p.proconfig
    ) ORDER BY n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'), '[]'::jsonb)
  )) AS security_metadata;"
elif [[ "${1:-}" == "inspect-storage" ]]; then
  sql="SELECT jsonb_pretty(jsonb_build_object(
    'buckets', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'public', public, 'file_size_limit', file_size_limit,
      'allowed_mime_types', allowed_mime_types
    ) ORDER BY id) FROM storage.buckets), '[]'::jsonb),
    'policies', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'name', policyname, 'command', cmd, 'roles', roles,
      'using', qual, 'with_check', with_check
    ) ORDER BY policyname) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'), '[]'::jsonb)
  )) AS storage_metadata;"
else
  exec env SUPABASE_TELEMETRY_DISABLED=1 SUPABASE_NO_UPDATE_NOTIFIER=1 \
    "$(dirname "$0")/../legacy/scripts/db-agent.sh" "$@"
fi

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SUPABASE_CLI="$REPO_ROOT/node_modules/.bin/supabase"
if [[ ! -x "$SUPABASE_CLI" ]]; then
  echo "Supabase CLI is not installed at $SUPABASE_CLI" >&2
  exit 1
fi

query_file="$(mktemp "${TMPDIR:-/tmp}/choneise-db-agent.XXXXXX.sql")"
trap 'rm -f "$query_file"' EXIT
printf '%s\n' "$sql" > "$query_file"

SUPABASE_TELEMETRY_DISABLED=1 SUPABASE_NO_UPDATE_NOTIFIER=1 \
  "$SUPABASE_CLI" db query --linked --yes --output=json --file "$query_file"

#!/bin/sh
# Applies packages/db/migrations/*.sql in order, once each, then (re)grants the limited app role.
# Runs as the database owner. The app connects as keyline_app, which is NOT the owner,
# so row-level security always applies to it.
set -eu

until pg_isready -q; do sleep 1; done

psql -v ON_ERROR_STOP=1 -q <<'SQL'
create table if not exists schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);
SQL

# keyline_app must exist before migrations that REVOKE from it (e.g. 0019).
# keyline_worker is created in 0009 with BYPASSRLS — do not create it here.
psql -v ON_ERROR_STOP=1 -q -v app_pw="$APP_DB_PASSWORD" <<'SQL'
\o /dev/null
select set_config('keyline.app_pw', :'app_pw', false);
\o
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'keyline_app') then
    execute format('create role keyline_app login password %L nosuperuser nocreatedb nocreaterole nobypassrls',
                   current_setting('keyline.app_pw'));
  end if;
end $$;
SQL

for f in $(ls /migrations/*.sql | sort); do
  v=$(basename "$f")
  done_already=$(psql -tAq -c "select 1 from schema_migrations where version = '$v'")
  if [ "$done_already" = "1" ]; then continue; fi
  echo "applying $v"
  psql -v ON_ERROR_STOP=1 -q --single-transaction \
    -f "$f" -c "insert into schema_migrations(version) values ('$v')"
done

psql -v ON_ERROR_STOP=1 -q -v app_pw="$APP_DB_PASSWORD" <<'SQL'
\o /dev/null
select set_config('keyline.app_pw', :'app_pw', false);
\o
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'keyline_app') then
    execute format('create role keyline_app login password %L nosuperuser nocreatedb nocreaterole nobypassrls',
                   current_setting('keyline.app_pw'));
  else
    execute format('alter role keyline_app password %L', current_setting('keyline.app_pw'));
  end if;
end $$;
grant connect on database keyline to keyline_app;
grant usage on schema public to keyline_app;
grant select, insert, update, delete on all tables in schema public to keyline_app;
grant usage, select on all sequences in schema public to keyline_app;
grant execute on all functions in schema public to keyline_app;
revoke all on schema_migrations from keyline_app;
-- Staff tables: the web app only asks is_platform_admin(); it never reads or writes them.
revoke all on platform_admins, platform_audit from keyline_app;
-- Observability tables: write through record_error()/record_api_usage() only.
revoke all on error_groups, api_usage_daily from keyline_app;
-- Feed access keys: worker and staff only.
revoke all on board_agreement_keys from keyline_app;
grant execute on function org_has_feed(uuid, text, uuid) to keyline_app;
-- Brokerage registry (0028): readable, written only through these functions.
revoke insert, update, delete on brokerages from keyline_app;
grant execute on function brokerage_search(text), brokerage_upsert(text, text, char, text, text, text), request_join(uuid, uuid, text, text, text), my_join_requests(uuid) to keyline_app;
-- Claims (0030): the app can file a claim but only Keyline staff can approve it.
revoke insert, update, delete on brokerage_team_claims from keyline_app;
grant insert (brokerage_id, user_id, claimant_email, claimant_name, reco_registration_no, mailing_address, requested_handle) on brokerage_team_claims to keyline_app;
-- Board data: worker writes, web app reads only.
revoke insert, update, delete on listings, listing_status_history, feed_listing_events, feed_sync_state, properties, valuations, property_matches from keyline_app;
alter default privileges in schema public grant select, insert, update, delete on tables to keyline_app;
alter default privileges in schema public grant usage, select on sequences to keyline_app;
SQL
if [ -n "${WORKER_DB_PASSWORD:-}" ]; then
  psql -v ON_ERROR_STOP=1 -q -v pw="$WORKER_DB_PASSWORD" <<'SQL'
\o /dev/null
select set_config('keyline.worker_pw', :'pw', false);
\o
do $$ begin execute format('alter role keyline_worker password %L', current_setting('keyline.worker_pw')); end $$;
SQL
fi
if [ -n "${ADMIN_DB_PASSWORD:-}" ]; then
  psql -v ON_ERROR_STOP=1 -q -v pw="$ADMIN_DB_PASSWORD" <<'SQL'
\o /dev/null
select set_config('keyline.admin_pw', :'pw', false);
\o
do $$ begin execute format('alter role keyline_admin password %L', current_setting('keyline.admin_pw')); end $$;
grant select on all tables in schema public to keyline_admin;
SQL
fi
# First platform owner: set KEYLINE_OWNER_EMAIL before first sign-up, run migrate again after signing up.
if [ -n "${KEYLINE_OWNER_EMAIL:-}" ]; then
  psql -v ON_ERROR_STOP=1 -q -v e="$KEYLINE_OWNER_EMAIL" >/dev/null <<'SQL'
insert into platform_admins (user_id, role) select id, 'owner' from users where lower(email) = lower(:'e') on conflict do nothing;
SQL
fi
echo "migrations up to date"

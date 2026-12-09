-- Keyline staff (platform) admins. Separate from brokerage roles; they see across all tenants.
create table platform_admins (
  user_id uuid primary key references users(id) on delete cascade,
  role text not null default 'support' check (role in ('owner', 'support', 'readonly')),
  added_by uuid references users(id),
  created_at timestamptz not null default now()
);

-- Every superadmin action, forever. No updates or deletes allowed, even by the admin role.
create table platform_audit (
  id bigint generated always as identity primary key,
  admin_user_id uuid not null references users(id),
  action text not null,
  org_id uuid,
  detail jsonb not null default '{}',
  ip text,
  at timestamptz not null default now()
);

-- Org-level switches staff can flip.
alter table organizations
  add column suspended_at timestamptz,
  add column suspended_reason text,
  add column staff_note text;

-- The admin panel connects as keyline_admin: reads everything (BYPASSRLS), writes only what admin actions need.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'keyline_admin') then
    create role keyline_admin login nosuperuser bypassrls;
  end if;
end $$;
grant usage on schema public to keyline_admin;
grant select on all tables in schema public to keyline_admin;
alter default privileges in schema public grant select on tables to keyline_admin;
grant insert on platform_audit to keyline_admin;
grant usage, select on all sequences in schema public to keyline_admin;
grant update (suspended_at, suspended_reason, staff_note, plan) on organizations to keyline_admin;
grant update (state, reason, warmup_day, updated_at) on sending_health to keyline_admin;
grant insert on sending_health to keyline_admin;
grant update (status, attempts, last_error, updated_at) on home_resolution_queue to keyline_admin;
grant update (home_limit, trial_ends_at, updated_at) on subscriptions to keyline_admin;
grant insert, delete on platform_admins to keyline_admin;
grant update (modified_since, last_key, last_error) on feed_sync_state to keyline_admin;

-- The web app can ask "is this user staff?" without reading the table.
create function is_platform_admin(u uuid) returns text
  language sql stable security definer set search_path = public as
$$ select role from platform_admins where user_id = u $$;

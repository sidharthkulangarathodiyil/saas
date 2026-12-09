-- Addresses waiting to become homes (import, Add a home, Add someone). The worker claims rows with
-- FOR UPDATE SKIP LOCKED, so several workers can run safely.
create table home_resolution_queue (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  address_line text not null,
  unit text, city text, province char(2), postal_code text,
  closing_date date, purchase_price numeric(12,2),
  status text not null default 'pending' check (status in ('pending','done','needs_review','not_found','failed')),
  attempts smallint not null default 0,
  last_error text,
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index home_queue_pending_idx on home_resolution_queue (created_at) where status = 'pending';
alter table home_resolution_queue enable row level security;
create policy tenant_isolation on home_resolution_queue
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

-- Google place ID per property (Google's terms allow keeping place IDs; coordinates come from the board feed).
alter table properties add column google_place_id text;
create unique index properties_place_uq on properties (google_place_id, coalesce(unit, '')) where google_place_id is not null;

-- The worker is a system process working across tenants. It gets its own role that may bypass RLS,
-- used only by the worker container, never by the web app.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'keyline_worker') then
    create role keyline_worker login nosuperuser bypassrls;
  end if;
end $$;
grant usage on schema public to keyline_worker;
grant select, insert, update, delete on all tables in schema public to keyline_worker;
grant usage, select on all sequences in schema public to keyline_worker;
alter default privileges in schema public grant select, insert, update, delete on tables to keyline_worker;

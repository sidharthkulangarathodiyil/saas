-- Keyline 0028: brokerage registry, workspace kinds, RECO checks, join requests, agent leaving.
--
-- Model (see the "Account model" section of the approvals doc):
--   brokerages    = shared registry of real RECO-registered brokerages. No client data. One row per brokerage.
--   organizations = private workspaces that hold client data (RLS tenant). kind 'solo' (one realtor) or
--                   'brokerage' (a team plan). Each links to its brokerage in the registry.
--   memberships   = a person's place in a workspace, with their RECO registration number and when it was checked.
-- Two independent realtors at the same brokerage keep separate workspaces, so neither (nor the broker) sees
-- the other's clients unless they deliberately join the brokerage's team workspace.

create extension if not exists pg_trgm;

create table if not exists brokerages (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  reco_number text unique,                         -- RECO brokerage registration number
  province char(2) not null default 'ON',
  office_address text,
  broker_of_record_name text,
  broker_of_record_email citext,
  verified_at timestamptz,                         -- staff checked it on the RECO public register
  verified_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index if not exists brokerages_name_trgm on brokerages using gin (lower(legal_name) gin_trgm_ops);

alter table organizations
  add column if not exists kind text not null default 'solo' check (kind in ('solo', 'brokerage')),
  add column if not exists brokerage_id uuid references brokerages(id);
create index if not exists organizations_brokerage on organizations (brokerage_id);

alter table memberships
  add column if not exists reco_registration_no text,
  add column if not exists reco_verified_at timestamptz,
  add column if not exists joined_at timestamptz not null default now();

-- A realtor asks to join their brokerage's team workspace. The broker of record (or office manager) decides.
create table if not exists join_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,   -- the brokerage workspace
  user_id uuid not null references users(id) on delete cascade,
  reco_registration_no text,
  handle citext,                                   -- their homeowner page address, set at approval
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'withdrawn')),
  decided_by uuid references users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists join_requests_one_open on join_requests (org_id, user_id) where status = 'pending';
alter table join_requests enable row level security;
create policy tenant_isolation on join_requests
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

-- Sign-up search: anyone signed in may look up brokerages by name or RECO number (no client data here).
create or replace function brokerage_search(q text) returns table (id uuid, legal_name text, reco_number text, province char(2), has_team boolean, verified boolean)
  language sql stable security definer set search_path = public as $$
  select b.id, b.legal_name, b.reco_number, b.province,
         exists (select 1 from organizations o where o.brokerage_id = b.id and o.kind = 'brokerage') as has_team,
         b.verified_at is not null as verified
  from brokerages b
  where length(trim(q)) >= 2
    and (lower(b.legal_name) like '%' || lower(trim(q)) || '%' or b.reco_number = trim(q))
  order by (b.reco_number = trim(q)) desc, similarity(lower(b.legal_name), lower(trim(q))) desc
  limit 8
$$;

-- Sign-up writes: create (or reuse by RECO number) a registry row, and file a join request into a workspace the
-- caller is not yet a member of. Both run as definer because the caller has no tenant yet.
create or replace function brokerage_upsert(p_name text, p_reco text, p_province char(2), p_address text, p_bor_name text, p_bor_email text)
  returns uuid language plpgsql security definer set search_path = public as $$
declare bid uuid;
begin
  if p_reco is not null and length(trim(p_reco)) > 0 then
    select id into bid from brokerages where reco_number = trim(p_reco);
  end if;
  if bid is null then
    insert into brokerages (legal_name, reco_number, province, office_address, broker_of_record_name, broker_of_record_email)
    values (trim(p_name), nullif(trim(coalesce(p_reco, '')), ''), coalesce(p_province, 'ON'), p_address, p_bor_name, nullif(trim(coalesce(p_bor_email, '')), ''))
    returning id into bid;
  end if;
  return bid;
end $$;

create or replace function request_join(p_brokerage uuid, p_user uuid, p_reco text, p_handle text, p_note text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare wid uuid; rid uuid;
begin
  select id into wid from organizations where brokerage_id = p_brokerage and kind = 'brokerage' order by created_at limit 1;
  if wid is null then raise exception 'no team workspace for this brokerage'; end if;
  if exists (select 1 from memberships where org_id = wid and user_id = p_user) then return null; end if;
  if exists (select 1 from memberships where handle = p_handle) or exists (select 1 from join_requests where handle = p_handle and status = 'pending' and user_id <> p_user) then
    raise exception 'handle taken';
  end if;
  insert into join_requests (org_id, user_id, reco_registration_no, handle, note) values (wid, p_user, p_reco, p_handle, p_note)
  on conflict (org_id, user_id) where status = 'pending' do update set note = excluded.note, handle = excluded.handle, reco_registration_no = excluded.reco_registration_no
  returning id into rid;
  return rid;
end $$;

-- A person's own open requests (for the "waiting for your broker" page).
create or replace function my_join_requests(p_user uuid) returns table (id uuid, brokerage text, status text, created_at timestamptz)
  language sql stable security definer set search_path = public as $$
  select j.id, b.legal_name, j.status, j.created_at from join_requests j
  join organizations o on o.id = j.org_id join brokerages b on b.id = o.brokerage_id
  where j.user_id = p_user order by j.created_at desc limit 5
$$;

-- The data gate also needs the realtor's RECO registration to have been checked (when a realtor is named).
create or replace function org_has_feed(o uuid, f text, u uuid default null) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from board_agreements b
    where b.org_id = o and b.feed = f and b.status = 'approved'
      and (b.expires_at is null or b.expires_at >= current_date)
      and (b.scope = 'brokerage' or u is null or b.user_id = u))
  and (u is null or exists (select 1 from memberships m where m.org_id = o and m.user_id = u and m.reco_verified_at is not null))
$$;

revoke all on function brokerage_search(text), brokerage_upsert(text, text, char, text, text, text), request_join(uuid, uuid, text, text, text), my_join_requests(uuid) from public;

-- Existing workspaces: one registry row per distinct brokerage name, linked back. Existing members count as checked
-- so current data keeps flowing; new sign-ups are checked by staff.
insert into brokerages (legal_name, province)
select distinct on (lower(brokerage_name)) brokerage_name, province from organizations
where brokerage_name is not null and brokerage_id is null and not exists (select 1 from brokerages b where lower(b.legal_name) = lower(organizations.brokerage_name));
update organizations o set brokerage_id = b.id from brokerages b where o.brokerage_id is null and lower(b.legal_name) = lower(o.brokerage_name);
update organizations o set kind = 'brokerage' where exists (select 1 from memberships m where m.org_id = o.id and m.keyline_role = 'broker_of_record');
update memberships set reco_verified_at = now() where reco_verified_at is null;

-- Staff: verify brokerages and members.
grant select on brokerages, join_requests to keyline_admin;
grant update (verified_at, verified_by, reco_number, legal_name, broker_of_record_name, broker_of_record_email) on brokerages to keyline_admin;
grant update (reco_registration_no, reco_verified_at) on memberships to keyline_admin;

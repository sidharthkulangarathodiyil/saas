-- A registry row holds at most one production team workspace. Do not automatically
-- merge or reassign client data if existing duplicate tenants need reconciliation.
do $$
begin
  if exists (
    select brokerage_id from organizations where kind = 'brokerage' and brokerage_id is not null and not is_demo
    group by brokerage_id having count(*) > 1
  ) then
    raise exception 'Duplicate team workspaces must be reconciled before applying 0030'
      using hint = 'Inspect organizations grouped by brokerage_id where kind = brokerage and not is_demo. Do not merge or delete client data without approval.';
  end if;
end $$;

create unique index organizations_one_team_per_brokerage
  on organizations (brokerage_id) where kind = 'brokerage' and brokerage_id is not null and not is_demo;

-- Unverified additions are only suggestions. A team can be opened only against a
-- staff-verified registration, and each verified registration identifies one brokerage.
create unique index brokerages_one_verified_registration
  on brokerages (upper(trim(reco_number))) where verified_at is not null and reco_number is not null;

create table brokerage_team_claims (
  id uuid primary key default gen_random_uuid(),
  brokerage_id uuid not null references brokerages(id),
  user_id uuid not null references users(id) on delete cascade,
  claimant_email citext not null,
  claimant_name text not null,
  reco_registration_no text not null,
  mailing_address text not null,
  requested_handle citext not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references users(id),
  check ((status = 'pending' and decided_at is null and decided_by is null)
      or (status <> 'pending' and decided_at is not null and decided_by is not null))
);

create unique index brokerage_team_claims_one_pending
  on brokerage_team_claims (brokerage_id, user_id) where status = 'pending';
create unique index brokerage_team_claims_one_approved
  on brokerage_team_claims (brokerage_id) where status = 'approved';
create index brokerage_team_claims_by_user on brokerage_team_claims (user_id, created_at desc);

revoke all on brokerage_team_claims from public;
revoke insert, update, delete on brokerage_team_claims from keyline_app;
grant select on brokerage_team_claims to keyline_app, keyline_admin;
grant insert (brokerage_id, user_id, claimant_email, claimant_name, reco_registration_no, mailing_address, requested_handle)
  on brokerage_team_claims to keyline_app;
grant update (status, decided_at, decided_by) on brokerage_team_claims to keyline_admin;

-- Concurrent onboarding submissions for the same registration reuse one draft.
create or replace function brokerage_upsert(p_name text, p_reco text, p_province char(2), p_address text, p_bor_name text, p_bor_email text)
  returns uuid language plpgsql security definer set search_path = public as $$
declare bid uuid; registration text := nullif(upper(trim(p_reco)), '');
begin
  if registration is not null then
    select id into bid from brokerages
    where upper(trim(reco_number)) = registration
    order by (verified_at is not null) desc, created_at, id limit 1;
  end if;
  if bid is null then
    insert into brokerages (legal_name, reco_number, province, office_address, broker_of_record_name, broker_of_record_email)
    values (trim(p_name), registration, coalesce(p_province, 'ON'), p_address, p_bor_name, nullif(trim(p_bor_email), ''))
    on conflict (reco_number) do nothing returning id into bid;
    if bid is null then
      select id into bid from brokerages where reco_number = registration;
    end if;
  end if;
  return bid;
end $$;

create or replace function brokerage_search(q text) returns table (id uuid, legal_name text, reco_number text, province char(2), has_team boolean, verified boolean)
  language sql stable security definer set search_path = public as $$
  select b.id, b.legal_name, b.reco_number, b.province,
         exists (select 1 from organizations o where o.brokerage_id = b.id and o.kind = 'brokerage' and not o.is_demo),
         b.verified_at is not null
  from brokerages b
  where length(trim(q)) >= 2
    and (lower(b.legal_name) like '%' || lower(trim(q)) || '%' or upper(trim(b.reco_number)) = upper(trim(q)))
  order by coalesce(upper(trim(b.reco_number)) = upper(trim(q)), false) desc,
           (b.verified_at is not null) desc, similarity(lower(b.legal_name), lower(trim(q))) desc
  limit 8
$$;

create or replace function request_join(p_brokerage uuid, p_user uuid, p_reco text, p_handle text, p_note text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare wid uuid; rid uuid;
begin
  select id into wid from organizations where brokerage_id = p_brokerage and kind = 'brokerage' and not is_demo and suspended_at is null;
  if wid is null then raise exception 'team workspace unavailable'; end if;
  if exists (select 1 from memberships where org_id = wid and user_id = p_user) then return null; end if;
  if exists (select 1 from memberships where handle = p_handle) or exists (select 1 from join_requests where handle = p_handle and status = 'pending' and user_id <> p_user) then
    raise exception 'handle taken';
  end if;
  insert into join_requests (org_id, user_id, reco_registration_no, handle, note) values (wid, p_user, p_reco, p_handle, p_note)
  on conflict (org_id, user_id) where status = 'pending' do update set note = excluded.note, handle = excluded.handle, reco_registration_no = excluded.reco_registration_no
  returning id into rid;
  return rid;
end $$;

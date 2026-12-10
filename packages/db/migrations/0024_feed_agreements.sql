-- Keyline 0024: PropTx agreements per feed type, and ONE gate for all board data.
-- A brokerage (or an agent) may see board data only under an approved, unexpired agreement naming Keyline
-- as vendor. DLA = agent back office; VOW = sold data to approved homeowners; IDX = public active listings.
alter type feed_kind add value if not exists 'dla';
alter type agreement_status add value if not exists 'paused';
alter type agreement_status add value if not exists 'waiting_proptx';  -- broker approved, waiting for PropTx and the key

alter table board_agreements
  add column if not exists feed text not null default 'dla' check (feed in ('dla','vow','idx')),
  add column if not exists scope text not null default 'agent' check (scope in ('agent','brokerage')),
  add column if not exists proptx_ref text,                 -- PropTx agreement number
  add column if not exists broker_of_record text,
  add column if not exists submitted_at timestamptz,
  add column if not exists approved_at timestamptz,
  add column if not exists expires_at date,
  add column if not exists verified_at timestamptz,         -- last time the access key worked
  add column if not exists verify_error text,
  add column if not exists created_at timestamptz not null default now();
alter table board_agreements alter column website drop not null;
create index if not exists board_agreements_org_feed on board_agreements (org_id, feed, status);

-- Access keys live apart from the agreement, encrypted by the app (AES-256-GCM). The web app never reads them.
create table if not exists board_agreement_keys (
  agreement_id uuid primary key references board_agreements(id) on delete cascade,
  ciphertext text not null,
  set_by uuid references users(id),
  set_at timestamptz not null default now()
);

-- Timeline of every step, for the admin flow view and for a PropTx audit.
create table if not exists board_agreement_events (
  id bigserial primary key,
  agreement_id uuid not null references board_agreements(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  status text not null,
  note text,
  actor text not null,                                      -- 'agent' | 'broker' | 'staff' | 'system'
  at timestamptz not null default now()
);
alter table board_agreement_events enable row level security;
create policy tenant_isolation on board_agreement_events
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

-- THE gate. Brokerage-wide agreement covers every agent; an agent agreement covers that agent (or their assistant's book).
create or replace function org_has_feed(o uuid, f text, u uuid default null) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from board_agreements b
    where b.org_id = o and b.feed = f and b.status = 'approved'
      and (b.expires_at is null or b.expires_at >= current_date)
      and (b.scope = 'brokerage' or u is null or b.user_id = u))
$$;
revoke all on function org_has_feed(uuid, text, uuid) from public;
-- Staff (keyline_admin, created in 0021) move statuses and set keys; every change is also in platform_audit.
grant select on board_agreements, board_agreement_keys, board_agreement_events to keyline_admin;
grant update (status, status_reason, proptx_ref, broker_of_record, approved_at, expires_at, verified_at, verify_error, updated_at) on board_agreements to keyline_admin;
grant insert, update on board_agreement_keys to keyline_admin;
grant insert on board_agreement_events to keyline_admin;
grant usage, select on sequence board_agreement_events_id_seq to keyline_admin;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'keyline_worker') then
    grant execute on function org_has_feed(uuid, text, uuid) to keyline_worker;
    grant select on board_agreement_keys to keyline_worker;
  end if;
end $$;

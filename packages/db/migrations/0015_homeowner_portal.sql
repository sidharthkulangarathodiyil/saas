-- Homeowner portal accounts. VOW rule: a homeowner registers, and their agent approves each one
-- before sold data is shown. One homeowner account per agent relationship.
create type portal_status as enum ('pending', 'approved', 'declined');

create table homeowner_accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  agent_user_id uuid not null references users(id),
  status portal_status not null default 'pending',
  vow_terms_accepted_at timestamptz not null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
alter table homeowner_accounts enable row level security;
create policy tenant_isolation on homeowner_accounts
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

-- Facts the owner told us ("Make it accurate"); they override feed facts and are shown as "You".
create table owner_facts (
  property_id uuid not null references properties(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  key text not null check (key in ('homeType','beds','baths','sqft','basementFinished','workSinceLastSale')),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (property_id, contact_id, key)
);
alter table owner_facts enable row level security;
create policy tenant_isolation on owner_facts
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

-- Find the agent behind a portal handle before we know the org (public page).
create function agent_by_handle(h text) returns table (org_id uuid, user_id uuid, full_name text, brokerage_name text)
  language sql stable security definer set search_path = public as
$$ select m.org_id, m.user_id, coalesce(u.full_name, o.name), o.brokerage_name
   from memberships m join users u on u.id = m.user_id join organizations o on o.id = m.org_id
   where m.handle = lower(h) and m.keyline_role in ('agent','team_lead') $$;

-- A signed-in homeowner's accounts (they belong to no org as members).
create function homeowner_accounts_for(u uuid) returns table (id uuid, org_id uuid, contact_id uuid, agent_user_id uuid, status portal_status)
  language sql stable security definer set search_path = public as
$$ select id, org_id, contact_id, agent_user_id, status from homeowner_accounts where user_id = u $$;

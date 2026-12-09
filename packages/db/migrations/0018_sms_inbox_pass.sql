-- Inbox Pass: the homeowner confirms they want the agent's emails (express consent) and saves the sender.
create table inbox_passes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  sent_by uuid references users(id),
  token_hash text not null unique,
  channel text not null check (channel in ('sms', 'share')),
  sent_at timestamptz not null default now(),
  confirmed_at timestamptz,
  saved_sender_at timestamptz
);
alter table inbox_passes enable row level security;
create policy tenant_isolation on inbox_passes
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

-- Inbound texts arrive with only a phone number. Find every contact with that number (all orgs),
-- because STOP must apply to every sender using that Keyline number.
create function contacts_by_mobile(phone text) returns table (org_id uuid, contact_id uuid, agent_user_id uuid, agent_name text)
  language sql stable security definer set search_path = public as
$$ select c.org_id, c.id, c.assigned_user_id, coalesce(u.full_name, 'your agent')
   from contacts c left join users u on u.id = c.assigned_user_id
   where c.mobile_e164 = phone and c.status <> 'deleted' $$;

-- Inbox Pass page opens without sign-in; look up by token hash.
create function inbox_pass_by_token(h text) returns table (id uuid, org_id uuid, contact_id uuid, agent_name text, brokerage text, confirmed boolean)
  language sql stable security definer set search_path = public as
$$ select p.id, p.org_id, p.contact_id, coalesce(u.full_name, o.name), o.brokerage_name, p.confirmed_at is not null
   from inbox_passes p join organizations o on o.id = p.org_id left join users u on u.id = p.sent_by
   where p.token_hash = h and p.sent_at > now() - interval '30 days' $$;

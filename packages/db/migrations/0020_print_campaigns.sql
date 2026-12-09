-- Door hanger / postcard drops. One QR code per drop (streets), so scans are counted per drop.
create table print_campaigns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id),
  kind text not null check (kind in ('door_hanger', 'postcard')),
  streets text[] not null default '{}',
  pieces int not null default 0,
  qr_token text not null unique,
  scans int not null default 0,
  signups int not null default 0,
  created_at timestamptz not null default now()
);
alter table print_campaigns enable row level security;
create policy tenant_isolation on print_campaigns
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

-- QR scan (no sign-in): count it and send the visitor to the agent's page.
create function record_qr_scan(t text) returns text
  language plpgsql security definer set search_path = public as $$
declare h text;
begin
  update print_campaigns set scans = scans + 1 where qr_token = t
  returning (select handle from memberships m where m.user_id = print_campaigns.user_id and m.org_id = print_campaigns.org_id) into h;
  return h;
end $$;

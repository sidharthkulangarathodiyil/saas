-- Custom domains for agent and brokerage portals (e.g. homes.sidharthk.ca).
-- Caddy (VPS) or Cloudflare for SaaS (AWS) issues a certificate only for hostnames listed here as active.

create type domain_status as enum ('pending_dns', 'active', 'disabled');

create table custom_domains (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  hostname citext not null unique check (hostname ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  status domain_status not null default 'pending_dns',
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

alter table custom_domains enable row level security;
create policy tenant_isolation on custom_domains
  using (org_id = current_setting('app.org_id', true)::uuid)
  with check (org_id = current_setting('app.org_id', true)::uuid);

-- Cross-tenant check used only by the certificate "ask" endpoint. Returns a boolean, never row data.
create function domain_is_active(h text) returns boolean
  language sql stable security definer set search_path = public as
$$ select exists (select 1 from custom_domains where hostname = lower(h) and status = 'active') $$;

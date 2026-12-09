-- IDX/VOW feed data, property matching, display policies, multi-source values.

alter type valuation_method add value if not exists 'comparable_sales';

create type feed_kind as enum ('idx', 'vow');
create type listing_status as enum ('active', 'pending', 'sold', 'expired', 'terminated', 'withdrawn', 'other');

-- Display policy per feed, mirroring packages/core/src/feeds/policy.ts.
-- `basis` must quote the agreement clause that allows each permission.
create table feed_policies (
  id uuid primary key default gen_random_uuid(),
  feed feed_kind not null,
  board text not null,                                 -- e.g. TRREB/PropTx
  brokerage_scope text not null,                       -- which brokerage(s) the approval covers
  allowed jsonb not null,                              -- { "sold": ["vow_portal","agent_app"], ... }
  attribution_required boolean not null default true,
  basis text not null,
  effective_from date not null,
  effective_to date,
  unique (feed, board, effective_from)
);

create table feed_sync_runs (
  id uuid primary key default gen_random_uuid(),
  feed feed_kind not null,
  board text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  fetched int, mapped int, skipped int,
  high_watermark timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'failed')),
  error text
);

create table listings (
  id uuid primary key default gen_random_uuid(),
  feed feed_kind not null,
  board text not null,
  listing_key text not null,
  property_id uuid references properties(id),          -- set by matching
  status listing_status not null,
  list_price numeric(12,2),
  sold_price numeric(12,2),
  closing_date date,
  closing_date_source text check (closing_date_source in ('close_date', 'firm_date_plus_offset')),
  list_date date,
  off_market_date date,
  street_number text, street_name text, unit text, city text, province char(2), postal_code text,
  property_type property_type,
  beds smallint, baths smallint, sqft int,
  latitude numeric(9,6), longitude numeric(9,6),
  listing_brokerage text,
  modified_at timestamptz,
  raw jsonb not null,
  ingested_at timestamptz not null default now(),
  unique (feed, board, listing_key)
);
create index listings_property_idx on listings (property_id, status);
create index listings_postal_idx on listings (postal_code, street_number);
create index listings_sold_idx on listings (property_type, closing_date) where status = 'sold';

create table listing_status_history (
  id bigint generated always as identity primary key,
  listing_id uuid not null references listings(id) on delete cascade,
  status listing_status not null,
  list_price numeric(12,2),
  changed_at timestamptz not null default now()
);

-- Link between an agent's past-client property and feed properties.
create table property_matches (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  listing_id uuid not null references listings(id) on delete cascade,
  score numeric(4,3) not null,
  decision text not null check (decision in ('auto_match', 'review', 'no_match', 'confirmed', 'rejected')),
  reviewed_by uuid references users(id),
  created_at timestamptz not null default now(),
  unique (property_id, listing_id)
);

-- Listing events on tracked properties (alerts + ML labels).
create table listing_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  listing_id uuid not null references listings(id) on delete cascade,
  type text not null check (type in ('listed', 'price_change', 'pending', 'sold', 'expired', 'terminated', 'withdrawn', 'relisted')),
  event_date date,
  by_own_brokerage boolean not null,
  priority text not null check (priority in ('high', 'medium', 'low')),
  created_at timestamptz not null default now()
);
alter table listing_events enable row level security;
create policy tenant_isolation on listing_events
  using (org_id = current_setting('app.org_id', true)::uuid)
  with check (org_id = current_setting('app.org_id', true)::uuid);

-- Ownership reconciliation with sold history.
alter table ownerships
  add column resolution_source text check (resolution_source in ('agent', 'feed', 'agent_confirmed_by_feed', 'none')),
  add column resolution_confidence confidence_level,
  add column possibly_moved boolean not null default false,
  add column later_sale_date date;

-- Estimates the homeowner typed in (e.g. one they saw on a website).
-- Shown only back to that homeowner; never used in our ranges or shared.
create table homeowner_reported_estimates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  label text not null,
  amount numeric(12,2) not null check (amount > 0),
  reported_on date not null default current_date
);
alter table homeowner_reported_estimates enable row level security;
create policy tenant_isolation on homeowner_reported_estimates
  using (org_id = current_setting('app.org_id', true)::uuid)
  with check (org_id = current_setting('app.org_id', true)::uuid);

-- Keyline initial schema (PostgreSQL 16+)
-- Tenancy: every tenant row carries org_id; row-level security isolates orgs.
-- The app sets: SET app.org_id = '<uuid>' per request/transaction.

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type plan_tier as enum ('free', 'solo', 'pro', 'team', 'brokerage', 'partner');
create type member_role as enum ('owner', 'admin', 'agent');
create type license_kind as enum ('realtor', 'mortgage_agent', 'mortgage_broker');
create type contact_status as enum ('active', 'do_not_contact', 'deleted');
create type property_type as enum ('detached', 'semi', 'town', 'condo_apt', 'other');
create type consent_channel as enum ('email', 'sms', 'all');
create type consent_basis as enum (
  'express', 'implied_ebr_transaction', 'implied_ebr_contract', 'implied_inquiry',
  'personal_relationship', 'family_relationship'
);
create type confidence_level as enum ('high', 'medium', 'low', 'none');
create type renewal_source as enum ('confirmed', 'estimated', 'unknown');
create type valuation_method as enum ('licensed_avm', 'index_adjusted', 'owner_adjusted', 'agent_cma');
create type message_channel as enum ('email', 'sms', 'mail', 'call');
create type message_direction as enum ('outbound', 'inbound');
create type message_author as enum ('system', 'agent', 'ai', 'homeowner');
create type call_status as enum ('blocked', 'exempt', 'check_national_dncl');
create type task_outcome as enum ('called', 'texted', 'emailed', 'mailed', 'snoozed', 'not_interested', 'converted');

-- ---------------------------------------------------------------------------
-- Tenancy and users
-- ---------------------------------------------------------------------------
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan plan_tier not null default 'free',
  province char(2) not null,
  brokerage_name text,
  brokerage_disclosure text,
  mailing_address text not null,                      -- CASL sender identification
  dncl_registration_no text,                          -- National DNCL subscription (brokerage)
  default_term_months int not null default 60 check (default_term_months between 6 and 120),
  default_amortization_months int not null default 300 check (default_amortization_months between 60 and 360),
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  email citext unique not null,
  full_name text,
  phone_e164 text,
  photo_url text,
  license_kind license_kind not null default 'realtor',
  license_number text,                                -- RECO / BCFSA / RECA / OACIQ / FSRA number
  created_at timestamptz not null default now()
);

create table memberships (
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role member_role not null,
  primary key (org_id, user_id)
);

-- A mortgage professional (partner org) co-sponsors a realtor org's updates.
create table sponsorships (
  id uuid primary key default gen_random_uuid(),
  sponsor_org_id uuid not null references organizations(id) on delete cascade,
  sponsored_org_id uuid not null references organizations(id) on delete cascade,
  share_of_cost numeric(4,3) not null check (share_of_cost between 0 and 1),
  started_at date not null default current_date,
  ended_at date,
  unique (sponsor_org_id, sponsored_org_id)
);

-- ---------------------------------------------------------------------------
-- Contacts, properties, ownership
-- ---------------------------------------------------------------------------
create table contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  assigned_user_id uuid references users(id),
  first_name text,
  last_name text,
  email citext,
  phone_e164 text,
  mobile_e164 text,
  preferred_language text not null default 'en',
  source text not null check (source in ('csv', 'crm', 'manual', 'portal', 'mail_qr')),
  status contact_status not null default 'active',
  is_investor boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index contacts_org_idx on contacts (org_id) where status <> 'deleted';
create unique index contacts_org_email_uq on contacts (org_id, email) where email is not null and status <> 'deleted';

create table properties (
  id uuid primary key default gen_random_uuid(),
  address_line text not null,
  unit text,
  city text not null,
  province char(2) not null,
  postal_code text not null check (postal_code ~ '^[A-Z][0-9][A-Z] [0-9][A-Z][0-9]$'),
  latitude numeric(9,6),
  longitude numeric(9,6),
  property_type property_type,
  beds smallint,
  baths numeric(3,1),
  sqft int,
  year_built smallint,
  index_region_code text,
  created_at timestamptz not null default now()
);
create unique index properties_addr_uq on properties (lower(address_line), coalesce(lower(unit), ''), postal_code);

create table ownerships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  property_id uuid not null references properties(id),
  closing_date date,
  purchase_price numeric(12,2) check (purchase_price > 0),
  side text check (side in ('buyer', 'seller', 'both')),
  is_primary_residence boolean not null default true,
  ended_at date,
  created_at timestamptz not null default now()
);
create index ownerships_contact_idx on ownerships (contact_id);

-- ---------------------------------------------------------------------------
-- Compliance: CASL consent, withdrawals, phone permissions
-- ---------------------------------------------------------------------------
create table consents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  channel consent_channel not null,
  basis consent_basis not null,
  basis_date date not null,                           -- see packages/core/src/compliance/casl.ts
  contract_in_effect boolean not null default false,
  evidence jsonb not null,                            -- form text, IP, file ref, who recorded it
  attested_by_user_id uuid references users(id),      -- required for personal/family exemptions
  created_at timestamptz not null default now(),
  check (basis not in ('personal_relationship', 'family_relationship') or attested_by_user_id is not null)
);
create index consents_contact_idx on consents (contact_id);

create table consent_withdrawals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  channel consent_channel not null,
  requested_at timestamptz not null,
  effective_by date not null,                         -- <= 10 business days after request
  applied_at timestamptz,
  source text not null                                -- link, reply STOP, agent, portal
);

create table call_permissions (
  contact_id uuid primary key references contacts(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  express_call_consent_date date,
  on_internal_dnc boolean not null default false,
  last_inquiry_date date,
  national_dncl_checked_at timestamptz,
  national_dncl_listed boolean,
  computed_status call_status not null,
  exempt_until date,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Mortgage, valuation, equity
-- ---------------------------------------------------------------------------
create table mortgage_profiles (
  ownership_id uuid primary key references ownerships(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  renewal_month date,                                 -- first day of month
  window_start date,
  window_end date,
  confidence confidence_level not null,
  source renewal_source not null,
  terms_rolled smallint not null default 0,
  term_months smallint,
  refinance_date date,
  confirmed_renewal_date date,
  confirmed_balance numeric(12,2),
  confirmed_at timestamptz,
  model_version text not null,
  updated_at timestamptz not null default now()
);
create index mortgage_profiles_renewal_idx on mortgage_profiles (org_id, renewal_month);

create table rate_history (
  month date primary key,                             -- first day of month
  effective_5yr_fixed numeric(6,4) not null,          -- effective rate on new loans, not posted rate
  source text not null
);

create table price_index (
  region_code text not null,
  property_type property_type not null,
  month date not null,
  value numeric(14,4) not null,
  source text not null,
  licence_id uuid,
  primary key (region_code, property_type, month)
);

create table valuations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id),
  as_of date not null,
  method valuation_method not null,
  provider text not null,
  low numeric(12,2) not null,
  mid numeric(12,2) not null,
  high numeric(12,2) not null,
  confidence_score numeric(4,3),
  inputs jsonb not null,
  created_at timestamptz not null default now(),
  check (low > 0 and low <= mid and mid <= high)
);
create index valuations_property_idx on valuations (property_id, as_of desc);

create table equity_estimates (
  id uuid primary key default gen_random_uuid(),
  ownership_id uuid not null references ownerships(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  as_of date not null,
  balance_low numeric(12,2) not null,
  balance_mid numeric(12,2) not null,
  balance_high numeric(12,2) not null,
  equity_low numeric(12,2) not null,
  equity_mid numeric(12,2) not null,
  equity_high numeric(12,2) not null,
  confidence confidence_level not null,
  assumptions jsonb not null,
  unique (ownership_id, as_of)
);

-- ---------------------------------------------------------------------------
-- Messaging, mail, engagement
-- ---------------------------------------------------------------------------
create table digests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  period date not null,
  lead_insight text not null,
  payload jsonb not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'skipped_no_consent', 'failed')),
  consent_basis_used consent_basis,
  sent_at timestamptz,
  unique (contact_id, period)
);

create table mail_pieces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  kind text not null check (kind in ('consent_recovery_postcard', 'home_report_letter')),
  qr_token text unique not null,
  provider text not null,
  provider_ref text,
  status text not null default 'queued',
  sent_at timestamptz,
  scanned_at timestamptz
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  channel message_channel not null,
  direction message_direction not null,
  author message_author not null,
  body text,
  provider_message_id text,
  status text,
  created_at timestamptz not null default now()
);
create index messages_contact_idx on messages (contact_id, created_at desc);

create table events (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  contact_id uuid,
  type text not null,
  props jsonb,
  occurred_at timestamptz not null default now()
);
create index events_contact_idx on events (contact_id, occurred_at desc);

create table checkin_responses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  question_key text not null,
  answer jsonb not null,
  answered_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Scoring, tasks, outcomes (outcomes are the ML training labels)
-- ---------------------------------------------------------------------------
create table scores (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  model_version text not null,
  score smallint check (score between 0 and 100),
  probability_12m numeric(5,4),
  reasons jsonb not null,
  computed_at timestamptz not null default now()
);
create index scores_contact_idx on scores (contact_id, computed_at desc);

create table call_tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid references users(id),
  contact_id uuid not null references contacts(id) on delete cascade,
  for_date date not null,
  rank smallint not null,
  channel message_channel not null,
  draft_text text,
  outcome task_outcome,
  outcome_value numeric(12,2),
  completed_at timestamptz,
  unique (user_id, contact_id, for_date)
);

create table listing_outcomes (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id),
  listed_on date not null,
  source text not null check (source in ('vow_feed', 'agent_reported', 'homeowner_reported')),
  listing_brokerage text,
  unique (property_id, listed_on)
);

-- ---------------------------------------------------------------------------
-- Imports, Radar lead magnet, billing, licences, audit, privacy
-- ---------------------------------------------------------------------------
create table imports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  source text not null,
  status text not null,
  column_map jsonb,
  day_first boolean,
  stats jsonb,
  created_at timestamptz not null default now()
);

create table radar_uploads (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  email citext,
  row_count int,
  summary jsonb,
  raw_file_ref text,
  purge_after timestamptz not null default now() + interval '7 days',
  converted_org_id uuid references organizations(id),
  utm jsonb,
  created_at timestamptz not null default now()
);
create index radar_uploads_purge_idx on radar_uploads (purge_after) where raw_file_ref is not null;

create table subscriptions (
  org_id uuid primary key references organizations(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text,
  plan plan_tier not null,
  status text not null,
  home_limit int not null,
  seats int not null default 1,
  current_period_end timestamptz
);

create table data_licences (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  product text not null,
  allowed_uses text[] not null,                       -- e.g. {display_to_homeowner, internal_scoring}
  cache_days int,
  starts_on date not null,
  ends_on date,
  contract_ref text
);

create table audit_log (
  id bigint generated always as identity primary key,
  org_id uuid,
  actor_user_id uuid,
  action text not null,
  target jsonb,
  occurred_at timestamptz not null default now()
);

create table privacy_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid,
  contact_id uuid,
  type text not null check (type in ('access', 'correction', 'deletion', 'withdraw_consent')),
  status text not null default 'open',
  received_at timestamptz not null default now(),
  due_at timestamptz not null,
  closed_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'contacts','ownerships','consents','consent_withdrawals','call_permissions','mortgage_profiles',
    'equity_estimates','digests','mail_pieces','messages','checkin_responses','scores','call_tasks','imports'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy tenant_isolation on %I using (org_id = current_setting(''app.org_id'', true)::uuid) with check (org_id = current_setting(''app.org_id'', true)::uuid)', t);
  end loop;
end $$;

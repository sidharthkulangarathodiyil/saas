-- Keyline 0005: offices, team roles, board agreements, auto reports, saved searches, replies,
-- sending health, merges, home-sold next steps, contacts-on-leaving rule.
-- Every tenant table carries org_id and row-level security, like 0001.

create type keyline_role as enum ('broker_of_record','office_manager','agent','team_lead','assistant','viewer');
create type agreement_status as enum ('not_started','member_signed','vendor_signed','waiting_broker','approved','declined','expired');
create type contacts_rule as enum ('stay_with_brokerage','go_with_agent','decide_each_time');
create type report_kind as enum ('home','area');
create type sending_state as enum ('ok','watch','paused');
create type next_step as enum ('moved','buyer','other_agent','stop');

create table offices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

alter table organizations
  add column contacts_rule contacts_rule not null default 'decide_each_time',
  add column brand_color text check (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  add column agents_can_change_color boolean not null default false,
  add column agents_can_add_photo boolean not null default true;

alter table memberships
  add column office_id uuid references offices(id),
  add column keyline_role keyline_role not null default 'agent',
  add column works_for_user_id uuid references users(id),
  add column handle citext,                                   -- keyline.ca/<handle>, permanent (VOW domain)
  add constraint assistant_has_lead check (keyline_role <> 'assistant' or works_for_user_id is not null);
create unique index memberships_handle_uniq on memberships (handle) where handle is not null;

create table invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  email citext not null,
  role keyline_role not null,
  office_id uuid references offices(id),
  works_for_user_id uuid references users(id),
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);

create table board_agreements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id),
  board text not null default 'PropTx',
  website text not null,
  status agreement_status not null default 'not_started',
  status_reason text,
  updated_at timestamptz not null default now()
);

create table auto_report_settings (
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id),
  owners_home_report boolean not null default true,
  viewed_area_report boolean not null default true,
  saved_search_area_report boolean not null default true,
  every_months smallint not null default 1 check (every_months in (1,2,3)),
  primary key (org_id, user_id)
);

create table saved_searches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  area text not null,
  criteria jsonb not null default '{}',
  notify_new boolean not null default true,
  notify_price_cuts boolean not null default true,
  notify_solds boolean not null default false,
  frequency text not null default 'instant' check (frequency in ('instant','daily','weekly')),
  created_at timestamptz not null default now()
);

create table reports_sent (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  kind report_kind not null,
  area text,
  period date not null,                                       -- first day of the report month
  message_id uuid references messages(id),
  sent_at timestamptz not null default now(),
  unique (contact_id, period)                                 -- never two reports in one period
);

create table sending_health (
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id),
  state sending_state not null default 'ok',
  reason text,
  delivered_7d int not null default 0,
  complaints_7d int not null default 0,
  hard_bounces_7d int not null default 0,
  warmup_day int,                                             -- set while resuming after a pause
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table contact_merges (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  kept_contact_id uuid not null references contacts(id),
  merged_contact_id uuid not null,                            -- soft-deleted record, kept for undo and audit
  picks jsonb not null,
  merged_by uuid references users(id),
  merged_at timestamptz not null default now(),
  undone_at timestamptz
);

create table home_sold_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  listing_key text not null,
  sold_price numeric(12,0),
  sold_on date,
  next_step next_step,
  decided_by uuid references users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table contact_transfers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  from_user_id uuid not null references users(id),
  to_user_id uuid references users(id),                       -- null when contacts go with the agent (export)
  contacts_moved int not null default 0,
  notice_sent_at timestamptz,                                 -- one notice email per person, with unsubscribe
  undo_until timestamptz not null default now() + interval '24 hours',
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);

alter table contacts add column merged_into uuid references contacts(id);

do $$
declare t text;
begin
  foreach t in array array['offices','invites','board_agreements','auto_report_settings','saved_searches',
    'reports_sent','sending_health','contact_merges','home_sold_events','contact_transfers'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_isolation on %I using (org_id = current_setting(''app.org_id'', true)::uuid) with check (org_id = current_setting(''app.org_id'', true)::uuid)', t);
  end loop;
end $$;

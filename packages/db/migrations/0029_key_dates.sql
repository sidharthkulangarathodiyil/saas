-- Keyline 0029: key dates per client. Home anniversaries come from ownerships.closing_date; birthdays are entered.
alter table contacts add column if not exists birthday date;
alter table contacts add column if not exists birthday_source text check (birthday_source in ('agent','import','homeowner'));
create index if not exists events_org_recent on events (org_id, occurred_at desc);

-- Email branding per agent (the brokerage colour is organizations.brand_color; agents may override if allowed).
alter table memberships
  add column if not exists email_color text check (email_color ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists email_photo_url text check (email_photo_url ~ '^https://'),
  add column if not exists email_phone text,
  add column if not exists email_sign_off text check (length(email_sign_off) <= 60);

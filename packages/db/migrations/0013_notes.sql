-- After-call notes and follow-ups (the Story timeline and the after-call sheet).
create table contact_notes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  user_id uuid references users(id),
  kind text not null check (kind in ('call', 'note')),
  outcome text check (outcome in ('great', 'later', 'no_answer', 'not_interested')),
  body text check (length(body) <= 4000),
  follow_up_on date,
  created_at timestamptz not null default now()
);
create index contact_notes_contact_idx on contact_notes (contact_id, created_at desc);
create index contact_notes_followup_idx on contact_notes (user_id, follow_up_on) where follow_up_on is not null;
alter table contact_notes enable row level security;
create policy tenant_isolation on contact_notes
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

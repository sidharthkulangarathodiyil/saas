-- Engagement: who opens, clicks and comes back. Feeds the "heating up" and "gone quiet" signals on Today.

-- Opens and clicks on the emails we send (Postmark open/click webhooks).
alter table messages
  add column if not exists opened_at timestamptz,
  add column if not exists open_count int not null default 0,
  add column if not exists clicked_at timestamptz;

-- events existed since 0001 but nothing wrote to it, and it had no tenant policy. Lock it to the org first.
alter table events enable row level security;
drop policy if exists tenant_isolation on events;
create policy tenant_isolation on events
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);
create index if not exists events_org_type_idx on events (org_id, type, occurred_at desc);

-- Webhooks arrive with no org. This records one open or click against the message it belongs to and
-- nothing else: it can only touch the message whose provider id matches, and only these three columns.
create or replace function record_email_engagement(p_provider_id text, p_kind text, p_at timestamptz, p_link text)
returns boolean language plpgsql security definer set search_path = public as $$
declare m record;
begin
  if p_kind not in ('open', 'click') or p_provider_id is null then return false; end if;
  update messages set
    opened_at  = coalesce(opened_at, p_at),                -- a click implies the email was opened
    open_count = open_count + case when p_kind = 'open' then 1 else 0 end,
    clicked_at = case when p_kind = 'click' then coalesce(clicked_at, p_at) else clicked_at end
  where id = (select id from messages where provider_message_id = p_provider_id order by created_at limit 1)
  returning id, org_id, contact_id into m;
  if not found then return false; end if;
  insert into events (org_id, contact_id, type, props, occurred_at)
  values (m.org_id, m.contact_id, 'email_' || p_kind,
          jsonb_build_object('message_id', m.id) || case when p_link is null then '{}'::jsonb else jsonb_build_object('link', left(p_link, 500)) end,
          coalesce(p_at, now()));
  return true;
end $$;
revoke all on function record_email_engagement(text, text, timestamptz, text) from public;
grant execute on function record_email_engagement(text, text, timestamptz, text) to keyline_app;

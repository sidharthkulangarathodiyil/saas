-- An activity cursor tracks committed receipt order, not the event's source timestamp.
-- Older records keep NULL and can still appear in the initial seven-day history.
create sequence live_activity_seq as bigint cache 1;
grant usage on sequence live_activity_seq to keyline_app, keyline_worker;

alter table events add column activity_seq bigint;
alter table messages add column activity_seq bigint;

create function assign_live_activity_seq() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  -- Hold the per-brokerage lock through commit. Without it a later sequence value
  -- could become visible while an earlier writer is still in flight.
  perform pg_advisory_xact_lock(hashtextextended(new.org_id::text, 9030121));
  new.activity_seq := nextval('public.live_activity_seq'::regclass);
  return new;
end;
$$;

create trigger events_live_activity before insert on events for each row
when (new.contact_id is not null and new.type in ('email_open', 'email_click', 'portal_view', 'portal_signup'))
execute function assign_live_activity_seq();

create trigger messages_live_activity before insert on messages for each row
when (new.contact_id is not null and new.direction = 'inbound')
execute function assign_live_activity_seq();

create index events_live_activity_idx on events (org_id, activity_seq) where activity_seq is not null;
create index messages_live_activity_idx on messages (org_id, activity_seq) where activity_seq is not null;
create index messages_recent_inbound_idx on messages (org_id, created_at desc) where direction = 'inbound';

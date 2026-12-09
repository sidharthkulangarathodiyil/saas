-- Replies stay in Today/Replies until the agent answers or dismisses them.
alter table messages add column handled_at timestamptz;
create index messages_unhandled_inbound_idx on messages (contact_id) where direction = 'inbound' and handled_at is null;

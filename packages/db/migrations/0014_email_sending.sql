-- Who sent each message (for sending health) and lookup for provider webhooks.
alter table messages add column user_id uuid references users(id);
create index messages_provider_idx on messages (provider_message_id) where provider_message_id is not null;

create function message_by_provider_id(p text) returns table (org_id uuid, contact_id uuid, user_id uuid)
  language sql stable security definer set search_path = public as
$$ select org_id, contact_id, user_id from messages where provider_message_id = p limit 1 $$;

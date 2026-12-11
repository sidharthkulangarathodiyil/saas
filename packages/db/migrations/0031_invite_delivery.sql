-- An invitation token and a provider's acceptance of its email are separate.
-- Legacy links may have been emailed; retain them and never retry blindly.
alter table invites
  add column delivery_status text not null default 'unknown'
    check (delivery_status in ('sending', 'sent', 'failed', 'unknown')),
  add column delivery_message_id text,
  add column delivery_attempted_at timestamptz,
  add constraint invites_delivery_acceptance check ((delivery_status = 'sent') = (delivery_message_id is not null));

create index invites_pending_email_idx on invites (org_id, email) where accepted_at is null;

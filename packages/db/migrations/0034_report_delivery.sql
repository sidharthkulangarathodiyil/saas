-- Require an explicit decision before periodic reporting. Existing enabled flags are
-- not proof of opt-in; the agent can enable reports in the consent centre.
alter table auto_report_settings
  alter column owners_home_report set default false,
  alter column viewed_area_report set default false,
  alter column saved_search_area_report set default false,
  add column if not exists enabled_at timestamptz;

alter table reports_sent
  add column if not exists delivery_state text,
  add column if not exists next_attempt_at timestamptz,
  add column if not exists failure_code text,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists delivery_channel text not null default 'email' check (delivery_channel in ('email','sms'));

update reports_sent set delivery_state = case when message_id is not null then 'accepted' else 'legacy_unknown' end
where delivery_state is null;
alter table reports_sent alter column delivery_state set default 'dispatching';
alter table reports_sent alter column delivery_state set not null;
alter table reports_sent add constraint reports_sent_delivery_state_check
  check (delivery_state in ('dispatching','accepted','retryable','rejected','unknown','legacy_unknown'));
create unique index if not exists reports_sent_one_active_dispatch
  on reports_sent(contact_id) where delivery_state in ('dispatching','unknown');
create index if not exists reports_sent_outcome_idx
  on reports_sent(org_id,contact_id,delivery_state,sent_at desc);

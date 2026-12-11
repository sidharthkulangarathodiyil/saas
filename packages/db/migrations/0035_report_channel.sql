-- Delivery preference only. This column is not a grant of consent, and a failed
-- or unavailable preferred channel must never fall back to the other channel.
alter table contacts add column home_report_channel text not null default 'email'
  check (home_report_channel in ('email', 'sms'));

alter table subscriptions
  add column trial_ends_at timestamptz,
  add column payment_failed_at timestamptz,
  add column cancel_at_period_end boolean not null default false,
  add column stripe_price_id text,
  add column updated_at timestamptz not null default now();
create unique index subscriptions_customer_uq on subscriptions (stripe_customer_id) where stripe_customer_id is not null;
-- Stripe events are processed once even if Stripe retries.
create table stripe_events (id text primary key, type text not null, received_at timestamptz not null default now());

create function subscription_by_customer(c text) returns table (org_id uuid)
  language sql stable security definer set search_path = public as
$$ select org_id from subscriptions where stripe_customer_id = c $$;

alter table subscriptions enable row level security;
create policy tenant_isolation on subscriptions
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

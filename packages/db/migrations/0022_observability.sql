-- App + worker errors, grouped by fingerprint (same error, same place = one row with a count).
create table error_groups (
  fingerprint text primary key,
  source text not null check (source in ('web', 'worker')),
  name text not null,
  message text not null,
  where_ text,
  count bigint not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  last_stack text,
  last_context jsonb,
  resolved_at timestamptz
);
create index error_groups_open_idx on error_groups (last_seen desc) where resolved_at is null;

-- Outside API usage per day: calls, billable units, failures, latency. Feeds the API page and cost estimates.
create table api_usage_daily (
  day date not null,
  provider text not null,
  operation text not null,
  calls int not null default 0,
  units int not null default 0,
  failures int not null default 0,
  total_ms bigint not null default 0,
  last_error text,
  last_error_at timestamptz,
  primary key (day, provider, operation)
);

-- Writers: the web app and worker may only ADD to these (no reads, no edits). The admin panel reads them.
grant insert, update on error_groups, api_usage_daily to keyline_app, keyline_worker;
grant update (resolved_at) on error_groups to keyline_admin;

-- One call records an error, merging repeats.
create function record_error(fp text, src text, nm text, msg text, wh text, stk text, ctx jsonb) returns void
  language sql security definer set search_path = public as $$
  insert into error_groups (fingerprint, source, name, message, where_, last_stack, last_context)
  values (fp, src, left(nm, 200), left(msg, 1000), left(wh, 300), left(stk, 8000), ctx)
  on conflict (fingerprint) do update set count = error_groups.count + 1, last_seen = now(),
    message = excluded.message, last_stack = excluded.last_stack, last_context = excluded.last_context,
    resolved_at = null  -- a resolved error that comes back reopens
$$;

create function record_api_usage(p text, op text, n_units int, ok boolean, ms int, err text) returns void
  language sql security definer set search_path = public as $$
  insert into api_usage_daily (day, provider, operation, calls, units, failures, total_ms, last_error, last_error_at)
  values (current_date, p, op, 1, n_units, case when ok then 0 else 1 end, ms, case when ok then null else left(err, 500) end, case when ok then null else now() end)
  on conflict (day, provider, operation) do update set calls = api_usage_daily.calls + 1, units = api_usage_daily.units + excluded.units,
    failures = api_usage_daily.failures + excluded.failures, total_ms = api_usage_daily.total_ms + excluded.total_ms,
    last_error = coalesce(excluded.last_error, api_usage_daily.last_error), last_error_at = coalesce(excluded.last_error_at, api_usage_daily.last_error_at)
$$;
grant execute on function record_error(text,text,text,text,text,text,jsonb), record_api_usage(text,text,int,boolean,int,text) to keyline_app, keyline_worker;

-- Feed sync state and listing events.
create table feed_sync_state (
  feed feed_kind not null,
  board text not null,
  modified_since timestamptz not null default '1970-01-01T00:00:00Z',
  last_key text,
  last_run_at timestamptz,
  last_error text,
  records_total bigint not null default 0,
  primary key (feed, board)
);

alter table listings add column transaction_type text not null default 'sale' check (transaction_type in ('sale','lease'));
drop index if exists listings_sold_idx;
create index listings_sold_idx on listings (property_type, closing_date) where status = 'sold' and transaction_type = 'sale';
create index listings_geo_idx on listings (latitude, longitude) where status = 'sold' and transaction_type = 'sale';

-- Board-wide events derived from changes (listed, price_change, sold, ...). A later job matches them to
-- clients' homes and writes per-org alerts into listing_events (0003).
create table feed_listing_events (
  id bigint generated always as identity primary key,
  listing_id uuid not null references listings(id) on delete cascade,
  type text not null,
  event_date date,
  detail text,
  created_at timestamptz not null default now()
);
create index feed_listing_events_recent_idx on feed_listing_events (created_at desc);

-- Valuation reports: an agent prepares a home value with comparable sales for a client (a quick CMA).

create table if not exists valuation_reports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id),
  contact_id uuid references contacts(id) on delete set null,
  property_id uuid references properties(id),
  address_line text not null,
  unit text,
  city text not null,
  province char(2) not null default 'ON',
  postal_code text,
  latitude numeric(9,6) not null,
  longitude numeric(9,6) not null,
  -- What the agent confirmed about the home: type, beds, baths, sqft, year built, parking, basement.
  subject jsonb not null,
  -- Every sale considered: [{ listingId, address, soldPrice, closingDate, km, beds, baths, sqft, weight, why, by: 'keyline'|'agent', selected }]
  comps jsonb not null default '[]',
  low numeric(12,2), mid numeric(12,2), high numeric(12,2),
  confidence numeric(4,3),
  -- Comparables changed since the value was worked out: the screen offers to recalculate.
  stale boolean not null default false,
  status text not null default 'ready' check (status in ('ready', 'no_comps', 'shared')),
  shared_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (low is null or (low > 0 and low <= mid and mid <= high))
);
create index if not exists valuation_reports_org_idx on valuation_reports (org_id, created_at desc);
create index if not exists valuation_reports_contact_idx on valuation_reports (contact_id, created_at desc);
alter table valuation_reports enable row level security;
drop policy if exists tenant_isolation on valuation_reports;
create policy tenant_isolation on valuation_reports
  using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

create index if not exists listings_sold_geo_idx on listings (latitude, longitude) where status = 'sold';

-- Sold homes near a point, for comparables. Board sold data is shown only under an approved VOW agreement
-- (org_has_feed, the one data gate). The demo brokerage sees only the demo's own sample sales.
create or replace function comparable_sales(o uuid, u uuid, lat numeric, lng numeric, max_km numeric default 3, max_months int default 18)
returns table (id uuid, street_number text, street_name text, unit text, city text, property_type property_type, beds smallint, baths smallint,
               sqft int, sold_price numeric, closing_date date, latitude numeric, longitude numeric)
language sql stable security definer set search_path = public as $$
  with gate as (
    select org_has_feed(o, 'vow', u) as vow,
           (select is_demo from organizations where organizations.id = o) as demo,
           (select listing_ids from demo_workspace where demo_workspace.id = 1 and demo_workspace.org_id = o) as demo_ids
  )
  select l.id, l.street_number, l.street_name, l.unit, l.city, l.property_type, l.beds, l.baths, l.sqft, l.sold_price, l.closing_date, l.latitude, l.longitude
  from listings l, gate g
  where l.status = 'sold' and l.sold_price > 0 and l.closing_date >= current_date - make_interval(months => max_months)
    and l.latitude between lat - max_km / 111.0 and lat + max_km / 111.0
    and l.longitude between lng - max_km / (111.0 * cos(radians(lat))) and lng + max_km / (111.0 * cos(radians(lat)))
    and (g.vow or (g.demo and l.id = any (coalesce(g.demo_ids, '{}'))))
  order by l.closing_date desc
  limit 400
$$;
revoke all on function comparable_sales(uuid, uuid, numeric, numeric, numeric, int) from public;
grant execute on function comparable_sales(uuid, uuid, numeric, numeric, numeric, int) to keyline_app;

-- Demo only: sample sold homes around the demo's clients, so the valuation flow has comparables to show.
-- Same rules as demo_add_homes: works only while a demo exists, and records every id so removal deletes them.
create or replace function demo_add_sales(sales jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare s record; lid uuid; n int := 0;
begin
  if not exists (select 1 from demo_workspace where org_id is not null) then
    raise exception 'demo_add_sales: no demo workspace';
  end if;
  for s in select * from jsonb_to_recordset(sales) as x(
      key text, street_number text, street_name text, unit text, city text, postal_code text, property_type property_type,
      beds int, baths int, sqft int, sold_price numeric, list_price numeric, closing_date date, lat numeric, lng numeric)
  loop
    insert into listings (feed, board, listing_key, status, list_price, sold_price, closing_date, list_date, street_number, street_name, unit,
                          city, province, postal_code, property_type, beds, baths, sqft, latitude, longitude, raw, transaction_type)
    values ('vow', 'DEMO', s.key, 'sold', s.list_price, s.sold_price, s.closing_date, s.closing_date - 21, s.street_number, s.street_name, s.unit,
            s.city, 'ON', s.postal_code, s.property_type, s.beds, s.baths, s.sqft, s.lat, s.lng, jsonb_build_object('demo', true), 'sale')
    returning id into lid;
    update demo_workspace set listing_ids = listing_ids || lid where id = 1;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function demo_add_sales(jsonb) from public;
grant execute on function demo_add_sales(jsonb) to keyline_app;

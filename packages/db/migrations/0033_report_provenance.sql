-- Legacy purchase and closing data can come from either CSVs or the board, without a source marker.
-- Do not guess which existing values were independently supplied.
alter table ownerships
  add column purchase_price_source text not null default 'unknown'
    check (purchase_price_source in ('unknown', 'agent_provided', 'board_sale', 'demo')),
  add column closing_date_source text not null default 'unknown'
    check (closing_date_source in ('unknown', 'agent_provided', 'board_sale', 'demo'));

-- Existing demo properties are known synthetic data; preserve the demo without classifying live records.
update ownerships o
set purchase_price_source = 'demo', closing_date_source = 'demo', resolution_source = 'agent', resolution_confidence = 'high'
from demo_workspace w join organizations org on org.id = w.org_id
where org.is_demo and o.org_id = org.id and o.property_id = any(w.property_ids);

-- Limit comparable sales to the actual approved source: production TRREB VOW or this demo's own rows.
-- PropTx is the agreement system; the ingested listings identify the board as TRREB.
create or replace function comparable_sales(o uuid, u uuid, lat numeric, lng numeric, max_km numeric default 3, max_months int default 18)
returns table (id uuid, street_number text, street_name text, unit text, city text, property_type property_type, beds smallint, baths smallint,
               sqft int, sold_price numeric, closing_date date, latitude numeric, longitude numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with gate as (
    select org.is_demo as demo,
           (select w.listing_ids from demo_workspace w where w.id = 1 and w.org_id = o) as demo_ids,
           org_has_feed(o, 'vow', u) and exists (
             select 1 from board_agreements b
             where b.org_id = o and b.feed = 'vow' and b.status = 'approved'
               and lower(b.board) in ('proptx', 'trreb')
               and (b.expires_at is null or b.expires_at >= current_date)
               and (b.scope = 'brokerage' or b.user_id = u)
           ) as vow
    from organizations org
    where org.id = o and u is not null
      and exists (select 1 from memberships m where m.org_id = o and m.user_id = u)
      and (nullif(current_setting('app.org_id', true), '') = o::text or session_user = 'keyline_worker')
  )
  select l.id, l.street_number, l.street_name, l.unit, l.city, l.property_type, l.beds, l.baths, l.sqft, l.sold_price, l.closing_date, l.latitude, l.longitude
  from listings l, gate g
  where l.feed = 'vow' and l.status = 'sold' and l.transaction_type = 'sale' and l.sold_price > 0
    and l.closing_date between current_date - make_interval(months => max_months) and current_date
    and lat between -90 and 90 and lng between -180 and 180
    and max_km > 0 and max_months > 0
    and l.latitude between lat - max_km / 111.0 and lat + max_km / 111.0
    and l.longitude between lng - max_km / (111.0 * greatest(0.001, cos(radians(lat))))
                        and lng + max_km / (111.0 * greatest(0.001, cos(radians(lat))))
    and case when g.demo then l.board = 'DEMO' and l.id = any (g.demo_ids)
             else g.vow and l.board = 'TRREB' and coalesce(l.raw->>'demo', 'false') = 'false'
        end
  order by l.closing_date desc, l.id
  limit 400
$$;
revoke all on function comparable_sales(uuid, uuid, numeric, numeric, numeric, int) from public;
grant execute on function comparable_sales(uuid, uuid, numeric, numeric, numeric, int) to keyline_app, keyline_worker;

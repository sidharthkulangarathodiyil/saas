-- Demo workspace: one sample brokerage that staff can switch on from the admin panel to show (or test) the
-- whole product with realistic data, and switch off to remove every trace of it.
alter table organizations add column if not exists is_demo boolean not null default false;

-- At most one demo at a time (id is always 1). The password is a throwaway demo password that staff need to
-- see so they can hand it to whoever is testing; it is never a real person's password.
create table if not exists demo_workspace (
  id smallint primary key default 1 check (id = 1),
  org_id uuid references organizations(id) on delete set null,
  user_id uuid,
  login_email text not null,
  login_password text not null,
  property_ids uuid[] not null default '{}',   -- properties are shared (no org_id), so we remember ours to delete them
  listing_ids uuid[] not null default '{}',
  extra_user_ids uuid[] not null default '{}', -- sample teammates and homeowners (users rows have no org_id)
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Staff panel (keyline_admin) reads it through its default SELECT grant; it never writes it.
-- The web app (keyline_app) creates and removes it from the staff-only server action.

-- Homes, values and listings are board/worker data: keyline_app may not write them (0019). The demo needs a
-- few, so these two narrow functions do it for the demo only: they work only while a demo workspace exists,
-- record every id they create, and delete only ids they recorded. Real board data stays untouchable.
create or replace function demo_add_homes(homes jsonb)
returns table (idx int, property_id uuid, listing_id uuid)
language plpgsql security definer set search_path = public as $$
declare h record; pid uuid; lid uuid;
begin
  if not exists (select 1 from demo_workspace where org_id is not null) then
    raise exception 'demo_add_homes: no demo workspace';
  end if;
  for h in select * from jsonb_to_recordset(homes) as x(
      i int, address_line text, unit text, city text, province text, postal_code text, lat numeric, lng numeric,
      property_type property_type, beds int, baths numeric, sqft int, year_built int,
      v_low numeric, v_mid numeric, v_high numeric, v_as_of date, v_prev_mid numeric, v_prev_as_of date, comps int,
      l_key text, l_status listing_status, l_list_price numeric, l_sold_price numeric, l_list_date date, l_brokerage text)
  loop
    insert into properties (address_line, unit, city, province, postal_code, latitude, longitude, property_type, beds, baths, sqft, year_built)
    values (h.address_line, h.unit, h.city, h.province, h.postal_code, h.lat, h.lng, h.property_type, h.beds, h.baths, h.sqft, h.year_built)
    returning id into pid;
    if h.v_prev_mid is not null then
      insert into valuations (property_id, as_of, method, provider, low, mid, high, confidence_score, inputs)
      values (pid, h.v_prev_as_of, 'index_adjusted', 'demo', round(h.v_prev_mid * 0.94), h.v_prev_mid, round(h.v_prev_mid * 1.06), 0.7,
              jsonb_build_object('demo', true, 'compsUsed', h.comps));
    end if;
    insert into valuations (property_id, as_of, method, provider, low, mid, high, confidence_score, inputs)
    values (pid, h.v_as_of, 'index_adjusted', 'demo', h.v_low, h.v_mid, h.v_high, 0.78, jsonb_build_object('demo', true, 'compsUsed', h.comps));
    lid := null;
    if h.l_key is not null then
      insert into listings (feed, board, listing_key, property_id, status, list_price, sold_price, list_date, street_name, city, province,
                            postal_code, property_type, listing_brokerage, raw, transaction_type)
      values ('vow', 'DEMO', h.l_key, pid, h.l_status, h.l_list_price, h.l_sold_price, h.l_list_date, h.address_line, h.city, h.province,
              h.postal_code, h.property_type, h.l_brokerage, jsonb_build_object('demo', true), 'sale')
      returning id into lid;
    end if;
    update demo_workspace set property_ids = property_ids || pid,
                              listing_ids = case when lid is null then listing_ids else listing_ids || lid end where id = 1;
    idx := h.i; property_id := pid; listing_id := lid;
    return next;
  end loop;
end $$;

create or replace function demo_drop_homes()
returns void language plpgsql security definer set search_path = public as $$
declare w demo_workspace;
begin
  select * into w from demo_workspace where id = 1;
  if not found then return; end if;
  delete from listing_events where listing_id = any (w.listing_ids);
  delete from listings where id = any (w.listing_ids);
  delete from valuations where property_id = any (w.property_ids);
  delete from properties p where p.id = any (w.property_ids)
    and not exists (select 1 from ownerships o where o.property_id = p.id);
  update demo_workspace set property_ids = '{}', listing_ids = '{}' where id = 1;
end $$;

revoke all on function demo_add_homes(jsonb), demo_drop_homes() from public;
grant execute on function demo_add_homes(jsonb), demo_drop_homes() to keyline_app;

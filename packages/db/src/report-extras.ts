/**
 * The richer facts behind a client's monthly report and home profile: purchase, equity, nearby sales, key dates.
 * Shared by the worker (real sends) and the web preview so both show exactly the same numbers.
 * Nearby sales are board data. For the agent's own screens pass org_has_feed(org,'dla',agent). For anything a homeowner
 * sees (email, portal) pass the VOW check: live VOW agreement AND this homeowner approved with current VOW terms.
 */
import type pg from 'pg';

export interface ReportExtras {
  purchase: { price: number; year: number; date: string } | null;
  equityMid: number | null;
  renewalMonth: string | null;
  nearbySold: { address: string; price: number; date: string; distanceM: number }[];
  birthday: string | null;
}

export async function loadReportExtras(db: pg.Pool | pg.PoolClient, contactId: string, canSeeBoard: boolean): Promise<ReportExtras> {
  const r = (await db.query<{ price: string | null; closing: string | null; eq: string | null; renewal: string | null; lat: number | null; lng: number | null; ptype: string | null; birthday: string | null }>(
    `select o.purchase_price as price, o.closing_date::text as closing, e.equity_mid as eq, mp.renewal_month::text as renewal,
            p.latitude::float8 as lat, p.longitude::float8 as lng, p.property_type::text as ptype, c.birthday::text as birthday
     from contacts c
     left join lateral (select * from ownerships o where o.contact_id = c.id and o.ended_at is null order by o.created_at limit 1) o on true
     left join properties p on p.id = o.property_id
     left join mortgage_profiles mp on mp.ownership_id = o.id
     left join lateral (select equity_mid from equity_estimates where ownership_id = o.id order by as_of desc limit 1) e on true
     where c.id = $1`, [contactId])).rows[0];
  if (!r) return { purchase: null, equityMid: null, renewalMonth: null, nearbySold: [], birthday: null };
  const nearby = canSeeBoard && r.lat != null && r.lng != null ? (await db.query<{ address: string; price: string; date: string; distance: number }>(
    `select concat_ws(' ', street_number, street_name) as address, sold_price as price, closing_date::text as date,
            round(st_distance(geography(st_makepoint(longitude, latitude)), geography(st_makepoint($2, $1))))::int as distance
     from listings where sold_price is not null and closing_date > current_date - 365 and latitude is not null
       and st_dwithin(geography(st_makepoint(longitude, latitude)), geography(st_makepoint($2, $1)), 2000)
       and ($3::text is null or property_type::text = $3)
     order by closing_date desc limit 4`, [r.lat, r.lng, r.ptype])).rows : [];
  return {
    purchase: r.price && r.closing ? { price: Number(r.price), year: Number(r.closing.slice(0, 4)), date: r.closing } : null,
    equityMid: r.eq ? Number(r.eq) : null, renewalMonth: r.renewal, birthday: r.birthday,
    nearbySold: nearby.map((n) => ({ address: n.address, price: Number(n.price), date: n.date, distanceM: n.distance })),
  };
}

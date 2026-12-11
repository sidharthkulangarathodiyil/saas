/**
 * Optional facts behind a monthly home report. Keep this shared by the worker and the email preview.
 * Neither an MLS match nor the presence of an old value grants permission to disclose that value.
 */
import type pg from 'pg';

export interface ReportExtras {
  purchase: { price: number; year: number; date: string } | null;
  equityMid: number | null;
  renewalMonth: string | null;
  nearbySold: { address: string; price: number; date: string; distanceM: number }[];
  birthday: string | null;
}

interface ReportExtrasScope {
  orgId: string;
  /** Already verified by the caller as the same property the report describes. */
  propertyId: string;
  /** The caller also authorizes sold data (current VOW terms + approved account). False skips the lookup. */
  canSeeBoard: boolean;
}

interface ExtraRow {
  price: string | null; closing: string | null; eq: string | null; renewal: string | null;
  lat: number | null; lng: number | null; ptype: string | null; birthday: string | null;
  agent: string | null; homeownerVow: boolean;
}

const empty = (): ReportExtras => ({ purchase: null, equityMid: null, renewalMonth: null, nearbySold: [], birthday: null });

export async function loadReportExtras(db: pg.Pool | pg.PoolClient, contactId: string, scope: ReportExtrasScope): Promise<ReportExtras> {
  const r = (await db.query<ExtraRow>(
    `with assigned as (
       select c.org_id, c.id as contact_id, c.assigned_user_id, c.email, c.birthday, o.id as ownership_id, o.property_id,
              o.purchase_price, o.closing_date,
              (o.purchase_price_source = 'agent_provided' or (org.is_demo and o.purchase_price_source = 'demo')) as safe_price,
              (o.closing_date_source = 'agent_provided' or (org.is_demo and o.closing_date_source = 'demo')) as safe_date
       from contacts c join organizations org on org.id = c.org_id
       join ownerships o on o.org_id = c.org_id and o.contact_id = c.id
       where c.id = $1 and c.org_id = $2 and c.status = 'active' and c.merged_into is null and org.suspended_at is null
         and o.property_id = $3 and o.ended_at is null
       order by o.created_at desc, o.id limit 1
     )
     select case when a.safe_price then a.purchase_price end as price,
            case when a.safe_date then a.closing_date::text end as closing,
            case when a.safe_price and a.safe_date then e.equity_mid end as eq,
            case when a.safe_date or mp.source = 'confirmed' then mp.renewal_month::text end as renewal,
            p.latitude::float8 as lat, p.longitude::float8 as lng, p.property_type::text as ptype,
            a.birthday::text as birthday, a.assigned_user_id as agent,
            exists (select 1 from homeowner_accounts h join users hu on hu.id = h.user_id and hu.email = a.email
                    where h.org_id = a.org_id and h.contact_id = a.contact_id and h.agent_user_id = a.assigned_user_id
                      and h.status = 'approved' and h.vow_terms_accepted_at between now() - interval '90 days' and now()) as "homeownerVow"
     from assigned a join properties p on p.id = a.property_id
     left join mortgage_profiles mp on mp.ownership_id = a.ownership_id and mp.org_id = a.org_id
     left join lateral (select equity_mid from equity_estimates where ownership_id = a.ownership_id
                          and org_id = a.org_id order by as_of desc limit 1) e on true`,
    [contactId, scope.orgId, scope.propertyId])).rows[0];
  if (!r) return empty();
  const nearby = scope.canSeeBoard && r.homeownerVow && r.agent && r.lat != null && r.lng != null
    ? (await db.query<{ address: string; price: string; date: string; distance: number }>(
      `select concat_ws(' ', l.street_number, l.street_name, case when l.unit is not null then '#' || l.unit end) as address,
              l.sold_price as price, l.closing_date::text as date,
              round(st_distance(geography(st_makepoint(l.longitude, l.latitude)), geography(st_makepoint($4, $3))))::int as distance
       from comparable_sales($1, $2, $3::numeric, $4::numeric, 2.05, 12) l
       where nullif(btrim(l.street_name), '') is not null
         and st_dwithin(geography(st_makepoint(l.longitude, l.latitude)), geography(st_makepoint($4, $3)), 2000)
         and ($5::text is null or l.property_type::text = $5)
       order by l.closing_date desc, l.id limit 4`,
      [scope.orgId, r.agent, r.lat, r.lng, r.ptype])).rows
    : [];
  return {
    purchase: r.price && r.closing ? { price: Number(r.price), year: Number(r.closing.slice(0, 4)), date: r.closing } : null,
    equityMid: r.eq === null ? null : Number(r.eq), renewalMonth: r.renewal, birthday: r.birthday,
    nearbySold: nearby.map((n) => ({ address: n.address, price: Number(n.price), date: n.date, distanceM: n.distance })),
  };
}

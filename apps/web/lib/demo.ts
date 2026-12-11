/**
 * Demo workspace: a sample brokerage with one login and realistic data that touches every workflow
 * (replies, listings with other brokerages, a sold home, follow-ups, renewals, value changes, consent running out,
 * consent recovery, unsubscribes, do-not-call, homeowner approvals, a duplicate to merge, mail campaigns, a team).
 *
 * Staff switch it on and off in /admin/demo. Everything it creates is tied to one organization (is_demo) plus the
 * ids recorded in demo_workspace, so switching off removes every trace. Contact emails use example.com and phone
 * numbers use 555-01xx, which can never reach a real person; sending is also blocked for demo orgs (see isDemoOrg).
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { getPool, withOrg, type Tx } from '@keyline/db';
import { auth } from './auth';

export interface DemoInfo { orgId: string | null; email: string; password: string; createdAt: string; people: number }

export async function getDemo(): Promise<DemoInfo | null> {
  const r = await getPool().query<{ org_id: string | null; login_email: string; login_password: string; created_at: Date }>(
    `select org_id, login_email, login_password, created_at from demo_workspace where id = 1`);
  const w = r.rows[0];
  if (!w) return null;
  const people = w.org_id ? await withOrg(w.org_id, async (tx) => Number((await tx.query<{ n: string }>(
    `select count(*) as n from contacts where status = 'active'`)).rows[0]?.n ?? 0)) : 0;
  return { orgId: w.org_id, email: w.login_email, password: w.login_password, createdAt: w.created_at.toISOString(), people };
}

/** True for the demo organization: nothing it "sends" may leave the server. */
export async function isDemoOrg(orgId: string): Promise<boolean> {
  return !!(await getPool().query<{ d: boolean }>('select is_demo as d from organizations where id = $1', [orgId])).rows[0]?.d;
}

// ---------------------------------------------------------------------------------------------------------------
// Sample data
// ---------------------------------------------------------------------------------------------------------------

type Kind =
  | 'reply' | 'listed_other' | 'expired' | 'sold' | 'follow_up' | 'renewal' | 'value_up' | 'consent_soon'
  | 'recover_call' | 'recover_mail' | 'withdrew' | 'dnc' | 'approval' | 'duplicate' | 'steady';

interface Person { first: string; last: string; kind: Kind; street: string; city: string; postal: string; type: 'detached' | 'semi' | 'town' | 'condo_apt'; unit?: string; reply?: string }

const PEOPLE: Person[] = [
  { first: 'Priya', last: 'Sharma', kind: 'reply', street: '41 Glebeholme Blvd', city: 'Toronto', postal: 'M4J 1S5', type: 'semi',
    reply: "Hi! Thanks for the home report. We've been thinking about moving closer to my parents in Oakville next spring. Could we talk about what our place might sell for?" },
  { first: 'Daniel', last: 'Okafor', kind: 'reply', street: '18 Elmer Ave', city: 'Toronto', postal: 'M4L 3R6', type: 'detached',
    reply: 'Is the value in the report before or after the basement reno we did last year? Happy to send photos.' },
  { first: 'Sophie', last: 'Tremblay', kind: 'reply', street: '2201 Lake Shore Blvd W', unit: '1407', city: 'Toronto', postal: 'M8V 0B3', type: 'condo_apt',
    reply: 'Our mortgage is up in June. Do you know a good broker? The bank renewal offer seems high.' },
  { first: 'Marcus', last: 'Lee', kind: 'listed_other', street: '77 Hillsdale Ave E', city: 'Toronto', postal: 'M4S 1T4', type: 'detached' },
  { first: 'Elena', last: 'Rossi', kind: 'listed_other', street: '5 Oriole Rd', city: 'Toronto', postal: 'M4V 2E9', type: 'semi' },
  { first: 'James', last: 'Whitfield', kind: 'expired', street: '312 Sorauren Ave', city: 'Toronto', postal: 'M6R 2G2', type: 'semi' },
  { first: 'Aisha', last: 'Rahman', kind: 'sold', street: '64 Lauder Ave', city: 'Toronto', postal: 'M6H 3E5', type: 'semi' },
  { first: 'Tom', last: 'Brennan', kind: 'follow_up', street: '19 Roxborough St W', city: 'Toronto', postal: 'M5R 1T9', type: 'town' },
  { first: 'Grace', last: 'Nakamura', kind: 'follow_up', street: '1100 Briar Hill Ave', city: 'Toronto', postal: 'M6B 1M2', type: 'detached' },
  { first: 'Omar', last: 'Haddad', kind: 'renewal', street: '25 Silver Birch Ave', city: 'Toronto', postal: 'M4E 3K9', type: 'detached' },
  { first: 'Chloe', last: 'Martin', kind: 'renewal', street: '88 Davenport Rd', unit: '902', city: 'Toronto', postal: 'M5R 0A5', type: 'condo_apt' },
  { first: 'Ravi', last: 'Patel', kind: 'renewal', street: '4120 Ridgeway Dr', city: 'Mississauga', postal: 'L5L 5S9', type: 'town' },
  { first: 'Hannah', last: 'Schultz', kind: 'renewal', street: '9 Thornhill Woods Dr', city: 'Vaughan', postal: 'L4J 8Z5', type: 'detached' },
  { first: 'Lucas', last: 'Fernandes', kind: 'renewal', street: '230 Queens Quay W', unit: '1611', city: 'Toronto', postal: 'M5J 2Y8', type: 'condo_apt' },
  { first: 'Mei', last: 'Wong', kind: 'value_up', street: '47 Fulton Ave', city: 'Toronto', postal: 'M4K 1X6', type: 'semi' },
  { first: 'Ben', last: 'Carter', kind: 'value_up', street: '156 Wychwood Ave', city: 'Toronto', postal: 'M6C 2T3', type: 'detached' },
  { first: 'Fatima', last: 'Ali', kind: 'value_up', street: '22 Northcliffe Blvd', city: 'Toronto', postal: 'M6E 3K1', type: 'detached' },
  { first: 'Noah', last: 'Kowalski', kind: 'consent_soon', street: '1035 Pape Ave', city: 'Toronto', postal: 'M4K 3W1', type: 'semi' },
  { first: 'Olivia', last: 'Grant', kind: 'consent_soon', street: '15 Beverley St', unit: '508', city: 'Toronto', postal: 'M5T 1X9', type: 'condo_apt' },
  { first: 'Arjun', last: 'Mehta', kind: 'consent_soon', street: '3366 Erin Centre Blvd', city: 'Mississauga', postal: 'L5M 0L3', type: 'town' },
  { first: 'Isabelle', last: 'Gagnon', kind: 'recover_call', street: '71 Jerome St', city: 'Toronto', postal: 'M6P 1H9', type: 'semi' },
  { first: 'Kwame', last: 'Mensah', kind: 'recover_call', street: '400 Kingston Rd', city: 'Toronto', postal: 'M4L 1T9', type: 'town' },
  { first: 'Laura', last: 'Bianchi', kind: 'recover_mail', street: '28 Heathdale Rd', city: 'Toronto', postal: 'M6C 1M7', type: 'detached' },
  { first: 'Ethan', last: 'Murphy', kind: 'recover_mail', street: '132 Bellwoods Ave', city: 'Toronto', postal: 'M6J 2P5', type: 'semi' },
  { first: 'Zara', last: 'Hussain', kind: 'withdrew', street: '601 Roselawn Ave', city: 'Toronto', postal: 'M5N 1K8', type: 'detached' },
  { first: 'Peter', last: 'Novak', kind: 'dnc', street: '58 Rhodes Ave', city: 'Toronto', postal: 'M4L 2Z9', type: 'semi' },
  { first: 'Amelia', last: 'Clarke', kind: 'approval', street: '14 Garden Ave', city: 'Toronto', postal: 'M6R 1H7', type: 'semi' },
  { first: 'Diego', last: 'Morales', kind: 'approval', street: '2050 Bridletowne Cir', city: 'Toronto', postal: 'M1W 2V5', type: 'town' },
  { first: 'Rebecca', last: 'Stein', kind: 'duplicate', street: '39 Strathearn Rd', city: 'Toronto', postal: 'M6C 1R4', type: 'detached' },
  { first: 'Becky', last: 'Stein', kind: 'duplicate', street: '39 Strathearn Rd', city: 'Toronto', postal: 'M6C 1R4', type: 'detached' },
  { first: 'Samuel', last: 'Adeyemi', kind: 'steady', street: '7 Eastbourne Ave', city: 'Toronto', postal: 'M5P 2E9', type: 'detached' },
  { first: 'Julia', last: 'Novotny', kind: 'steady', street: '255 Wellesley St E', unit: '1203', city: 'Toronto', postal: 'M4X 1G9', type: 'condo_apt' },
  { first: 'Kevin', last: "O'Brien", kind: 'steady', street: '842 Windermere Ave', city: 'Toronto', postal: 'M6S 3M2', type: 'detached' },
  { first: 'Nadia', last: 'Petrova', kind: 'steady', street: '5 Sultana Ave', city: 'Toronto', postal: 'M6A 1T5', type: 'detached' },
  { first: 'Chris', last: 'Douglas', kind: 'steady', street: '1477 Lakeshore Rd E', city: 'Mississauga', postal: 'L5E 1E9', type: 'detached' },
  { first: 'Yuki', last: 'Tanaka', kind: 'steady', street: '33 Charles St E', unit: '2105', city: 'Toronto', postal: 'M4Y 0A2', type: 'condo_apt' },
];

// Teammates for the brokerage console (no login) and the few people in their books.
const TEAM = [
  { first: 'Jordan', last: 'Blake', people: [['Alex', 'Rivera'], ['Sam', 'Ito']] },
  { first: 'Leah', last: 'Moreau', people: [['Chris', 'Pham'], ['Dana', 'Holt']] },
] as const;

const BASE: Record<Person['type'], [number, number]> = { detached: [1_350_000, 2_400_000], semi: [1_050_000, 1_650_000], town: [880_000, 1_250_000], condo_apt: [560_000, 940_000] };
const SHAPE: Record<Person['type'], { beds: [number, number]; baths: [number, number]; sqft: [number, number] }> = {
  detached: { beds: [3, 5], baths: [2, 4], sqft: [1700, 3200] }, semi: { beds: [3, 4], baths: [2, 3], sqft: [1300, 2000] },
  town: { beds: [3, 4], baths: [2, 3], sqft: [1250, 1900] }, condo_apt: { beds: [1, 2], baths: [1, 2], sqft: [560, 1050] },
};
const STREETS: Record<string, string[]> = {
  Toronto: ['Logan Ave', 'Pape Ave', 'Withrow Ave', 'Langley Ave', 'Bain Ave', 'Hogarth Ave', 'Riverdale Ave', 'Jones Ave', 'Galt Ave', 'Fulton Ave', 'Wroxeter Ave', 'Danforth Ave', 'Gerrard St E', 'Queen St E', 'Euclid Ave', 'Palmerston Ave', 'Manning Ave', 'Crawford St', 'Shaw St', 'Ossington Ave'],
  Mississauga: ['Erin Mills Pkwy', 'Glen Erin Dr', 'Winston Churchill Blvd', 'Burnhamthorpe Rd W', 'Eglinton Ave W', 'The Collegeway', 'Ridgeway Dr', 'Lakeshore Rd W'],
  Vaughan: ['Bathurst St', 'Rutherford Rd', 'Dufferin St', 'Thornhill Woods Dr', 'Ilan Ramon Blvd', 'Apple Blossom Dr', 'Summeridge Dr'],
};
const pick2 = <T,>(xs: T[], rand: () => number): T => xs[Math.floor(rand() * xs.length)]!;
const LATLNG: Record<string, [number, number]> ={ Toronto: [43.67, -79.39], Mississauga: [43.59, -79.64], Vaughan: [43.82, -79.47] };

function rng(seed: number) { // mulberry32: same demo every time
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const day = (offsetDays: number) => new Date(Date.now() + offsetDays * 86400_000).toISOString().slice(0, 10);
const monthStart = (offsetMonths: number) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + offsetMonths); return d.toISOString().slice(0, 10); };
const round = (n: number, to = 1000) => Math.round(n / to) * to;

/** Remaining balance after `years` on a 25-year mortgage at `rate` (Canadian semi-annual compounding). */
function balanceAfter(principal: number, rate: number, years: number) {
  const r = Math.pow(1 + rate / 2, 2 / 12) - 1, n = 300, k = Math.min(n, Math.round(years * 12));
  const pmt = (principal * r) / (1 - Math.pow(1 + r, -n));
  return principal * Math.pow(1 + r, k) - pmt * ((Math.pow(1 + r, k) - 1) / r);
}

// ---------------------------------------------------------------------------------------------------------------
// Create / remove
// ---------------------------------------------------------------------------------------------------------------

export async function createDemo(staffUserId: string): Promise<DemoInfo> {
  if ((await getPool().query('select 1 from demo_workspace where id = 1')).rowCount) throw new Error('A demo workspace already exists. Switch it off first.');
  const domain = (process.env.APP_DOMAIN || 'example.com').trim();
  const email = `demo@${domain}`;
  const password = 'Demo-' + randomBytes(9).toString('base64url');
  const rand = rng(20261210);
  const pick = ([lo, hi]: readonly [number, number]) => lo + rand() * (hi - lo);
  const int = (r: readonly [number, number]) => Math.round(pick(r));

  // 1. Sign-in identity (Better Auth) with a known password and a confirmed email. Its hook mirrors it into users.
  const ctx = await auth.$context;
  const stale = await ctx.internalAdapter.findUserByEmail(email);
  if (stale?.user) await ctx.internalAdapter.deleteUser(stale.user.id);
  const user = await ctx.internalAdapter.createUser({ email, name: 'Maya Chen', emailVerified: true }, { method: 'admin' });
  await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: 'credential', accountId: user.id, password: await ctx.password.hash(password) });
  await getPool().query(`insert into users (id, email, full_name, phone_e164, license_number) values ($1,$2,'Maya Chen','+14165550100','DEMO-0001')
                         on conflict (id) do update set full_name = excluded.full_name, phone_e164 = excluded.phone_e164, license_number = excluded.license_number`, [user.id, email]);

  // 2. Teammates and sample homeowners are plain users rows (no login).
  const team = TEAM.map((t, i) => ({ ...t, id: randomUUID(), email: `demo-agent-${i + 1}@example.com` }));
  const homeownerIds = PEOPLE.filter((p) => p.kind === 'approval').map(() => randomUUID());
  for (const t of team) await getPool().query(`insert into users (id, email, full_name) values ($1,$2,$3)`, [t.id, t.email, `${t.first} ${t.last}`]);
  let h = 0;
  for (const p of PEOPLE.filter((x) => x.kind === 'approval')) {
    await getPool().query(`insert into users (id, email, full_name) values ($1,$2,$3)`, [homeownerIds[h++], emailFor(p), `${p.first} ${p.last}`]);
  }

  try {
    // 3. The brokerage, created the same way onboarding does, plus the demo flag.
    const org = (await getPool().query<{ id: string }>(
      `insert into organizations (name, plan, province, brokerage_name, brokerage_disclosure, mailing_address, is_demo, brand_color)
       values ('Harbourline Realty (demo)', 'pro', 'ON', 'Harbourline Realty Inc., Brokerage', 'Independently owned and operated. Demo data.',
               '88 Demo Lane, Suite 400, Toronto, ON M5V 0A1', true, '#030712') returning id`)).rows[0]!;
    const orgId = org.id;
    const handle = `demo-${randomBytes(3).toString('hex')}`;
    await getPool().query(`insert into memberships (org_id, user_id, role, keyline_role, handle) values ($1,$2,'owner','broker_of_record',$3)`, [orgId, user.id, handle]);
    for (const t of team) await getPool().query(`insert into memberships (org_id, user_id, role, keyline_role) values ($1,$2,'agent','agent')`, [orgId, t.id]);

    await getPool().query(
      `insert into demo_workspace (id, org_id, user_id, login_email, login_password, extra_user_ids, created_by) values (1,$1,$2,$3,$4,$5,$6)`,
      [orgId, user.id, email, password, [...team.map((t) => t.id), ...homeownerIds], staffUserId]);

    await withOrg(orgId, async (tx) => {
      await tx.query(`insert into subscriptions (org_id, plan, status, home_limit, seats, current_period_end) values ($1,'pro','active',500,3, now() + interval '23 days')`, [orgId]);
      for (const uid of [user.id, ...team.map((t) => t.id)]) {
        await tx.query(`insert into auto_report_settings (org_id, user_id) values ($1,$2) on conflict do nothing`, [orgId, uid]);
        await tx.query(`insert into sending_health (org_id, user_id, state, delivered_7d, complaints_7d, hard_bounces_7d, warmup_day) values ($1,$2,'ok',$3,0,0,30) on conflict do nothing`,
          [orgId, uid, 40 + int([0, 60])]);
      }

      // 4. Homes, values and board listings (through the demo-only database function).
      const homes = PEOPLE.map((p, i) => {
        const [lat, lng] = LATLNG[p.city] ?? LATLNG.Toronto!;
        const mid = round(pick(BASE[p.type]));
        const listed = p.kind === 'listed_other' || p.kind === 'expired' || p.kind === 'sold';
        const prevMid = p.kind === 'value_up' ? round(mid / (1.07 + rand() * 0.05)) : round(mid / (1 + rand() * 0.03));
        return {
          i, address_line: p.street, unit: p.unit ?? null, city: p.city, province: 'ON', postal_code: p.postal,
          lat: +(lat + (rand() - 0.5) * 0.08).toFixed(6), lng: +(lng + (rand() - 0.5) * 0.12).toFixed(6), property_type: p.type,
          beds: int(SHAPE[p.type].beds), baths: int(SHAPE[p.type].baths), sqft: round(pick(SHAPE[p.type].sqft), 10), year_built: int([1912, 2019]),
          v_low: round(mid * 0.95), v_mid: mid, v_high: round(mid * 1.05), v_as_of: day(-3), v_prev_mid: prevMid, v_prev_as_of: day(-95), comps: int([5, 14]),
          l_key: listed ? `DEMO-${i}-${randomBytes(2).toString('hex')}` : null,
          l_status: p.kind === 'sold' ? 'sold' : p.kind === 'expired' ? 'expired' : 'active',
          l_list_price: listed ? round(mid * 1.02, 10_000) : null, l_sold_price: p.kind === 'sold' ? round(mid * 1.01, 5_000) : null,
          l_list_date: p.kind === 'expired' ? day(-120) : p.kind === 'sold' ? day(-28) : day(-3),
          l_brokerage: listed ? 'Northgate Realty Ltd., Brokerage' : null,
        };
      }).filter((x, i) => !(PEOPLE[i]!.kind === 'duplicate' && i !== PEOPLE.findIndex((p) => p.kind === 'duplicate')));
      const made = (await tx.query<{ idx: number; property_id: string; listing_id: string | null }>('select * from demo_add_homes($1)', [JSON.stringify(homes)])).rows;
      const byIdx = new Map(made.map((m) => [m.idx, m]));

      // 4b. Recent sales around each client's home, so valuations have comparables (demo-only, removed with the demo).
      const sales = homes.flatMap((h) => Array.from({ length: int([5, 8]) }, (_, j) => {
        const shape = SHAPE[h.property_type];
        const sqft = h.sqft ? round(h.sqft * (0.85 + rand() * 0.3), 10) : round(pick(shape.sqft), 10);
        const months = int([1, 14]);
        const price = round(h.v_mid * (sqft / (h.sqft || sqft)) * (0.93 + rand() * 0.12) * (1 - months * 0.002), 1_000);
        return {
          key: `DEMO-S-${h.i}-${j}-${randomBytes(2).toString('hex')}`, street_number: String(int([10, 480])), street_name: pick2(STREETS[h.city] ?? STREETS.Toronto!, rand),
          unit: h.property_type === 'condo_apt' ? String(int([201, 2408])) : null, city: h.city, postal_code: h.postal_code, property_type: h.property_type,
          beds: Math.max(1, (h.beds ?? 3) + (rand() < 0.25 ? 1 : rand() < 0.2 ? -1 : 0)), baths: Math.max(1, (h.baths ?? 2) + (rand() < 0.2 ? 1 : 0)), sqft,
          sold_price: price, list_price: round(price * (0.97 + rand() * 0.06), 1_000), closing_date: day(-months * 30 - int([0, 20])),
          lat: +(h.lat + (rand() - 0.5) * 0.007).toFixed(6), lng: +(h.lng + (rand() - 0.5) * 0.01).toFixed(6),
        };
      }));
      await tx.query('select demo_add_sales($1)', [JSON.stringify(sales)]);
      const dupIdx = PEOPLE.findIndex((p) => p.kind === 'duplicate');

      // 5. People and everything about them.
      let homeowner = 0, mobile = 101;
      for (const [i, p] of PEOPLE.entries()) {
        const home = byIdx.get(p.kind === 'duplicate' ? dupIdx : i)!;
        const hv = homes.find((x) => x.i === (p.kind === 'duplicate' ? dupIdx : i))!;
        const phone = p.kind === 'duplicate' ? '+14165550199' : `+1416555${String(mobile++).padStart(4, '0')}`;
        const created = day(-int([200, 900]));
        const c = (await tx.query<{ id: string }>(
          `insert into contacts (org_id, assigned_user_id, first_name, last_name, email, mobile_e164, source, created_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
          [orgId, user.id, p.first, p.last, p.kind === 'duplicate' && p.first === 'Becky' ? null : emailFor(p), phone, i % 4 === 0 ? 'crm' : 'csv', created])).rows[0]!;
        await addLife(tx, { orgId, userId: user.id, contactId: c.id, p, propertyId: home.property_id, listingId: home.listing_id, mid: hv.v_mid, rand, int, pick,
          homeownerUserId: p.kind === 'approval' ? homeownerIds[homeowner++]! : null });
      }

      // 6. Teammates' books (simple, so the brokerage console has more than one agent).
      for (const t of team) {
        for (const [first, last] of t.people) {
          await tx.query(`insert into contacts (org_id, assigned_user_id, first_name, last_name, email, source) values ($1,$2,$3,$4,$5,'csv')`,
            [orgId, t.id, first, last, `${first}.${last}.${t.last}@example.com`.toLowerCase()]);
        }
      }

      // 7. Mail campaigns.
      await tx.query(
        `insert into print_campaigns (org_id, user_id, kind, streets, pieces, qr_token, scans, signups, created_at) values
         ($1,$2,'postcard', array['Heathdale Rd','Bellwoods Ave','Jerome St'], 180, $3, 23, 7, now() - interval '34 days'),
         ($1,$2,'door_hanger', array['Glebeholme Blvd','Elmer Ave'], 120, $4, 9, 2, now() - interval '9 days')`,
        [orgId, user.id, 'demo-' + randomBytes(8).toString('hex'), 'demo-' + randomBytes(8).toString('hex')]);

      await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'demo.created',$3)`, [orgId, staffUserId, JSON.stringify({ email })]);
    });
  } catch (e) {
    await removeDemo().catch(() => {});
    throw e;
  }
  return (await getDemo())!;
}

function emailFor(p: Person) { return `${p.first}.${p.last}`.toLowerCase().replace(/[^a-z.]/g, '') + '@example.com'; }

interface Life {
  orgId: string; userId: string; contactId: string; p: Person; propertyId: string; listingId: string | null; mid: number; homeownerUserId: string | null;
  rand: () => number; int: (r: readonly [number, number]) => number; pick: (r: readonly [number, number]) => number;
}

/** One client's history: purchase, mortgage, equity, consent, phone rules, messages, notes, events, score. */
async function addLife(tx: Tx, L: Life) {
  const { orgId, userId, contactId: c, p, int } = L;
  const k = p.kind;
  // Bought 2–9 years ago (consent_soon: ~22.5 months ago, so the 2-year CASL window closes within 60 days).
  const yearsOwned = k === 'consent_soon' ? 1.88 + L.rand() * 0.05 : k === 'renewal' ? 4.6 + L.rand() * 0.3 : 2 + L.rand() * 7;
  const closing = day(-Math.round(yearsOwned * 365));
  const price = round(L.mid / Math.pow(1.045, yearsOwned) * (0.92 + L.rand() * 0.06));
  const own = (await tx.query<{ id: string }>(
    `insert into ownerships (org_id, contact_id, property_id, closing_date, purchase_price, side, closing_date_source,
                              purchase_price_source, resolution_source, resolution_confidence)
     values ($1,$2,$3,$4,$5,'buyer','demo','demo','agent','high') returning id`,
    [orgId, c, L.propertyId, closing, price])).rows[0]!.id;

  // Mortgage: 5-year terms from closing; renewal people renew in 1–5 months.
  const renewIn = k === 'renewal' ? int([1, 5]) : Math.max(7, Math.round((5 - (yearsOwned % 5)) * 12));
  const renewal = monthStart(renewIn);
  await tx.query(
    `insert into mortgage_profiles (ownership_id, org_id, renewal_month, window_start, window_end, confidence, source, term_months, model_version)
     values ($1,$2,$3,($3::date - interval '2 months')::date,($3::date + interval '2 months')::date,$4,'estimated',60,'demo-1')`,
    [own, orgId, renewal, k === 'renewal' ? 'medium' : 'low']);

  const balance = Math.max(0, balanceAfter(price * 0.8, 0.049, yearsOwned));
  const eqMid = L.mid - balance;
  await tx.query(
    `insert into equity_estimates (ownership_id, org_id, as_of, balance_low, balance_mid, balance_high, equity_low, equity_mid, equity_high, confidence, assumptions)
     values ($1,$2,current_date,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [own, orgId, round(balance * 0.93), round(balance), round(balance * 1.07), round(eqMid - L.mid * 0.06), round(eqMid), round(eqMid + L.mid * 0.06),
     k === 'renewal' ? 'medium' : 'low', JSON.stringify({ demo: true, downPayment: 0.2, rate: 0.049, amortizationYears: 25 })]);

  // CASL: recent buyers have implied consent from the deal (2 years); others said yes to emails; some have nothing.
  const noConsent = k === 'recover_call' || k === 'recover_mail';
  if (!noConsent) {
    const express = k !== 'consent_soon' && L.rand() < 0.8;
    await tx.query(
      `insert into consents (org_id, contact_id, channel, basis, basis_date, evidence) values ($1,$2,'all',$3,$4,$5)`,
      [orgId, c, express ? 'express' : 'implied_ebr_transaction', express ? day(-int([60, 600])) : closing,
       JSON.stringify(express ? { source: 'portal_signup', demo: true } : { source: 'closing', demo: true, purchase_price: price })]);
  } else if (k === 'recover_mail') {
    // Bought long ago, never said yes: the 2-year window is long gone.
    await tx.query(`insert into consents (org_id, contact_id, channel, basis, basis_date, evidence) values ($1,$2,'all','implied_ebr_transaction',$3,$4)`,
      [orgId, c, day(-int([1500, 2600])), JSON.stringify({ source: 'closing', demo: true })]);
  }
  if (k === 'withdrew') {
    await tx.query(`insert into consent_withdrawals (org_id, contact_id, channel, requested_at, effective_by, applied_at, source) values ($1,$2,'email',now() - interval '12 days',current_date,now() - interval '12 days','link')`, [orgId, c]);
  }

  // Phone: some exempt (recent dealings), most checked against the National DNCL, a few blocked.
  const callStatus = k === 'dnc' ? 'blocked' : k === 'recover_mail' ? 'blocked' : L.rand() < 0.35 ? 'exempt' : 'check_national_dncl';
  await tx.query(
    `insert into call_permissions (contact_id, org_id, on_internal_dnc, computed_status, exempt_until, national_dncl_checked_at, national_dncl_listed)
     values ($1,$2,$3,$4,$5, now() - interval '6 days', $6)`,
    [c, orgId, k === 'dnc', callStatus, callStatus === 'exempt' ? day(int([60, 400])) : null, k === 'recover_mail']);

  // Messages: a monthly home report (tracked, so opens count), and how each client engages with them.
  //  - heating: came back to their home page and opened recently (value_up clients, and Samuel)
  //  - quiet: got 3 reports in 90 days and never opened one (Kevin, Nadia)
  //  - everyone else opens most months
  const heating = k === 'value_up' || p.first === 'Samuel';
  const quiet = p.first === 'Kevin' || p.first === 'Nadia';
  const reports = noConsent ? 0 : quiet ? 3 : int([1, 4]);
  for (let r = 0; r < reports; r++) {
    const ago = 12 + r * 30;
    const opened = !quiet && (heating || L.rand() < 0.7);
    const m = (await tx.query<{ id: string }>(
      `insert into messages (org_id, contact_id, channel, direction, author, body, status, created_at, user_id, provider_message_id, opened_at, open_count)
       values ($1,$2,'email','outbound','system',$3,'delivered', now() - make_interval(days => $4), $5, $6,
               case when $7 then now() - make_interval(days => $4) + interval '5 hours' end, case when $7 then 1 else 0 end) returning id`,
      [orgId, c, `Your ${p.street.replace(/^\d+\s/, '')} home report: likely worth about $${Math.round(L.mid * (0.97 + r * 0.01) / 1000)}K`, ago, userId,
       `demo-${crypto.randomUUID()}`, opened])).rows[0]!.id;
    if (opened && ago <= 60) {
      await tx.query(`insert into events (org_id, contact_id, type, props, occurred_at) values ($1,$2,'email_open',$3, now() - make_interval(days => $4) + interval '5 hours')`,
        [orgId, c, JSON.stringify({ message_id: m, demo: true }), ago]);
    }
  }
  // Heating up: came back to their home page twice and opened again this week.
  if (heating) {
    for (const [type, days, page] of [['portal_view', 2, '/home'], ['portal_view', 6, '/home/search'], ['email_open', 3, null]] as const) {
      await tx.query(`insert into events (org_id, contact_id, type, props, occurred_at) values ($1,$2,$3,$4, now() - make_interval(days => $5))`,
        [orgId, c, type, JSON.stringify(page ? { page, demo: true } : { demo: true }), days]);
    }
  }
  if (k === 'reply' && p.reply) {
    await tx.query(`insert into messages (org_id, contact_id, channel, direction, author, body, status, created_at) values ($1,$2,$3,'inbound','homeowner',$4,'received', now() - make_interval(hours => $5))`,
      [orgId, c, p.last === 'Tremblay' ? 'sms' : 'email', p.reply, int([2, 30])]);
  }
  if (k === 'steady' && !quiet && L.rand() < 0.5) {
    await tx.query(`insert into messages (org_id, contact_id, channel, direction, author, body, status, created_at, handled_at) values ($1,$2,'email','inbound','homeowner',$3,'received', now() - interval '40 days', now() - interval '39 days')`,
      [orgId, c, 'Thanks Maya, always nice to see these.']);
  }

  // Notes and follow-ups.
  if (k === 'follow_up') {
    await tx.query(`insert into contact_notes (org_id, contact_id, user_id, kind, outcome, body, follow_up_on, created_at) values ($1,$2,$3,'call','later',$4,$5, now() - interval '7 days')`,
      [orgId, c, userId, p.first === 'Tom' ? 'Thinking about a bigger place once the baby arrives. Call back next week.' : 'Kids starting university in the fall, might downsize. Wants a call after the long weekend.',
       p.first === 'Tom' ? day(0) : day(-1)]);
  }
  if (k === 'steady' || k === 'value_up') {
    await tx.query(`insert into contact_notes (org_id, contact_id, user_id, kind, outcome, body, created_at) values ($1,$2,$3,'call','great',$4, now() - make_interval(days => $5))`,
      [orgId, c, userId, 'Caught up. Happy where they are for now; send the spring market update.', int([30, 160])]);
  }
  if (k === 'dnc') {
    await tx.query(`insert into contact_notes (org_id, contact_id, user_id, kind, outcome, body, created_at) values ($1,$2,$3,'call','not_interested','Asked not to be called. Email is fine.', now() - interval '20 days')`, [orgId, c, userId]);
  }

  // Board events on their home.
  if (L.listingId) {
    const type = k === 'sold' ? 'sold' : k === 'expired' ? 'expired' : 'listed';
    const ago = k === 'sold' ? 4 : k === 'expired' ? 3 : int([1, 5]);
    await tx.query(`insert into listing_events (org_id, contact_id, listing_id, type, event_date, by_own_brokerage, priority, created_at) values ($1,$2,$3,$4,$5,false,'high', now() - make_interval(days => $6))`,
      [orgId, c, L.listingId, type, day(-ago), ago]);
    if (k === 'sold') {
      await tx.query(`insert into home_sold_events (org_id, contact_id, listing_key, sold_price, sold_on) values ($1,$2,$3,$4,$5)`,
        [orgId, c, 'DEMO-SOLD', round(L.mid * 1.01, 5000), day(-4)]);
    }
  }

  // A homeowner who signed up on the agent's page and is waiting for approval.
  if (L.homeownerUserId) {
    await tx.query(`insert into homeowner_accounts (org_id, user_id, contact_id, agent_user_id, status, vow_terms_accepted_at, created_at) values ($1,$2,$3,$4,'pending', now() - interval '1 day', now() - make_interval(hours => $5))`,
      [orgId, L.homeownerUserId, c, userId, int([3, 40])]);
  }

  // Likelihood-to-move score with plain reasons.
  const reasons = ({ reply: ['Replied to their report'], listed_other: ['Home listed with another brokerage'], expired: ['Listing expired'], sold: ['Home sold'],
    follow_up: ['Asked you to call back'], renewal: [`Mortgage renews in ${renewIn} months`], value_up: ['Home value up more than 7%'],
    consent_soon: ['Bought about 2 years ago'] } as Partial<Record<Kind, string[]>>)[k] ?? ['Owned for a while'];
  const score = { reply: 82, listed_other: 91, expired: 77, sold: 88, follow_up: 70, renewal: 74, value_up: 63, consent_soon: 52 }[k as string] ?? int([18, 45]);
  await tx.query(`insert into scores (org_id, contact_id, model_version, score, probability_12m, reasons) values ($1,$2,'demo-1',$3,$4,$5)`,
    [orgId, c, score, (score / 100 * 0.6).toFixed(4), JSON.stringify(reasons)]);
}

export async function removeDemo(): Promise<void> {
  const w = (await getPool().query<{ org_id: string | null; user_id: string | null; extra_user_ids: string[] }>(
    'select org_id, user_id, extra_user_ids from demo_workspace where id = 1')).rows[0];
  if (!w) return;
  if (w.org_id) {
    // Rows that point at contacts without cascading (messages, listing_events) go first, then the org cascades the rest.
    await withOrg(w.org_id, async (tx) => {
      await tx.query('delete from listing_events where org_id = $1', [w.org_id]);
      await tx.query('delete from events where org_id = $1', [w.org_id]); // events has no FK to organizations
      await tx.query('delete from messages where org_id = $1', [w.org_id]);
      await tx.query('delete from homeowner_accounts where org_id = $1', [w.org_id]);
    });
    await getPool().query('delete from organizations where id = $1 and is_demo', [w.org_id]);
  }
  // After the org (and so its ownerships) is gone, the demo's homes, values and listings can go too.
  await getPool().query('select demo_drop_homes()');
  if (w.extra_user_ids.length) await getPool().query('delete from users where id = any($1::uuid[])', [w.extra_user_ids]);
  if (w.user_id) {
    const ctx = await auth.$context;
    await ctx.internalAdapter.deleteUser(w.user_id).catch(() => {});
    await getPool().query('delete from users where id = $1', [w.user_id]);
  }
  await getPool().query('delete from demo_workspace where id = 1');
}

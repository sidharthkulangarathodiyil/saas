/**
 * Person page: who they are and how to reach them, their home and value (as a range, with its basis), mortgage and
 * equity, what you're allowed to do (in plain words), a composer for the channels they allow, and their story.
 */
import { notFound } from 'next/navigation';
import { canAccessContact, cemPermission, toISODate, homeInsights, nextYearly, type ConsentEvent, type WithdrawalEvent } from '@keyline/core';
import { HomeProfile, type HomeProfileData } from '@/components/keyline/home-profile';
import { BirthdayForm } from './birthday';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { isContactUuid, loadContactAccess } from '@/lib/contact-access';
import { contactValuationHistory } from '@/lib/contact-valuation-history';
import { AfterCall } from './after-call';
import { Composer } from './composer';
import { ShieldCheck, History, Landmark, Mail, Phone, Sparkles, Calculator } from 'lucide-react';
import { Page } from '@/components/keyline/page';
import { Card, CardHeader, CardTitle, CardContent, CardRow } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MoneyRange, RangeBar, Reveal } from '@/components/keyline/motion';
import { Orb } from '@/components/keyline/orb';
import { InboxPassButton } from './inbox-pass/button';
import { HomeSoldSheet } from './home-sold';
import { pendingSold } from './home-sold-query';

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');
const k = (n: number) => '$' + (Math.round(n / 1000)).toLocaleString('en-CA') + 'K';
const phoneFmt = (e164: string) => e164.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');
const monthName = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export default async function PersonPage({ params, searchParams }: { params: Promise<{ contactId: string }>; searchParams: Promise<{ do?: string; valuation?: string }> }) {
  const { contactId } = await params;
  const { do: doAction, valuation: valuationId } = await searchParams;
  if (!isContactUuid(contactId)) notFound();
  const actor = await requireActor();

  const data = await withOrg(actor.orgId, async (tx) => {
    const access = await loadContactAccess(tx, actor, contactId, 'people.read', 'share');
    if (!access) return null;
    const canEdit = canAccessContact(actor, 'people.write', access);
    const canMessage = access.status === 'active' && canAccessContact(actor, 'message.send', access);
    const canReview = canAccessContact(actor, 'value.review', access);
    const book = access.ownerUserId ?? actor.userId;
    const c = await tx.query<{ first_name: string | null; last_name: string | null; email: string | null; mobile_e164: string | null; phone_e164: string | null; birthday: string | null }>(
      'select first_name, last_name, email::text, mobile_e164, phone_e164, birthday::text from contacts where id = $1 and org_id = $2', [contactId, actor.orgId]);
    if (!c.rows[0]) return null;
    const home = await tx.query<{ address_line: string; unit: string | null; city: string; property_type: string | null; beds: number | null; baths: string | null; sqft: number | null;
      low: string | null; mid: string | null; high: string | null; as_of: string | null; comps: number | null; closing_date: string | null; purchase_price: string | null;
      renewal_month: string | null; renewal_conf: string | null; renewal_source: string | null;
      eq_low: string | null; eq_high: string | null; bal_low: string | null; bal_high: string | null; eq_conf: string | null;
      property_id: string; lat: number | null; lng: number | null; eq_mid: string | null; postal_code: string | null }>(
      `select p.address_line, p.unit, p.city, p.property_type, p.beds, p.baths, p.sqft,
              v.low, v.mid, v.high, v.as_of::text, (v.inputs->>'compsUsed')::int as comps,
              case when safe.closing then o.closing_date end::text as closing_date,
              case when safe.purchase then o.purchase_price end as purchase_price,
              case when mp.source = 'confirmed' or safe.closing then mp.renewal_month end::text as renewal_month,
              mp.confidence::text as renewal_conf, mp.source::text as renewal_source,
              e.equity_low as eq_low, e.equity_high as eq_high, e.balance_low as bal_low, e.balance_high as bal_high, e.confidence::text as eq_conf,
              p.id as property_id, p.latitude::float8 as lat, p.longitude::float8 as lng, e.equity_mid as eq_mid, p.postal_code
       from ownerships o join properties p on p.id = o.property_id join organizations org on org.id = o.org_id
       cross join lateral (
         select o.closing_date_source = 'agent_provided' or (o.closing_date_source = 'demo' and org.is_demo) as closing,
                o.purchase_price_source = 'agent_provided' or (o.purchase_price_source = 'demo' and org.is_demo) as purchase
       ) safe
       left join lateral (select * from valuations where property_id = p.id order by as_of desc, created_at desc limit 1) v on true
       left join mortgage_profiles mp on mp.ownership_id = o.id
       left join lateral (select * from equity_estimates where ownership_id = o.id order by as_of desc limit 1) e on safe.closing and safe.purchase
       where o.contact_id = $1 and o.ended_at is null order by o.created_at limit 1`, [contactId]);
    const perm = await tx.query<{ consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null; call_status: string | null; internal_dnc: boolean | null }>(
      `select (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect)) from consents where contact_id = $1) as consents,
              (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text)) from consent_withdrawals where contact_id = $1) as withdrawals,
              (select computed_status::text from call_permissions where contact_id = $1) as call_status,
              (select on_internal_dnc from call_permissions where contact_id = $1) as internal_dnc`, [contactId]);
    const score = await tx.query<{ score: number | null; reasons: string[] | null }>(
      `select score, reasons from scores where contact_id = $1 order by computed_at desc limit 1`, [contactId]);
    const reply = await tx.query<{ body: string | null; channel: 'email' | 'sms'; created_at: Date }>(
      `select body, channel::text as channel, created_at from messages where contact_id = $1 and direction = 'inbound' and handled_at is null order by created_at desc limit 1`, [contactId]);
    const story = await tx.query<{ at: string; kind: string; text: string; detail: string | null }>(
      `select * from (
         select created_at::text as at, 'note' as kind,
           case outcome when 'great' then 'Call: went well' when 'later' then 'Call: call back later'
             when 'no_answer' then 'Call: no answer' when 'not_interested' then 'Call: asked not to be called' else 'Note' end
           || case when follow_up_on is not null then ' · follow up ' || to_char(follow_up_on, 'Mon DD') else '' end as text, body as detail
           from contact_notes where contact_id = $1
         union all
         select created_at::text, 'home', 'Home ' || replace(type, '_', ' ') || case when by_own_brokerage then ' (your brokerage)' else ' with another brokerage' end, null
           from listing_events where contact_id = $1
         union all
         select created_at::text, 'message',
           case when direction = 'inbound' then 'They replied by ' || case channel when 'sms' then 'text' else channel::text end
                when author = 'system' then 'Home report emailed'
                else 'You sent ' || case channel when 'sms' then 'a text' else 'an email' end
                     || case status when 'demo' then ' (demo)' when 'not_configured' then ' (not delivered: sending not connected)' else '' end end,
           left(body, 280)
           from messages where contact_id = $1
       ) s order by at desc limit 40`, [contactId]);
    const hm = home.rows[0];
    // One sold-data gate: approved VOW entitlement, or sales explicitly scoped to the demo workspace.
    const sold = hm?.lat != null && hm.lng != null ? (await tx.query<{ address: string; price: string; date: string; distance: number; beds: number | null }>(
      `select concat_ws(' ', l.street_number, l.street_name) as address, l.sold_price as price, l.closing_date::text as date,
              round(st_distance(geography(st_makepoint(l.longitude, l.latitude)), geography(st_makepoint($2::numeric, $1::numeric))))::int as distance, l.beds
       from comparable_sales($4::uuid, $5::uuid, $1::numeric, $2::numeric, 2, 12) l
       where l.latitude is not null and l.longitude is not null
         and st_dwithin(geography(st_makepoint(l.longitude, l.latitude)), geography(st_makepoint($2::numeric, $1::numeric)), 2000)
         and ($3::text is null or l.property_type::text = $3)
       order by distance, l.closing_date desc, l.id limit 4`, [hm.lat, hm.lng, hm.property_type, actor.orgId, actor.role === 'assistant' ? book : actor.userId])).rows : [];
    const history = hm ? await contactValuationHistory(tx, hm.property_id) : [];
    const eng = (await tx.query<{ opens30: number; last_days: number | null }>(
      `select count(*) filter (where type in ('email_open','portal_view') and occurred_at > now() - interval '30 days')::int as opens30,
              extract(day from now() - max(occurred_at) filter (where type in ('email_open','portal_view')))::int as last_days
       from events where contact_id = $1`, [contactId])).rows[0]!;
    const val = canMessage && canReview && isContactUuid(valuationId)
      ? (await tx.query<{ address_line: string; low: string; mid: string; high: string; n: number }>(
        `select address_line, low, mid, high,
                (select count(*) from jsonb_array_elements(comps) e where (e->>'selected')::boolean and (e->>'counted')::boolean)::int as n
         from valuation_reports where id = $1 and contact_id = $2 and org_id = $3 and user_id = $4 and mid is not null`,
        [valuationId, contactId, actor.orgId, book])).rows[0] : undefined;
    const agent = canEdit ? (await tx.query<{ n: string | null }>('select full_name as n from users where id = $1', [book])).rows[0]?.n ?? '' : '';
    return { c: c.rows[0], home: hm, nearby: sold, history, eng, perm: perm.rows[0]!, score: score.rows[0], reply: reply.rows[0], story: story.rows, val, agent, access, canEdit, canMessage, canReview, sold: canEdit ? await pendingSold(tx, contactId) : null };
  });
  if (!data) notFound();

  const first = data.c.first_name ?? 'them';
  const name = [data.c.first_name, data.c.last_name].filter(Boolean).join(' ') || 'Someone';
  const today = toISODate(new Date());
  const email = cemPermission(data.perm.consents ?? [], data.perm.withdrawals ?? [], 'email', today);
  const sms = cemPermission(data.perm.consents ?? [], data.perm.withdrawals ?? [], 'sms', today);
  const callBlocked = data.access.status !== 'active' || !!data.perm.internal_dnc || data.perm.call_status === 'blocked';
  const h = data.home;
  const phone = data.c.mobile_e164 ?? data.c.phone_e164;
  const profile: HomeProfileData | null = h ? {
    firstName: first, address: `${h.unit ? `${h.unit}-` : ''}${h.address_line}`, city: h.city,
    details: [h.property_type?.replace('_apt', '').replace('_', ' '), h.beds && `${h.beds} bd`, h.baths && `${Number(h.baths)} ba`, h.sqft && `${h.sqft.toLocaleString('en-CA')} sq ft`].filter(Boolean).join(' · '),
    low: h.low ? Number(h.low) : null, mid: h.mid ? Number(h.mid) : null, high: h.high ? Number(h.high) : null, asOf: h.as_of, comps: h.comps,
    purchasePrice: h.purchase_price ? Number(h.purchase_price) : null, closingDate: h.closing_date,
    equityMid: h.eq_mid ? Number(h.eq_mid) : null,
    anniversary: h.closing_date ? nextYearly(h.closing_date, today) : null,
    birthday: data.c.birthday ? nextYearly(data.c.birthday, today) : null,
    insights: homeInsights({ firstName: first, purchasePrice: h.purchase_price ? Number(h.purchase_price) : null, closingDate: h.closing_date,
      valueMid: h.mid ? Number(h.mid) : null, equityMid: h.eq_mid ? Number(h.eq_mid) : null, renewalMonth: h.renewal_month,
      nearbySold: data.nearby.map((n) => ({ price: Number(n.price), date: n.date, distanceM: n.distance })), opensLast30: data.eng.opens30, lastOpenedDaysAgo: data.eng.last_days }, today),
    sold: data.nearby.map((n) => ({ address: n.address, price: Number(n.price), date: n.date, distance: n.distance, beds: n.beds })),
    history: data.history.map((x) => ({ date: x.date, mid: Number(x.mid) })), opens30: data.eng.opens30,
  } : null;
  const scoreTone = (data.score?.score ?? 0) >= 70 ? 'success' : (data.score?.score ?? 0) >= 45 ? 'warning' : 'neutral';

  // Share the valuation summary without copying board records into a message draft.
  const { val } = data;
  const kv = (n: string) => `$${Math.round(Number(n) / 1000).toLocaleString('en-CA')}K`;
  const draft = val ? {
    subject: `What ${val.address_line} is worth today`,
    body: `Hi ${data.c.first_name ?? 'there'},\n\nI put together a fresh estimate for ${val.address_line}. ${val.n ? `Based on ${val.n} recent sales nearby, I'd` : "I'd"} put it at about ${kv(val.mid)}, likely between ${kv(val.low)} and ${kv(val.high)}.\n\nHappy to walk you through the estimate or talk about what it means for your plans. Just reply here.`,
  } : null;

  return (
    <Page title={name} width="lg" back={{ href: "/people", label: "Clients" }}
      actions={data.canReview ? <a href={`/valuations/new?contact=${contactId}`} className="inline-flex h-10 items-center gap-2 rounded-md bg-card px-4 text-sm font-medium shadow-xs ring-1 ring-inset ring-border transition-colors hover:bg-muted"><Calculator className="size-4" />Prepare valuation</a> : undefined}>
      {data.sold ? <HomeSoldSheet eventId={data.sold.id} contactId={contactId} firstName={data.c.first_name ?? 'They'} /> : null}

      {/* Who, how to reach them, and how likely they are to move */}
      <div className="flex flex-wrap items-center gap-2 text-[15px]">
        {data.c.email ? <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-3 py-1.5 ring-1 ring-inset ring-border/60"><Mail className="size-4 text-violet" />{data.c.email}</span> : null}
        {phone ? <a href={callBlocked || !data.canEdit ? undefined : `tel:${phone}`} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-3 py-1.5 ring-1 ring-inset ring-border/60"><Phone className="size-4 text-violet" />{phoneFmt(phone)}</a> : null}
        {data.score?.score != null ? (
          <Badge tone={scoreTone}><Sparkles className="size-3.5" />{data.score.score >= 70 ? 'Likely to move' : data.score.score >= 45 ? 'Could move' : 'Settled'} · {(data.score.reasons ?? [])[0] ?? ''}</Badge>
        ) : null}
      </div>

      {profile ? <HomeProfile d={profile} /> : (
        <div className="flex items-center gap-4 rounded-xl bg-muted/50 p-6 ring-1 ring-inset ring-border/60"><Orb size={36} mood="thinking" />
          <div><div className="font-semibold">No verified home shown</div><p className="text-sm text-muted-foreground">Check whether this client needs an address or a match review.</p>
            <a className="mt-2 inline-block text-sm font-medium underline underline-offset-4" href={`/people/matching?focus=${contactId}#home-${contactId}`}>Check their home match</a></div></div>)}
      {data.canEdit ? <BirthdayForm contactId={contactId} value={data.c.birthday} firstName={first} /> : null}

      {data.canEdit ? <Composer contactId={contactId} firstName={first} agentFirst={data.agent.split(' ')[0] ?? ''}
        email={{ allowed: data.canMessage && email.allowed && !!data.c.email, reason: !data.canMessage ? 'This contact is not available for outreach.' : data.c.email ? email.reason : 'No email address on file.', to: data.c.email }}
        sms={{ allowed: data.canMessage && sms.allowed && !!data.c.mobile_e164, reason: !data.canMessage ? 'This contact is not available for outreach.' : data.c.mobile_e164 ? sms.reason : 'No mobile number on file.', to: data.c.mobile_e164 ? phoneFmt(data.c.mobile_e164) : null }}
        reply={data.reply ? { body: data.reply.body ?? '', channel: data.reply.channel, at: data.reply.created_at.toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) } : null}
        homeLine={h?.low && h.high ? `My latest estimate for your home is ${k(Number(h.low))} to ${k(Number(h.high))}.` : null}
        draft={draft}
        open={doAction === 'email' || doAction === 'reply' || !!data.reply || !!draft} /> : null}

      {data.canEdit ? <AfterCall contactId={contactId} firstName={first} phone={callBlocked ? null : phone} open={doAction === 'call'} /> : null}

      <div className="grid gap-4">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Landmark className="size-5 text-violet" />Mortgage and equity</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {h?.renewal_month ? (
              <div className="grid gap-0.5">
                <span className="text-sm text-muted-foreground">Mortgage likely renews</span>
                <span className="text-xl font-semibold">{monthName(h.renewal_month)}</span>
                <span className="text-[13px] text-muted-foreground">{h.renewal_source === 'confirmed' ? `Confirmed by ${first}` : `Estimated from when they bought (${h.renewal_conf} confidence). Ask ${first} to confirm.`}</span>
              </div>
            ) : <p className="m-0 text-[15px] text-muted-foreground">No renewal date yet. It appears once we know when they bought.</p>}
            {h?.eq_low && h.eq_high ? (
              <div className="grid gap-0.5">
                <span className="text-sm text-muted-foreground">Probably owns</span>
                <span className="text-xl font-semibold tabular-nums">{k(Number(h.eq_low))} to {k(Number(h.eq_high))}</span>
                <span className="text-[13px] text-muted-foreground">Mortgage left about {k(Number(h.bal_low))} to {k(Number(h.bal_high))}. A range, not an appraisal.</span>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {data.canEdit ? <Reveal><Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5 text-violet" />What you can do</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            <Badge tone={data.canMessage && email.allowed ? 'success' : 'danger'}>{data.canMessage && email.allowed ? 'Can email ✓' : "Can't email ✕"}{data.canMessage && email.allowed && email.expiresOn ? ` until ${email.expiresOn}` : ''}</Badge>
            <Badge tone={data.canMessage && sms.allowed ? 'success' : 'danger'}>{data.canMessage && sms.allowed ? 'Can text ✓' : "Can't text ✕"}</Badge>
            <Badge tone={callBlocked ? 'danger' : data.perm.call_status === 'exempt' ? 'success' : 'warning'}>
              {data.perm.internal_dnc ? "Don't call ✕ (asked)" : data.perm.call_status === 'exempt' ? 'Can call ✓' : data.perm.call_status === 'blocked' ? "Don't call ✕" : 'Can call after DNCL check'}
            </Badge>
          </div>
          <p className="m-0 text-[15px] text-muted-foreground">{data.canMessage ? email.reason : 'This contact is not available for outreach.'}</p>
          {data.canMessage ? <InboxPassButton contactId={contactId} firstName={first} /> : null}
        </CardContent>
      </Card></Reveal> : null}

      <Reveal><Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><History className="size-5 text-violet" />Story</CardTitle></CardHeader>
        <CardContent>
          {data.story.length ? data.story.map((s, i) => (
            <CardRow key={i} className="items-start justify-start gap-4">
              <span className="w-24 shrink-0 pt-0.5 text-sm text-muted-foreground">{new Date(s.at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              <span className="grid min-w-0 gap-0.5"><span className="font-medium">{s.text}</span>{s.detail ? <span className="whitespace-pre-wrap text-[15px] text-muted-foreground">{s.detail}</span> : null}</span>
            </CardRow>
          )) : <p className="text-muted-foreground">Nothing yet.</p>}
        </CardContent>
      </Card></Reveal>
    </Page>
  );
}

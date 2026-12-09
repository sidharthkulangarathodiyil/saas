/**
 * Person page: home and value (with its range and basis), permission in plain words, and their story.
 */
import { notFound } from 'next/navigation';
import { cemPermission, toISODate, type ConsentEvent, type WithdrawalEvent } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { AfterCall } from './after-call';
import { Home, ShieldCheck, History } from 'lucide-react';
import { Page } from '@/components/keyline/page';
import { Card, CardHeader, CardTitle, CardContent, CardRow } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MoneyRange, RangeBar, Reveal } from '@/components/keyline/motion';
import { Orb } from '@/components/keyline/orb';
import { InboxPassButton } from './inbox-pass/button';
import { HomeSoldSheet } from './home-sold';
import { pendingSold } from './home-sold-query';

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');

export default async function PersonPage({ params, searchParams }: { params: Promise<{ contactId: string }>; searchParams: Promise<{ do?: string }> }) {
  const { contactId } = await params;
  const { do: doAction } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(contactId)) notFound();
  const actor = await requireActor();

  const data = await withOrg(actor.orgId, async (tx) => {
    const c = await tx.query<{ first_name: string | null; last_name: string | null; email: string | null; mobile_e164: string | null }>(
      'select first_name, last_name, email, mobile_e164 from contacts where id = $1 and status <> $2', [contactId, 'deleted']);
    if (!c.rows[0]) return null;
    const home = await tx.query<{ address_line: string; unit: string | null; city: string; property_type: string | null; beds: number | null; baths: string | null; sqft: number | null;
      low: string | null; mid: string | null; high: string | null; as_of: string | null; method: string | null; comps: number | null; closing_date: string | null; purchase_price: string | null }>(
      `select p.address_line, p.unit, p.city, p.property_type, p.beds, p.baths, p.sqft,
              v.low, v.mid, v.high, v.as_of::text, v.method, (v.inputs->>'compsUsed')::int as comps,
              o.closing_date::text, o.purchase_price
       from ownerships o join properties p on p.id = o.property_id
       left join lateral (select * from valuations where property_id = p.id order by as_of desc, created_at desc limit 1) v on true
       where o.contact_id = $1 and o.ended_at is null order by o.created_at limit 1`, [contactId]);
    const perm = await tx.query<{ consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null; call_status: string | null; internal_dnc: boolean | null }>(
      `select (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect)) from consents where contact_id = $1) as consents,
              (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text)) from consent_withdrawals where contact_id = $1) as withdrawals,
              (select computed_status::text from call_permissions where contact_id = $1) as call_status,
              (select on_internal_dnc from call_permissions where contact_id = $1) as internal_dnc`, [contactId]);
    const story = await tx.query<{ at: string; text: string }>(
      `select * from (
         select created_at::text as at, case outcome when 'great' then 'Call: went well' when 'later' then 'Call: call back later'
           when 'no_answer' then 'Call: no answer' when 'not_interested' then 'Call: not interested' else 'Note' end
           || coalesce(' · ' || body, '') as text from contact_notes where contact_id = $1
         union all
         select created_at::text, 'Home ' || replace(type, '_', ' ') || case when by_own_brokerage then ' (your brokerage)' else '' end
           from listing_events where contact_id = $1
         union all
         select created_at::text, case direction when 'inbound' then 'They replied' else 'You sent a ' || channel::text end
           from messages where contact_id = $1
       ) s order by at desc limit 30`, [contactId]);
    return { c: c.rows[0], home: home.rows[0], perm: perm.rows[0]!, story: story.rows, sold: await pendingSold(tx, contactId) };
  });
  if (!data) notFound();

  const name = [data.c.first_name, data.c.last_name].filter(Boolean).join(' ') || 'Someone';
  const email = cemPermission(data.perm.consents ?? [], data.perm.withdrawals ?? [], 'email', toISODate(new Date()));
  const h = data.home;

  return (
    <Page title={name} back={{ href: '/today', label: 'Today' }}>
      {data.sold ? <HomeSoldSheet eventId={data.sold.id} firstName={data.c.first_name ?? 'They'} price={data.sold.sold_price} /> : null}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Home className="size-5 text-violet" />Home</CardTitle></CardHeader>
        <CardContent className="grid gap-2">
          {h ? (<>
            <div>{h.unit ? `${h.unit}-` : ''}{h.address_line}, {h.city}</div>
            <div className="text-[15px] text-muted-foreground">{[h.property_type?.replace('_apt', ''), h.beds && `${h.beds} bd`, h.baths && `${Number(h.baths)} ba`, h.sqft && `${h.sqft.toLocaleString('en-CA')} sq ft`].filter(Boolean).join(' · ')}</div>
            {h.mid && h.low && h.high ? (<>
              <MoneyRange low={Number(h.low)} high={Number(h.high)} className="mt-2 block text-[30px] font-semibold tracking-tight tabular-nums" />
              <RangeBar low={Number(h.low)} mid={Number(h.mid)} high={Number(h.high)} />
              <p className="text-[15px] text-muted-foreground">Most likely about {money(Number(h.mid))}. Based on {h.comps ?? 'several'} similar homes sold nearby, as of {h.as_of}.</p>
            </>) : <p className="text-[15px] text-muted-foreground">No value yet. We'll ask {data.c.first_name ?? 'them'} 3 quick questions to get one.</p>}
            {h.purchase_price && h.closing_date ? <p className="text-[15px] text-muted-foreground">Bought {h.closing_date.slice(0, 4)} for {money(Number(h.purchase_price))}</p> : null}
          </>) : <p className="flex items-center gap-3 text-muted-foreground"><Orb size={28} mood="thinking" />Finding their home…</p>}
        </CardContent>
      </Card>

      <Reveal><Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5 text-violet" />Permission</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            <Badge tone={email.allowed ? 'success' : 'danger'}>{email.allowed ? 'Can email ✓' : "Can't email ✕"}{email.allowed && email.expiresOn ? ` until ${email.expiresOn}` : ''}</Badge>
            <Badge tone={data.perm.internal_dnc || data.perm.call_status === 'blocked' ? 'danger' : data.perm.call_status === 'exempt' ? 'success' : 'warning'}>
              {data.perm.internal_dnc ? "Don't call ✕" : data.perm.call_status === 'exempt' ? 'Can call ✓' : data.perm.call_status === 'blocked' ? "Don't call ✕" : 'Check before calling'}
            </Badge>
          </div>
          <details><summary className="cursor-pointer text-[15px] font-medium text-violet">Why?</summary><p className="mt-1 text-[15px] text-muted-foreground">{email.reason}</p></details>
          <InboxPassButton contactId={contactId} firstName={data.c.first_name ?? 'them'} />
        </CardContent>
      </Card></Reveal>

      <AfterCall contactId={contactId} firstName={data.c.first_name ?? 'them'} phone={data.c.mobile_e164} open={doAction === 'call'} />

      <Reveal><Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><History className="size-5 text-violet" />Story</CardTitle></CardHeader>
        <CardContent>
          {data.story.length ? data.story.map((s, i) => (
            <CardRow key={i} className="justify-start gap-4"><span className="w-24 shrink-0 text-sm text-muted-foreground">{s.at.slice(0, 10)}</span><span>{s.text}</span></CardRow>
          )) : <p className="text-muted-foreground">Nothing yet.</p>}
        </CardContent>
      </Card></Reveal>
    </Page>
  );
}

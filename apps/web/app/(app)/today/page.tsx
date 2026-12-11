/**
 * Today: the whole book at a glance. Keyline keeps every client warm on autopilot (monthly home reports,
 * market alerts); this screen shows how that's going and the few people worth a personal touch, each with
 * one plain reason and the one action that's allowed. Permissions come from @keyline/core, never the UI.
 */
import {
  cemPermission, planToday, toISODate, withinCallingHours,
  type ConsentEvent, type TodayItem, type TodayKind, type TodayPerson, type WithdrawalEvent,
} from '@keyline/core';
import { getPool, withOrg } from '@keyline/db';
import {
  Phone, Mail, MessageCircle, ArrowUpRight, Flame, Sparkles,
  Home, CalendarClock, TrendingUp, Moon, BellRing, Send,
} from 'lucide-react';
import { requireActor } from '@/lib/session';
import { Stagger } from '@/components/keyline/motion';
import { Button } from '@/components/ui/button';
import { ActivityFeed } from '@/components/keyline/live-activity';
import { UpcomingDates, type UpcomingDate } from '@/components/keyline/upcoming-dates';
import { nextYearly } from '@keyline/core';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

interface Row {
  id: string; first_name: string | null; last_name: string | null;
  consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null;
  call_status: 'blocked' | 'exempt' | 'check_national_dncl' | null; dncl_listed: boolean | null;
  event_type: TodayPerson['homeEvent'] extends infer E ? (E extends { type: infer T } ? T : never) : never; event_age: number | null; event_own: boolean | null;
  reply_waiting: boolean; reply_text: string | null;
  renewal_months: number | null; value_change: string | null; follow_up_due: boolean; done_today: boolean;
  opens_14d: number; clicks_14d: number; portal_14d: number; days_since_engaged: number | null; sent_90d: number;
}

const KIND: Record<TodayKind, { label: string; icon: typeof Home; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'brand' }> = {
  reply: { label: 'Reply waiting', icon: MessageCircle, tone: 'brand' },
  listed: { label: 'Listed elsewhere', icon: Home, tone: 'danger' },
  off_market: { label: 'Off the market', icon: Home, tone: 'warning' },
  sold: { label: 'Home sold', icon: Home, tone: 'neutral' },
  follow_up: { label: 'Follow-up due', icon: BellRing, tone: 'warning' },
  renewal: { label: 'Renewal coming', icon: CalendarClock, tone: 'warning' },
  heating: { label: 'Heating up', icon: Flame, tone: 'success' },
  value: { label: 'Value changed', icon: TrendingUp, tone: 'neutral' },
  quiet: { label: 'Gone quiet', icon: Moon, tone: 'neutral' },
};

const FILTERS = [
  { key: 'all', label: 'All', kinds: null },
  { key: 'hot', label: 'Heating up', kinds: ['heating'] },
  { key: 'renewal', label: 'Renewals', kinds: ['renewal'] },
  { key: 'quiet', label: 'Gone quiet', kinds: ['quiet'] },
] as const satisfies readonly { key: string; label: string; kinds: readonly TodayKind[] | null }[];

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const fKey = (await searchParams).f;
  const filter = FILTERS.find((x) => x.key === fKey) ?? FILTERS[0];
  const actor = await requireActor();
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const today = toISODate(new Date());

  const { rows, dates } = await withOrg(actor.orgId, async (tx) => {
    const rows = (await tx.query<Row>(
      `with ev as (
         select contact_id,
           count(*) filter (where type = 'email_open'  and occurred_at > now() - interval '14 days')::int as opens_14d,
           count(*) filter (where type = 'email_click' and occurred_at > now() - interval '14 days')::int as clicks_14d,
           count(*) filter (where type = 'portal_view' and occurred_at > now() - interval '14 days')::int as portal_14d,
           max(occurred_at) as last_ev
         from events where type in ('email_open', 'email_click', 'portal_view') and occurred_at > now() - interval '1 year'
         group by contact_id),
       sent as (
         select contact_id, count(*)::int as sent_90d from messages
         where direction = 'outbound' and channel = 'email' and author = 'system' and provider_message_id is not null
           and created_at > now() - interval '90 days' group by contact_id),
       lastin as (select contact_id, max(created_at) as last_in from messages where direction = 'inbound' group by contact_id)
       select c.id, c.first_name, c.last_name,
         (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect))
            from consents where contact_id = c.id) as consents,
         (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text))
            from consent_withdrawals where contact_id = c.id) as withdrawals,
         cp.computed_status as call_status, cp.national_dncl_listed as dncl_listed,
         le.type as event_type, (current_date - le.event_date) as event_age, le.by_own_brokerage as event_own,
         rw.body is not null as reply_waiting, left(rw.body, 220) as reply_text,
         -- Months until their estimated mortgage renewal (current home only).
         (select (extract(year from age(mp.renewal_month, date_trunc('month', current_date))) * 12
                + extract(month from age(mp.renewal_month, date_trunc('month', current_date))))::int
            from ownerships o join mortgage_profiles mp on mp.ownership_id = o.id
            where o.contact_id = c.id and o.ended_at is null and mp.renewal_month >= date_trunc('month', current_date)
            order by mp.renewal_month limit 1) as renewal_months,
         -- Value change between the two latest valuations of their home.
         (select (v[1] / nullif(v[2], 0)) - 1 from (
            select array_agg(mid order by as_of desc) as v from (
              select va.mid, va.as_of from ownerships o join valuations va on va.property_id = o.property_id
              where o.contact_id = c.id and o.ended_at is null order by va.as_of desc limit 2) last2) x
            where array_length(v, 1) = 2) as value_change,
         -- A call-back the agent scheduled is due, and they haven't been reached since.
         exists (select 1 from contact_notes n where n.contact_id = c.id and n.follow_up_on <= current_date
                 and not exists (select 1 from contact_notes n2 where n2.contact_id = c.id and n2.created_at > n.created_at)) as follow_up_due,
         -- Already called, noted or messaged today: done for today.
         (exists (select 1 from contact_notes n where n.contact_id = c.id and n.created_at >= current_date)
          or exists (select 1 from messages m where m.contact_id = c.id and m.direction = 'outbound' and m.author = 'agent' and m.created_at >= current_date)) as done_today,
         coalesce(ev.opens_14d, 0) as opens_14d, coalesce(ev.clicks_14d, 0) as clicks_14d, coalesce(ev.portal_14d, 0) as portal_14d,
         (current_date - greatest(ev.last_ev, lastin.last_in)::date) as days_since_engaged,
         coalesce(sent.sent_90d, 0) as sent_90d
       from contacts c
       left join call_permissions cp on cp.contact_id = c.id
       left join lateral (select type, event_date, by_own_brokerage from listing_events e where e.contact_id = c.id
                          order by e.created_at desc limit 1) le on true
       left join lateral (select body from messages m where m.contact_id = c.id and m.direction = 'inbound' and m.handled_at is null
                          order by m.created_at desc limit 1) rw on true
       left join ev on ev.contact_id = c.id
       left join sent on sent.contact_id = c.id
       left join lastin on lastin.contact_id = c.id
       where c.status = 'active' and c.merged_into is null and c.assigned_user_id = $1
       limit 5000`, [book])).rows;

    // Birthdays and home anniversaries; the next 30 days are worked out below.
    const dates = (await tx.query<{ id: string; name: string; birthday: string | null; bought: string | null }>(
      `select c.id, concat_ws(' ', c.first_name, c.last_name) as name, c.birthday::text as birthday,
              (select o.closing_date::text from ownerships o where o.contact_id = c.id and o.ended_at is null and o.closing_date_source='agent_provided' and o.closing_date is not null order by o.closing_date desc limit 1) as bought
       from contacts c where c.assigned_user_id = $1 and c.status = 'active' and c.merged_into is null
         and (c.birthday is not null or exists (select 1 from ownerships o where o.contact_id = c.id and o.closing_date is not null))`, [book])).rows;
    return { rows, dates };
  });

  const now = new Date();
  const torontoNow = new Date(now.toLocaleString('en-US', { timeZone: 'America/Toronto' }));
  const inHours = withinCallingHours(torontoNow.getDay(), torontoNow.getHours() * 60 + torontoNow.getMinutes());

  const replyText = new Map<string, string>();
  const people: TodayPerson[] = rows.map((r) => {
    const name = [r.first_name, r.last_name].filter(Boolean).join(' ') || 'Someone';
    if (r.reply_text) replyText.set(r.id, r.reply_text);
    const canEmail = cemPermission(r.consents ?? [], r.withdrawals ?? [], 'email', today).allowed;
    const callOk = r.call_status === 'exempt' || (r.call_status === 'check_national_dncl' && r.dncl_listed === false);
    return {
      contactId: r.id, name, canEmail, canCall: callOk && inHours, replyWaiting: r.reply_waiting,
      reportOpens14d: r.opens_14d, clicks14d: r.clicks_14d, portalVisits14d: r.portal_14d,
      daysSinceEngaged: r.days_since_engaged, emailsSent90d: r.sent_90d,
      renewalMonths: r.renewal_months, valueChangePct: r.value_change === null ? null : Number(r.value_change),
      followUpDue: r.follow_up_due, doneToday: r.done_today && !r.reply_waiting,
      ...(r.event_type && r.event_age !== null ? { homeEvent: { type: r.event_type, ageDays: r.event_age, byOwnBrokerage: !!r.event_own } } : {}),
    };
  });
  const everyone = planToday(people, 1000).focus;
  const pool = filter.kinds ? everyone.filter((f) => (filter.kinds as readonly TodayKind[]).includes(f.kind)) : everyone;
  const limit = filter.kinds ? 25 : 8;
  const focus = pool.slice(0, limit);
  const moreWaiting = Math.max(0, pool.length - limit);
  const countFor = (kinds: readonly TodayKind[] | null) => kinds ? everyone.filter((f) => kinds.includes(f.kind)).length : everyone.length;
  const first = (n: string) => n.split(' ')[0];
  const me = (await getPool().query<{ n: string | null }>('select full_name as n from users where id = $1', [actor.userId])).rows[0]?.n ?? '';
  const hour = torontoNow.getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dateLine = torontoNow.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
  const actionLabel = (f: TodayItem) => f.action === 'reply' ? 'Reply' : f.action === 'call' ? `Call ${first(f.name)}` : `Email ${first(f.name)}`;
  const actionHref = (f: TodayItem) => `/contacts/${f.contactId}?do=${f.action}`;
  const ActionIcon = ({ a }: { a: string }) => a === 'reply' ? <MessageCircle className="size-4" /> : a === 'call' ? <Phone className="size-4" /> : <Mail className="size-4" />;

  const todayIso = torontoNow.toISOString().slice(0, 10);
  const upcoming: UpcomingDate[] = dates.flatMap((d) => {
    const out: UpcomingDate[] = [];
    if (d.birthday) { const n = nextYearly(d.birthday, todayIso); if (n.days <= 30) out.push({ contactId: d.id, name: d.name, kind: 'birthday', on: n.on, days: n.days, years: n.years }); }
    if (d.bought) { const n = nextYearly(d.bought, todayIso); if (n.days <= 30 && n.years >= 1) out.push({ contactId: d.id, name: d.name, kind: 'anniversary', on: n.on, days: n.days, years: n.years }); }
    return out;
  }).sort((a, b) => a.days - b.days).slice(0, 8);

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 md:px-6 md:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-[clamp(1.75rem,4vw,2.5rem)] font-semibold leading-tight tracking-tight">{greet}{me ? `, ${first(me)}` : ''}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{dateLine}</p></div>
        <Button asChild variant={rows.length ? 'secondary' : 'primary'}><a href="/people/reports"><Send aria-hidden="true"/>Home reports</a></Button>
      </header>

      {!rows.length && <section className="rounded-2xl bg-card p-6 shadow-card ring-1 ring-inset ring-border">
        <h2 className="text-xl font-semibold tracking-tight">Prepare your first home report</h2>
        <p className="mt-2 max-w-lg text-sm text-muted-foreground">Add your clients, review their home matches, then preview the report before enabling delivery.</p>
      </section>}

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* Signals */}
          <div id="signals" className="rounded-xl bg-card shadow-card">
            <div className="grid gap-3 border-b border-border px-5 py-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Follow-ups</h2>
                <span className="text-sm text-muted-foreground">{focus.length ? (moreWaiting ? `Top ${focus.length} · ${moreWaiting} more` : `${focus.length} ${focus.length === 1 ? 'person' : 'people'}`) : 'All caught up'}</span>
              </div>
              <nav aria-label="Filter signals" className="flex w-fit flex-wrap gap-x-4">
                {FILTERS.map((x) => {
                  const n = countFor(x.kinds);
                  return (
                    <a key={x.key} href={x.key === 'all' ? '/today#signals' : `/today?f=${x.key}#signals`} aria-current={x.key === filter.key ? 'page' : undefined}
                      className={cn('inline-flex items-center gap-1.5 border-b-2 py-1.5 text-sm font-medium transition-colors',
                        x.key === filter.key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
                      {x.label}<span className="text-xs tabular-nums text-muted-foreground">{n}</span>
                    </a>
                  );
                })}
              </nav>
            </div>
            {focus.length ? (
              <Stagger className="divide-y divide-border">
                {focus.map((f) => {
                  const k = KIND[f.kind];
                  const quote = f.kind === 'reply' ? replyText.get(f.contactId) : undefined;
                  return (
                    <div key={f.contactId} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                      <div className="grid min-w-0 gap-1.5">
                        <Badge tone={k.tone} className="w-fit"><k.icon className="size-3" />{k.label}</Badge>
                        <a href={`/contacts/${f.contactId}`} className="truncate font-medium hover:underline">{f.name}</a>
                        {quote
                          ? <p className="line-clamp-2 border-l-2 border-border pl-3 text-sm text-muted-foreground">&ldquo;{quote}&rdquo;</p>
                          : <p className="text-sm text-muted-foreground">{f.reason}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a href={actionHref(f)} className={cn('inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors',
                          f.kind === 'reply' ? 'bg-primary text-primary-foreground hover:bg-primary-hover' : 'bg-card shadow-xs ring-1 ring-inset ring-border hover:bg-muted')}>
                          <ActionIcon a={f.action} />{actionLabel(f)}</a>
                        <a href={`/contacts/${f.contactId}`} className="inline-flex h-9 items-center gap-1 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                          Profile<ArrowUpRight className="size-4" /></a>
                      </div>
                    </div>
                  );
                })}
              </Stagger>
            ) : (
              <div className="grid justify-items-center gap-2 px-6 py-12 text-center">
                <span className="grid size-11 place-items-center rounded-lg bg-muted"><Sparkles className="size-5" strokeWidth={1.75} /></span>
                <p className="font-medium">Nobody needs a personal touch right now</p>
                <p className="max-w-sm text-sm text-muted-foreground">Client replies and activity will appear here when there’s something to follow up on.</p>
              </div>
            )}
          </div>
        </div>

        <aside className="grid content-start gap-4">
          <ActivityFeed />
          <UpcomingDates items={upcoming} />
        </aside>
      </section>
    </main>
  );
}

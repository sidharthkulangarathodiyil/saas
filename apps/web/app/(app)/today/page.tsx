/**
 * Today: the whole book at a glance. Keyline keeps every client warm on autopilot (monthly home reports,
 * market alerts); this screen shows how that's going and the few people worth a personal touch, each with
 * one plain reason and the one action that's allowed. Permissions come from @keyline/core, never the UI.
 */
import {
  cemPermission, engagementSummary, planToday, toISODate, withinCallingHours,
  type ConsentEvent, type TodayItem, type TodayKind, type TodayPerson, type WithdrawalEvent,
} from '@keyline/core';
import { getPool, withOrg, reportCandidateJoins, verifiedReportMatch } from '@keyline/db';
import {
  Phone, Mail, MessageCircle, ArrowUpRight, MailCheck, MailOpen, Flame, Inbox, Upload, Printer, Sparkles,
  Home, CalendarClock, TrendingUp, Moon, BellRing, Send, PauseCircle, Link2,
} from 'lucide-react';
import { requireActor } from '@/lib/session';
import { Stagger, Count } from '@/components/keyline/motion';
import { CopyLink } from '@/components/keyline/copy-link';
import { GetStarted, type StartStep } from '@/components/keyline/get-started';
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

  const { rows, mail, auto, setup, dates } = await withOrg(actor.orgId, async (tx) => {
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

    // Emails Keyline sent for this agent in the last 30 days, and how many were opened.
    const mail = (await tx.query<{ sent: number; opened: number }>(
      `select count(*)::int as sent, count(*) filter (where m.opened_at is not null)::int as opened
       from messages m join contacts c on c.id = m.contact_id
       where m.direction = 'outbound' and m.channel = 'email' and m.author = 'system' and m.provider_message_id is not null
         and m.created_at > now() - interval '30 days' and c.assigned_user_id = $1`, [book])).rows[0]!;

    // Autopilot: report settings, sending health, and the agent's public link.
    const auto = (await tx.query<{ every_months: number | null; enabled: boolean; state: string | null; reason: string | null; sent_this_month: number; approvals: number; handle: string | null }>(
      `select a.every_months, coalesce(a.owners_home_report and a.enabled_at is not null,false) as enabled,h.state::text as state,h.reason,
         (select count(*)::int from reports_sent r join contacts c on c.id = r.contact_id
            where c.assigned_user_id = $1 and r.delivery_state='accepted' and r.message_id is not null and r.sent_at >= date_trunc('month', now())) as sent_this_month,
         (select count(*)::int from homeowner_accounts where status = 'pending' and agent_user_id = $1) as approvals,
         (select handle::text from memberships where user_id = $1 and org_id = $2 limit 1) as handle
       from (select 1) x
       left join auto_report_settings a on a.user_id = $1 and a.org_id = $2
       left join sending_health h on h.user_id = $1 and h.org_id = $2`, [book, actor.orgId])).rows[0]!;
    // First-run journey: what this agent has done so far.
    const setup = (await tx.query<{ contacts: number; matched: number; data_live: boolean; brand: boolean; reports_on: boolean; sent_any: boolean }>(
      `select (select count(*)::int from contacts where assigned_user_id = $1 and status = 'active') as contacts,
              (select count(*)::int from contacts c ${reportCandidateJoins} where c.assigned_user_id = $1 and c.status='active' and c.merged_into is null and ${verifiedReportMatch}) as matched,
              org_has_feed($2, 'dla', $1) as data_live,
              exists (select 1 from memberships m join organizations o on o.id = m.org_id where m.user_id = $1 and m.org_id = $2 and (m.email_color is not null or m.email_photo_url is not null or m.email_sign_off is not null or o.brand_color is not null)) as brand,
              exists (select 1 from auto_report_settings where user_id = $1 and org_id = $2 and enabled_at is not null and owners_home_report) as reports_on,
              exists (select 1 from reports_sent r join contacts c on c.id = r.contact_id where c.assigned_user_id = $1 and r.delivery_state='accepted' and r.message_id is not null) as sent_any`, [book, actor.orgId])).rows[0]!;
    // Birthdays and home anniversaries; the next 30 days are worked out below.
    const dates = (await tx.query<{ id: string; name: string; birthday: string | null; bought: string | null }>(
      `select c.id, concat_ws(' ', c.first_name, c.last_name) as name, c.birthday::text as birthday,
              (select o.closing_date::text from ownerships o where o.contact_id = c.id and o.ended_at is null and o.closing_date_source='agent_provided' and o.closing_date is not null order by o.closing_date desc limit 1) as bought
       from contacts c where c.assigned_user_id = $1 and c.status = 'active' and c.merged_into is null
         and (c.birthday is not null or exists (select 1 from ownerships o where o.contact_id = c.id and o.closing_date is not null))`, [book])).rows;
    return { rows, mail, auto, setup, dates };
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
  const sum = engagementSummary(people);
  const replies = people.filter((p) => p.replyWaiting).length;

  const first = (n: string) => n.split(' ')[0];
  const me = (await getPool().query<{ n: string | null }>('select full_name as n from users where id = $1', [actor.userId])).rows[0]?.n ?? '';
  const hour = torontoNow.getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dateLine = torontoNow.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
  const openRate = mail.sent ? Math.round((mail.opened / mail.sent) * 100) : null;

  const stats = [
    { label: 'Can get your emails', value: sum.enrolled, note: `of ${sum.total} clients`, icon: MailCheck, href: '/consent' },
    { label: 'Opened, last 30 days', value: openRate, suffix: '%', note: mail.sent ? `${mail.opened} of ${mail.sent} emails` : 'No emails sent yet', icon: MailOpen, href: '/people' },
    { label: 'Heating up', value: sum.heating, note: sum.heating ? 'Worth a personal touch' : 'Nobody yet', icon: Flame, href: '/today?f=hot#signals' },
    { label: 'Waiting on you', value: replies + auto.approvals, note: `${replies} ${replies === 1 ? 'reply' : 'replies'} · ${auto.approvals} to approve`, icon: Inbox, href: replies ? '/inbox' : '/approvals' },
  ];

  // Plain brief from the numbers above. Every figure is from this agent's own book.
  const brief: string[] = [];
  if (mail.sent) brief.push(`Keyline sent ${mail.sent} ${mail.sent === 1 ? 'email' : 'emails'} for you in the last 30 days and ${openRate}% were opened.`);
  else if (sum.enrolled) brief.push(`${sum.enrolled} ${sum.enrolled === 1 ? 'client is' : 'clients are'} set to get your monthly home report.`);
  const bits = [
    sum.heating && `${sum.heating} heating up`,
    sum.renewalsSoon && `${sum.renewalsSoon} ${sum.renewalsSoon === 1 ? 'renewal' : 'renewals'} in the next 4 months`,
    sum.quiet && `${sum.quiet} gone quiet`,
  ].filter(Boolean) as string[];
  if (bits.length) brief.push(`Right now: ${bits.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`);
  if (!brief.length) brief.push(sum.total ? 'Your book is quiet. Keyline keeps sending reports and will flag anyone who starts looking.' : 'Import your past clients and Keyline starts keeping them warm for you.');

  // Autopilot status.
  const every = auto.every_months ?? 1;
  const paused = !auto.enabled || auto.state === 'paused';
  const nextLabel = paused ? 'Paused' : `Per homeowner · every ${every * 30} days`;
  const base = (process.env.APP_BASE_URL ?? '').replace(/\/$/, '');
  const myLink = auto.handle && base ? `${base}/${auto.handle}` : null;

  const actionLabel = (f: TodayItem) => f.action === 'reply' ? 'Reply' : f.action === 'call' ? `Call ${first(f.name)}` : `Email ${first(f.name)}`;
  const actionHref = (f: TodayItem) => `/contacts/${f.contactId}?do=${f.action}`;
  const ActionIcon = ({ a }: { a: string }) => a === 'reply' ? <MessageCircle className="size-4" /> : a === 'call' ? <Phone className="size-4" /> : <Mail className="size-4" />;

  const todayIso = torontoNow.toISOString().slice(0, 10);
  const startSteps: StartStep[] = [
    { key: 'import', done: setup.contacts > 0, title: 'Bring in your past clients', line: 'Upload a CSV from your CRM or a spreadsheet.', href: '/people/import', cta: 'Import clients' },
    { key: 'match', done: setup.contacts > 0 && setup.matched === setup.contacts, title: 'Match their homes', line: setup.contacts ? `${setup.matched} of ${setup.contacts} homes verified.` : 'We find each client’s home and its history.', href: '/people/matching', cta: 'See matching' },
    { key: 'data', done: setup.data_live, title: 'Connect TREB data', line: 'Sign once in PropTx so values and nearby sales flow in.', href: '/me/data', cta: 'Connect' },
    { key: 'brand', done: setup.brand, title: 'Make the email yours', line: 'Your colour, photo and sign-off on every report.', href: '/me/email', cta: 'Design your email' },
    { key: 'reports', done: setup.reports_on, title: 'Turn on monthly reports', line: 'Enable reports for verified homes with estimates and channel consent.', href: '/consent', cta: 'Choose who receives them' },
    { key: 'first', done: setup.sent_any, title: 'First reports go out', line: 'Opens and visits then appear live on this screen.', href: '/me/email', cta: 'Preview a report' },
  ];
  const upcoming: UpcomingDate[] = dates.flatMap((d) => {
    const out: UpcomingDate[] = [];
    if (d.birthday) { const n = nextYearly(d.birthday, todayIso); if (n.days <= 30) out.push({ contactId: d.id, name: d.name, kind: 'birthday', on: n.on, days: n.days, years: n.years }); }
    if (d.bought) { const n = nextYearly(d.bought, todayIso); if (n.days <= 30 && n.years >= 1) out.push({ contactId: d.id, name: d.name, kind: 'anniversary', on: n.on, days: n.days, years: n.years }); }
    return out;
  }).sort((a, b) => a.days - b.days).slice(0, 8);

  return (
    <main className="kl-rise mx-auto grid max-w-6xl gap-6 px-4 py-6 md:px-6 md:py-8">
      {/* Greeting + whole-book numbers */}
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
        <header className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{greet}{me ? `, ${first(me)}` : ''}</h1>
          <p className="text-sm text-muted-foreground">{dateLine}</p>
        </header>
        <Stagger className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:w-[760px]">
          {stats.map((s) => (
            <a key={s.label} href={s.href} className="group grid gap-1 rounded-xl bg-card p-4 shadow-card transition-shadow hover:shadow-lift">
              <span className="flex items-center justify-between text-[13px] text-muted-foreground">{s.label}<s.icon className="size-4" strokeWidth={1.75} /></span>
              <span className="text-2xl font-semibold leading-tight tracking-tight">
                {s.value === null ? '—' : <><Count value={s.value} />{s.suffix ?? ''}</>}
              </span>
              <span className="truncate text-[13px] text-muted-foreground">{s.note}</span>
            </a>
          ))}
        </Stagger>
      </section>

      <GetStarted steps={startSteps} />

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-4">
          {/* Brief */}
          <div className="flex gap-3 rounded-xl bg-card p-5 shadow-card">
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted"><Sparkles className="size-4" strokeWidth={1.75} /></span>
            <div className="grid gap-1">
              <h2 className="font-semibold">Your book this week</h2>
              <p className="text-[15px] leading-relaxed text-muted-foreground">{brief.join(' ')}</p>
            </div>
          </div>

          {/* Signals */}
          <div id="signals" className="rounded-xl bg-card shadow-card">
            <div className="grid gap-3 border-b border-border px-5 py-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Client signals</h2>
                <span className="text-sm text-muted-foreground">{focus.length ? (moreWaiting ? `Top ${focus.length} · ${moreWaiting} more` : `${focus.length} ${focus.length === 1 ? 'person' : 'people'}`) : 'All caught up'}</span>
              </div>
              <nav aria-label="Filter signals" className="flex w-fit flex-wrap gap-1 rounded-lg bg-muted p-1">
                {FILTERS.map((x) => {
                  const n = countFor(x.kinds);
                  return (
                    <a key={x.key} href={x.key === 'all' ? '/today#signals' : `/today?f=${x.key}#signals`} aria-current={x.key === filter.key ? 'page' : undefined}
                      className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                        x.key === filter.key ? 'bg-card text-foreground shadow-card' : 'text-muted-foreground hover:text-foreground')}>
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
                <p className="max-w-sm text-sm text-muted-foreground">When a client replies, opens their report a few times, or their home changes, they&apos;ll show up here.</p>
              </div>
            )}
          </div>
        </div>

        <aside className="grid content-start gap-4">
          <ActivityFeed />
          <UpcomingDates items={upcoming} />
          {/* Autopilot */}
          <div className="grid gap-4 rounded-xl bg-card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Autopilot</h2>
              {paused ? <Badge tone="warning"><PauseCircle className="size-3" />Paused</Badge> : <Badge tone="success">On</Badge>}
            </div>
            <dl className="grid gap-3 text-sm">
              <div className="flex items-center justify-between gap-3"><dt className="text-muted-foreground">Home reports</dt><dd className="font-medium">{every === 1 ? 'Every month' : `Every ${every} months`}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-muted-foreground">Schedule</dt><dd className="font-medium">{nextLabel}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-muted-foreground">Will receive</dt><dd className="font-medium">{sum.enrolled} {sum.enrolled === 1 ? 'client' : 'clients'}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-muted-foreground">Sent this month</dt><dd className="font-medium">{auto.sent_this_month}</dd></div>
            </dl>
            {paused
              ? <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">Sending is paused to protect your email reputation{auto.reason ? ` (${auto.reason.replace(/_/g, ' ')})` : ''}.</p>
              : <p className="text-[13px] text-muted-foreground">Each client gets their home value, equity and what sold nearby. Plus instant alerts for homes they&apos;re watching.</p>}
            <a href="/consent" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-card text-sm font-medium shadow-xs ring-1 ring-inset ring-border transition-colors hover:bg-muted">
              <Send className="size-4" />Who receives them</a>
          </div>

          {/* Grow your list */}
          <div className="grid gap-3 rounded-xl bg-card p-5 shadow-card">
            <h2 className="font-semibold">Grow your list</h2>
            <p className="text-sm text-muted-foreground">Share your page in your email signature or socials. Homeowners who sign up get their own home report and join your book.</p>
            {myLink ? <CopyLink url={myLink} /> : <p className="flex items-center gap-2 text-sm text-muted-foreground"><Link2 className="size-4" />Your page link appears once your handle is set.</p>}
            <div className="grid gap-1 pt-1">
              {[
                { href: '/send/print', icon: Printer, t: 'QR postcards & door hangers' },
                { href: '/people/import', icon: Upload, t: 'Import past clients' },
              ].map((q) => (
                <a key={q.href} href={q.href} className="group flex items-center gap-3 rounded-md px-2 py-2 text-sm font-medium transition-colors hover:bg-muted">
                  <q.icon className="size-4 text-muted-foreground" strokeWidth={1.75} /><span className="flex-1">{q.t}</span>
                  <ArrowUpRight className="size-4 text-muted-foreground" />
                </a>
              ))}
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}

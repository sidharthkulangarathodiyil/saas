/**
 * Today on live data: one focus list, each person with one reason and the one action allowed.
 * Permissions come from @keyline/core (CASL for email, DNCL + calling hours for calls); never from the UI.
 */
import { cemPermission, planToday, toISODate, withinCallingHours, type ConsentEvent, type TodayPerson, type WithdrawalEvent } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Phone, Mail, MessageCircle, ArrowUpRight, Users, MailCheck, Inbox, UserCheck, Upload, Printer, UserPlus, Search, Sparkles } from 'lucide-react';
import { getPool } from '@keyline/db';
import { Stagger, Count } from '@/components/keyline/motion';
import { Art3D } from '@/components/keyline/art';
import { cn } from '@/lib/utils';

interface Row {
  id: string; first_name: string | null; last_name: string | null;
  consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null;
  call_status: 'blocked' | 'exempt' | 'check_national_dncl' | null; dncl_listed: boolean | null;
  event_type: TodayPerson['homeEvent'] extends infer E ? (E extends { type: infer T } ? T : never) : never; event_age: number | null; event_own: boolean | null;
  reply_waiting: boolean; opens_14d: number;
}

export default async function TodayPage() {
  const actor = await requireActor();
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const today = toISODate(new Date());

  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<Row>(
    `select c.id, c.first_name, c.last_name,
       (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect))
          from consents where contact_id = c.id) as consents,
       (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text))
          from consent_withdrawals where contact_id = c.id) as withdrawals,
       cp.computed_status as call_status, cp.national_dncl_listed as dncl_listed,
       le.type as event_type, (current_date - le.event_date) as event_age, le.by_own_brokerage as event_own,
       exists (select 1 from messages m where m.contact_id = c.id and m.direction = 'inbound' and m.handled_at is null) as reply_waiting,
       0 as opens_14d
     from contacts c
     left join call_permissions cp on cp.contact_id = c.id
     left join lateral (select type, event_date, by_own_brokerage from listing_events e where e.contact_id = c.id
                        order by e.created_at desc limit 1) le on true
     where c.status = 'active' and c.merged_into is null and c.assigned_user_id = $1
     limit 5000`, [book])).rows);

  const pendingApprovals = await withOrg(actor.orgId, async (tx) => Number((await tx.query<{ n: string }>(
    `select count(*) as n from homeowner_accounts where status = 'pending' and agent_user_id = $1`, [book])).rows[0]?.n ?? 0));

  const now = new Date();
  const torontoNow = new Date(now.toLocaleString('en-US', { timeZone: 'America/Toronto' }));
  const inHours = withinCallingHours(torontoNow.getDay(), torontoNow.getHours() * 60 + torontoNow.getMinutes());

  const people: TodayPerson[] = rows.map((r) => {
    const name = [r.first_name, r.last_name].filter(Boolean).join(' ') || 'Someone';
    const canEmail = cemPermission(r.consents ?? [], r.withdrawals ?? [], 'email', today).allowed;
    const callOk = r.call_status === 'exempt' || (r.call_status === 'check_national_dncl' && r.dncl_listed === false);
    return {
      contactId: r.id, name, canEmail, canCall: callOk && inHours, replyWaiting: r.reply_waiting, reportOpens14d: r.opens_14d,
      ...(r.event_type && r.event_age !== null ? { homeEvent: { type: r.event_type, ageDays: r.event_age, byOwnBrokerage: !!r.event_own } } : {}),
    };
  });
  const { focus, moreWaiting } = planToday(people);

  const first = (n: string) => n.split(' ')[0];
  const me = (await getPool().query<{ n: string | null }>('select full_name as n from users where id = $1', [actor.userId])).rows[0]?.n ?? '';
  const hour = torontoNow.getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dateLine = torontoNow.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
  const stats = [
    { label: 'People in your book', value: people.length, icon: Users, href: '/people' },
    { label: 'You can email', value: people.filter((p) => p.canEmail).length, icon: MailCheck, href: '/consent' },
    { label: 'Replies waiting', value: people.filter((p) => p.replyWaiting).length, icon: Inbox, href: '/inbox' },
    { label: 'Homeowners to approve', value: pendingApprovals, icon: UserCheck, href: '/approvals' },
  ];
  const [next, ...rest] = focus;
  const actionLabel = (f: NonNullable<typeof next>) => f.action === 'reply' ? 'Reply' : f.action === 'call' ? `Call ${first(f.name)}` : `Email ${first(f.name)}`;
  const actionHref = (f: NonNullable<typeof next>) => f.action === 'reply' ? `/inbox?c=${f.contactId}` : `/contacts/${f.contactId}?do=${f.action}`;
  const ActionIcon = ({ a }: { a: string }) => a === 'reply' ? <MessageCircle className="size-4" /> : a === 'call' ? <Phone className="size-4" /> : <Mail className="size-4" />;

  return (
    <main className="kl-rise grid gap-6 p-5 md:p-8">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{dateLine}</p>
          <h1 className="text-[28px] font-semibold leading-9 tracking-tight md:text-[32px]">{greet}{me ? `, ${first(me)}` : ''}</h1>
        </div>
        <a href="/people" className="flex h-11 min-w-[260px] items-center gap-2.5 rounded-full bg-muted px-4 text-sm text-muted-foreground ring-1 ring-inset ring-border/70 transition-colors hover:bg-secondary">
          <Search className="size-4" />Search people<span className="kbd ml-auto">⌘K</span>
        </a>
      </header>

      {/* Hero + stats */}
      <section className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <div className="panel-ink relative flex min-h-[280px] flex-col justify-between overflow-hidden p-7">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-brand opacity-30 blur-3xl" />
          {next ? (
            <>
              <div className="relative flex items-center gap-2 text-sm text-white/70"><Sparkles className="size-4 text-orange" />Your next move · 1 of {focus.length}</div>
              <div className="pointer-events-none absolute right-8 top-1/2 hidden -translate-y-1/2 sm:block"><Art3D name={next.action === 'call' ? 'calendar' : 'envelope'} size={140} /></div>
              <div className="relative grid gap-2">
                <div className="text-[34px] font-semibold leading-tight tracking-tight">{next.name}</div>
                <p className="max-w-md text-[17px] leading-relaxed text-white/75">{next.reason}</p>
              </div>
              <div className="relative flex flex-wrap gap-3">
                <a href={actionHref(next)} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 font-medium text-white shadow-primary transition-transform hover:scale-[1.02] active:scale-[0.98]">
                  <ActionIcon a={next.action} />{actionLabel(next)}</a>
                <a href={`/contacts/${next.contactId}`} className="inline-flex h-12 items-center gap-1.5 rounded-full bg-white/10 px-5 font-medium text-white ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/15">
                  Open profile<ArrowUpRight className="size-4" /></a>
              </div>
            </>
          ) : (
            <div className="relative grid h-full grid-cols-[1fr_auto] items-center gap-6">
              <div className="grid gap-3">
                <div className="flex items-center gap-2 text-sm text-white/70"><Sparkles className="size-4 text-orange" />Today</div>
                <div className="text-[34px] font-semibold leading-tight tracking-tight">You're all caught up</div>
                <p className="max-w-sm text-[17px] leading-relaxed text-white/75">Nobody needs you right now. Keyline is watching every home in your book and will bring people here when something changes.</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  {people.length
                    ? <a href="/people" className="inline-flex h-12 items-center gap-2 rounded-full bg-white/10 px-6 font-medium text-white ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/15"><Users className="size-4" />See your {people.length} people</a>
                    : <a href="/people/import" className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 font-medium text-white shadow-primary transition-transform hover:scale-[1.02]"><Upload className="size-4" />Import past clients</a>}
                </div>
              </div>
              <div className="hidden sm:block"><Art3D name="trophy" size={150} /></div>
            </div>
          )}
        </div>

        <Stagger className="grid grid-cols-2 gap-4">
          {stats.map((s) => (
            <a key={s.label} href={s.href} className="group flex flex-col justify-between gap-6 rounded-xl bg-muted/60 p-5 ring-1 ring-inset ring-border/60 transition-[background-color,box-shadow] hover:bg-card hover:shadow-lift">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-full bg-card shadow-card"><s.icon className="size-[18px] text-violet" strokeWidth={1.75} /></span>
                <ArrowUpRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <div>
                <Count value={s.value} className="block text-[32px] font-semibold leading-none tracking-tight" />
                <span className="mt-2 block text-sm text-muted-foreground">{s.label}</span>
              </div>
            </a>
          ))}
        </Stagger>
      </section>

      {/* Up next + quick actions */}
      <section className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <div className="rounded-xl bg-card p-2 ring-1 ring-inset ring-border/60">
          <div className="flex items-center justify-between px-4 pb-2 pt-3">
            <h2 className="font-semibold">Up next</h2>
            {moreWaiting ? <span className="text-sm text-muted-foreground">+{moreWaiting} more after these</span> : null}
          </div>
          {rest.length ? (
            <Stagger>
              {rest.map((f) => (
                <div key={f.contactId} className="group flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-muted">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-violet">{f.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
                  <a href={`/contacts/${f.contactId}`} className="min-w-0 flex-1"><span className="block truncate font-medium">{f.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">{f.reason}</span></a>
                  <a href={actionHref(f)} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors',
                    'bg-ink text-white hover:bg-ink/85')}><ActionIcon a={f.action} />{f.action === 'reply' ? 'Reply' : f.action === 'call' ? 'Call' : 'Email'}</a>
                </div>
              ))}
            </Stagger>
          ) : (
            <div className="relative px-2 pb-2">
              {/* Ghost rows: show the shape of what will appear, instead of an empty box */}
              <div aria-hidden className="grid gap-1 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]">
                {[['w-32', 'w-56'], ['w-24', 'w-64'], ['w-36', 'w-48']].map(([a, b], i) => (
                  <div key={i} className="flex items-center gap-3 rounded-lg px-2 py-3">
                    <span className="size-10 rounded-full bg-muted" />
                    <span className="grid flex-1 gap-2"><span className={`h-3 rounded-full bg-muted ${a}`} /><span className={`h-2.5 rounded-full bg-muted/70 ${b}`} /></span>
                    <span className="h-9 w-20 rounded-full bg-muted" />
                  </div>
                ))}
              </div>
              <p className="absolute inset-x-6 bottom-6 text-center text-[15px] text-muted-foreground">
                {next ? 'That\'s everyone for today.' : 'When a home sells nearby, a client opens their report or someone replies, they\'ll line up here.'}</p>
            </div>
          )}
        </div>

        <div className="grid gap-3 rounded-xl bg-rail/70 p-4 ring-1 ring-inset ring-border/50">
          <h2 className="px-1 pt-1 font-semibold">Quick actions</h2>
          {[
            { href: '/people/import', icon: Upload, t: 'Import clients', d: 'CSV from your CRM or a spreadsheet' },
            { href: '/send/print', icon: Printer, t: 'Door hangers & postcards', d: 'Print-ready with your QR code' },
            { href: '/me/team', icon: UserPlus, t: 'Invite your assistant', d: 'Free seat, sends in your name' },
          ].map((q) => (
            <a key={q.href} href={q.href} className="group flex items-center gap-3 rounded-lg bg-card p-3 shadow-card transition-shadow hover:shadow-lift">
              <span className="grid size-10 place-items-center rounded-md bg-secondary"><q.icon className="size-[18px] text-violet" strokeWidth={1.75} /></span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{q.t}</span><span className="block truncate text-[13px] text-muted-foreground">{q.d}</span></span>
              <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}

/**
 * Today on live data: one focus list, each person with one reason and the one action allowed.
 * Permissions come from @keyline/core (CASL for email, DNCL + calling hours for calls); never from the UI.
 */
import { cemPermission, planToday, toISODate, withinCallingHours, type ConsentEvent, type TodayPerson, type WithdrawalEvent } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Phone, Mail, MessageCircle, UserCheck, ChevronRight } from 'lucide-react';
import { Page, Empty } from '@/components/keyline/page';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Stagger, Reveal } from '@/components/keyline/motion';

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
  return (
    <Page title="Today" subtitle={focus.length ? `${focus.length} ${focus.length === 1 ? 'person' : 'people'} worth reaching out to.` : undefined}>
      {pendingApprovals ? (
        <a href="/approvals" className="flex items-center gap-3 rounded-lg bg-secondary px-5 py-4 font-medium hover:bg-accent">
          <UserCheck className="size-5 text-violet" />
          {pendingApprovals} new {pendingApprovals === 1 ? 'homeowner wants' : 'homeowners want'} their report
          <ChevronRight className="ml-auto size-5 text-muted-foreground" />
        </a>) : null}
      {focus.length === 0 ? (
        <Empty art="trophy" title="You're all caught up" line="Nobody needs you right now. Keyline is watching your homes and will tell you when something changes." />
      ) : <Stagger className="grid gap-5">{focus.map((f, i) => (
        <Card key={f.contactId} className="grid gap-4 p-6">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-muted-foreground">{i + 1} of {focus.length}</span>
            {f.action === 'reply' ? <Badge tone="brand">Replied</Badge> : null}
          </div>
          <div className="grid gap-1">
            <div className="text-xl font-semibold">{f.name}</div>
            <p className="text-base text-foreground/85">{f.reason}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant={i === 0 ? 'primary' : 'dark'} size="lg">
              <a href={f.action === 'reply' ? `/inbox?c=${f.contactId}` : `/contacts/${f.contactId}?do=${f.action}`}>
                {f.action === 'reply' ? <MessageCircle /> : f.action === 'call' ? <Phone /> : <Mail />}
                {f.action === 'reply' ? 'Reply' : f.action === 'call' ? `Call ${first(f.name)}` : `Email ${first(f.name)}`}
              </a>
            </Button>
            <Button asChild variant="secondary" size="lg"><a href={`/contacts/${f.contactId}`}>Open profile</a></Button>
          </div>
        </Card>
      ))}</Stagger>}
      {moreWaiting ? <Reveal delay={0.4}><p className="text-muted-foreground">{moreWaiting} more after these.</p></Reveal> : null}
    </Page>
  );
}

/**
 * Consent centre: who can get email or texts today, whose permission runs out soon, and who needs a call or postcard first.
 * Every answer comes from @keyline/core (cemPermission, decideOutreach); the page only groups them.
 */
import { cemPermission, decideOutreach, daysBetween, parseISODate, toISODate, type ConsentEvent, type WithdrawalEvent, type CallPermission } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Mail, MessageSquare, Phone, Send } from 'lucide-react';
import { Page, Empty } from '@/components/keyline/page';
import { Card, CardRow } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Row {
  id: string; first_name: string | null; last_name: string | null; email: string | null; mobile_e164: string | null; phone_e164: string | null;
  consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null;
  call_status: CallPermission['status'] | null; exempt_until: string | null; has_address: boolean;
}
interface Person { id: string; name: string; channels: ('email' | 'sms')[]; expiresOn: string | null; daysLeft: number | null; recovery: 'call' | 'mail' | null }

const SHOW = 50;
const fmt = (d: string) => parseISODate(d).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export default async function ConsentPage() {
  const actor = await requireActor();
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const today = toISODate(new Date());

  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<Row>(
    `select c.id, c.first_name, c.last_name, c.email::text, c.mobile_e164, c.phone_e164,
       (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect))
          from consents where contact_id = c.id) as consents,
       (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text))
          from consent_withdrawals where contact_id = c.id) as withdrawals,
       cp.computed_status::text as call_status, cp.exempt_until::text as exempt_until,
       exists (select 1 from ownerships o where o.contact_id = c.id and o.ended_at is null) as has_address
     from contacts c
     left join call_permissions cp on cp.contact_id = c.id
     where c.status = 'active' and c.merged_into is null and c.assigned_user_id = $1
     order by c.last_name, c.first_name
     limit 5000`, [book])).rows);

  const ok: Person[] = [], soon: Person[] = [], recover: Person[] = [];
  for (const r of rows) {
    const consents = r.consents ?? [], withdrawals = r.withdrawals ?? [];
    const email = cemPermission(consents, withdrawals, 'email', today);
    const sms = cemPermission(consents, withdrawals, 'sms', today);
    const d = decideOutreach({
      email, sms, hasEmail: !!r.email, hasMobile: !!r.mobile_e164, hasPhone: !!(r.phone_e164 || r.mobile_e164), hasMailingAddress: r.has_address,
      call: r.call_status ? { status: r.call_status, exemptUntil: r.exempt_until, reason: '' } : null,
    });
    const name = [r.first_name, r.last_name].filter(Boolean).join(' ') || 'Someone';
    const channels = (['email', 'sms'] as const).filter((c) => d.allowed.includes(c));
    if (channels.length) {
      const expiries = channels.map((c) => (c === 'email' ? email : sms).expiresOn).filter((x): x is string => !!x).sort();
      const expiresOn = expiries[0] ?? null;
      const daysLeft = expiresOn ? daysBetween(parseISODate(today), parseISODate(expiresOn)) : null;
      (daysLeft !== null && daysLeft <= 60 ? soon : ok).push({ id: r.id, name, channels, expiresOn, daysLeft, recovery: null });
    } else if (d.needsConsentRecovery && d.allowed.length) {
      recover.push({ id: r.id, name, channels: [], expiresOn: null, daysLeft: null, recovery: d.allowed.includes('call') ? 'call' : 'mail' });
    }
  }
  soon.sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));

  const channelBadges = (p: Person) => p.channels.map((c) => (
    <Badge key={c} tone="success">{c === 'email' ? <Mail className="size-3.5" /> : <MessageSquare className="size-3.5" />}Can {c === 'email' ? 'email' : 'text'} ✓</Badge>));

  const group = (title: string, line: string, people: Person[], right: (p: Person) => React.ReactNode) => people.length === 0 ? null : (
    <Card className="px-6 py-3">
      <div className="pt-3">
        <h2 className="text-lg font-semibold">{title} <span className="font-normal text-muted-foreground">· {people.length}</span></h2>
        <p className="text-[15px] text-muted-foreground">{line}</p>
      </div>
      {people.slice(0, SHOW).map((p) => (
        <CardRow key={p.id}>
          <a href={`/contacts/${p.id}`} className="font-medium hover:underline">{p.name}</a>
          <div className="flex flex-wrap items-center justify-end gap-2">{right(p)}</div>
        </CardRow>
      ))}
      {people.length > SHOW ? <p className="py-3 text-[15px] text-muted-foreground">and {people.length - SHOW} more</p> : null}
    </Card>
  );

  const total = ok.length + soon.length + recover.length;
  return (
    <Page title="Who you can contact" subtitle={total ? `${ok.length + soon.length} of ${rows.length} people can get your emails or texts today.` : undefined}>
      {total === 0 ? (
        <Empty art="calendar" title="Nobody to show yet" line="Once you add people, you'll see here who you can email or text, and who needs a call or postcard first." />
      ) : (
        <>
          {group('Can email or text today', 'These people have said yes, or you worked with them recently.', ok, channelBadges)}
          {group('Running out soon', 'Ask these people to say yes before the date, or you lose the right to email them.', soon, (p) => (
            <>{channelBadges(p)}<Badge tone="warning">Until {fmt(p.expiresOn!)}</Badge></>))}
          {group('Need a call or postcard first', "You can't email or text these people yet. A call or a postcard with a QR code lets them say yes.", recover, (p) => (
            <Badge tone="neutral">{p.recovery === 'call' ? <Phone className="size-3.5" /> : <Send className="size-3.5" />}{p.recovery === 'call' ? 'Call to ask' : 'Send a postcard'}</Badge>))}
          {recover.length ? <Button asChild variant="primary" size="lg"><a href="/send/print"><Send />Send postcards</a></Button> : null}
        </>
      )}
    </Page>
  );
}

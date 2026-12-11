/** Replies waiting for you. "Mark as handled" removes one from this list (and from Today). Use ?c=<contactId> to see one person. */
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { Check, Mail, MessageSquare } from 'lucide-react';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Page, Empty } from '@/components/keyline/page';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const Id = z.string().uuid();

async function markHandled(form: FormData) {
  'use server';
  const actor = await requireActor();
  const id = Id.safeParse(form.get('id'));
  if (!id.success) return;
  await withOrg(actor.orgId, (tx) => tx.query(`update messages set handled_at = now() where id = $1 and direction = 'inbound' and handled_at is null`, [id.data]));
  revalidatePath('/inbox');
  revalidatePath('/today');
}

interface Row { id: string; contact_id: string | null; first_name: string | null; last_name: string | null; channel: 'email' | 'sms'; body: string | null; created_at: Date }

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const actor = await requireActor();
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const c = Id.safeParse((await searchParams).c);
  const contactId = c.success ? c.data : null;

  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<Row>(
    `select m.id, m.contact_id, c.first_name, c.last_name, m.channel::text as channel, m.body, m.created_at
     from messages m left join contacts c on c.id = m.contact_id
     where m.direction = 'inbound' and m.handled_at is null and m.channel in ('email', 'sms')
       and (c.assigned_user_id = $1 or m.contact_id is null) and ($2::uuid is null or m.contact_id = $2)
     order by m.created_at desc limit 100`, [book, contactId])).rows);

  return (
    <Page title="Replies" subtitle={rows.length ? `${rows.length} waiting for you.` : undefined}
      actions={contactId ? <Button asChild variant="secondary" size="md"><a href="/inbox">Show everyone</a></Button> : undefined}>
      {rows.length === 0 ? (
        <Empty art="envelope" title="No replies waiting" line="When someone answers an email or text, it shows up here." />
      ) : rows.map((m) => (
        <Card key={m.id} className="grid gap-3 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {m.contact_id
              ? <a href={`/contacts/${m.contact_id}`} className="text-lg font-semibold hover:underline">{[m.first_name, m.last_name].filter(Boolean).join(' ') || 'Someone'}</a>
              : <span className="text-lg font-semibold">Unknown sender</span>}
            <Badge>{m.channel === 'sms' ? <MessageSquare className="size-3.5" /> : <Mail className="size-3.5" />}{m.channel === 'sms' ? 'Text' : 'Email'} · {m.created_at.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</Badge>
          </div>
          <p className="whitespace-pre-wrap text-base text-foreground/85">{m.body || '(no message)'}</p>
          <div className="flex flex-wrap gap-3">
            {m.contact_id ? <Button asChild variant="dark" size="md"><a href={`/contacts/${m.contact_id}?do=reply`}>Reply</a></Button> : null}
            <form action={markHandled}>
              <input type="hidden" name="id" value={m.id} />
              <Button variant="secondary" size="md"><Check />Mark as handled</Button>
            </form>
          </div>
        </Card>
      ))}
    </Page>
  );
}

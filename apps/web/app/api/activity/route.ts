/**
 * Live client activity for the signed-in agent: opens, clicks, portal visits, sign-ups and replies since a time.
 * Polled every ~10s by the app (LiveActivity). Agents see their own clients; brokers see the brokerage.
 */
import { withOrg } from '@keyline/db';
import { getActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

const LABEL: Record<string, string> = {
  email_open: 'opened their home report', email_click: 'clicked a link in their report', portal_view: 'is looking at their home page',
  portal_signup: 'signed up on your page', reply: 'replied to you',
};

export async function GET(req: Request) {
  const a = await getActor();
  if (!a) return Response.json({ items: [] }, { status: 401 });
  const since = new URL(req.url).searchParams.get('since');
  const after = since && !Number.isNaN(Date.parse(since)) ? since : new Date(Date.now() - 7 * 864e5).toISOString();
  const all = a.role === 'broker_of_record' || a.role === 'office_manager';
  const rows = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string; contact_id: string; name: string; type: string; page: string | null; at: string }>(
    `select * from (
       select 'e' || e.id as id, e.contact_id, concat_ws(' ', c.first_name, c.last_name) as name, e.type, e.props->>'page' as page, e.occurred_at as at
       from events e join contacts c on c.id = e.contact_id
       where e.occurred_at > $1 and e.type in ('email_open','email_click','portal_view','portal_signup') and ($2 or c.assigned_user_id = $3)
       union all
       select 'm' || m.id, m.contact_id, concat_ws(' ', c.first_name, c.last_name), 'reply', null, m.created_at
       from messages m join contacts c on c.id = m.contact_id
       where m.created_at > $1 and m.direction = 'inbound' and ($2 or c.assigned_user_id = $3)
     ) x order by at desc limit 30`, [after, all, a.userId])).rows);
  return Response.json({
    now: new Date().toISOString(),
    items: rows.map((r) => ({ id: r.id, contactId: r.contact_id, name: r.name || 'A client', type: r.type, text: LABEL[r.type] ?? r.type.replace('_', ' '),
      page: r.page, at: new Date(r.at).toISOString() })),
  });
}

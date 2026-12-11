/** Live activity, with history on the first request and lossless paging by committed receipt order. */
import { contactBookScope } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { getActor } from '@/lib/session';
import { activityScopeKey, decodeActivityCursor, makeActivityPage } from '@/lib/activity-page';
import { activityRows } from '@/lib/activity-query';

export const dynamic = 'force-dynamic';
const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(req: Request) {
  const a = await getActor();
  if (!a) return Response.json({ items: [] }, { status: 401, ...PRIVATE });

  const scope = activityScopeKey(a);
  const query = new URL(req.url).searchParams;
  if (query.get('scope') !== scope) return Response.json({ items: [] }, { status: 403, ...PRIVATE });
  const after = decodeActivityCursor(query.get('cursor'), scope);
  const book = contactBookScope(a);
  if (book.kind === 'none') return Response.json({ items: [] }, { status: 403, ...PRIVATE });

  const rows = await withOrg(a.orgId, (tx) => activityRows(tx, a.orgId, book, after));
  return Response.json(makeActivityPage(rows, scope, after), PRIVATE);
}

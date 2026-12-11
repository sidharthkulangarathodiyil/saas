/**
 * Engagement events from the homeowner portal (a client came back to check their home, searched, viewed a listing).
 * At most one event per person per page every 30 minutes, so a refresh isn't "interest". Never breaks the page.
 */
import { withOrg } from '@keyline/db';

export async function trackPortal(orgId: string, contactId: string, page: string): Promise<void> {
  try {
    const path = page.split('?')[0]!.slice(0, 120);
    await withOrg(orgId, async (tx) => {
      // Acquire before checking for an existing event, not after two requests have both checked.
      await tx.query('select pg_advisory_xact_lock(hashtextextended($1, 9030122))', [JSON.stringify([orgId, contactId, path])]);
      await tx.query(
        `insert into events (org_id, contact_id, type, props)
       select $1, $2, 'portal_view', jsonb_build_object('page', $3::text)
       where not exists (select 1 from events where org_id = $1 and contact_id = $2 and type = 'portal_view'
                         and props->>'page' = $3 and occurred_at > now() - interval '30 minutes')`,
        [orgId, contactId, path]);
    });
  } catch (err) {
    console.error(JSON.stringify({ at: 'trackPortal', error: String(err) }));
  }
}

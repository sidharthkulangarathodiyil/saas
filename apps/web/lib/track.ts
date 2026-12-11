/**
 * Engagement events from the homeowner portal (a client came back to check their home, searched, viewed a listing).
 * At most one event per person per page every 30 minutes, so a refresh isn't "interest". Never breaks the page.
 */
import { withOrg } from '@keyline/db';

export async function trackPortal(orgId: string, contactId: string, page: string): Promise<void> {
  try {
    await withOrg(orgId, (tx) => tx.query(
      `insert into events (org_id, contact_id, type, props)
       select $1, $2, 'portal_view', jsonb_build_object('page', $3::text)
       where not exists (select 1 from events where contact_id = $2 and type = 'portal_view'
                         and props->>'page' = $3 and occurred_at > now() - interval '30 minutes')`,
      [orgId, contactId, page.split('?')[0]!.slice(0, 120)]));
  } catch (err) {
    console.error(JSON.stringify({ at: 'trackPortal', error: String(err) }));
  }
}

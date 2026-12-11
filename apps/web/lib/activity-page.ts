import { createHash } from 'node:crypto';
import type { Actor } from '@keyline/core';

export const PAGE_SIZE = 30;
export interface Activity {
  id: string;
  contactId: string;
  name: string;
  type: string;
  text: string;
  at: string;
}
export interface ActivityPage {
  items: Activity[];
  cursor: string;
  reset: boolean;
  hasMore: boolean;
}
export interface ActivityRow {
  id: string | null;
  contact_id: string | null;
  name: string | null;
  type: string | null;
  at: Date | string | null;
  seq: string | null;
  head: string;
}

const LABEL: Record<string, string> = {
  email_open: 'had an email open recorded',
  email_click: 'had an email link click recorded',
  portal_view: 'visited their homeowner portal',
  portal_signup: 'requested access to their homeowner portal',
  reply: 'sent a message',
};

export function activityScopeKey(a: Actor) {
  return createHash('sha256').update(JSON.stringify([a.orgId, a.userId, a.role, a.officeId, a.worksForUserId]))
    .digest('hex').slice(0, 32);
}

/** Reject out-of-range bigint strings without lossy conversion through a JS number. */
export function decodeActivityCursor(cursor: string | null, scope: string): string | null {
  if (!cursor) return null;
  const [key, seq, rest] = cursor.split('.');
  return key === scope && rest === undefined && seq && /^(0|[1-9][0-9]{0,18})$/.test(seq)
    && BigInt(seq) <= 9_223_372_036_854_775_807n ? seq : null;
}

/** Initial history is a snapshot; incremental batches advance only past rows actually consumed. */
export function makeActivityPage(rows: ActivityRow[], scope: string, after: string | null): ActivityPage {
  const hasMore = after !== null && rows.length > PAGE_SIZE;
  const consumed = rows.slice(0, PAGE_SIZE);
  // The LEFT JOIN keeps the same SQL snapshot's high-water mark even with zero visible items.
  const head = rows[0]?.head ?? '0';
  const next = hasMore ? consumed[consumed.length - 1]!.seq!
    : after !== null && BigInt(after) > BigInt(head) ? after : head;
  return {
    cursor: scope + '.' + next,
    reset: after === null,
    hasMore,
    items: consumed.flatMap((r) => !r.id || !r.contact_id || !r.type || !r.at ? [] : [{
      id: r.id, contactId: r.contact_id, name: r.name || 'A client',
      type: r.type, text: LABEL[r.type] ?? 'had an activity update', at: new Date(r.at).toISOString(),
    }]),
  };
}

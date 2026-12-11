import { canAccessContact, type Actor, type ContactAction, type Target } from '@keyline/core';
import type { Tx } from '@keyline/db';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function isContactUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export interface ContactAccess extends Target {
  status: 'active' | 'do_not_contact';
}

/** Resolve the scope from the persisted assignment before loading any client details or changing records. */
export async function loadContactAccess(
  tx: Tx, actor: Actor, contactId: string, action: ContactAction = 'people.read', lock?: 'share' | 'update',
): Promise<ContactAccess | null> {
  if (!isContactUuid(contactId)) return null;
  const row = (await tx.query<{
    org_id: string; assigned_user_id: string | null; office_id: string | null; status: ContactAccess['status'];
  }>(`select c.org_id, m.user_id as assigned_user_id, m.office_id, c.status
      from contacts c
      left join memberships m on m.org_id = c.org_id and m.user_id = c.assigned_user_id
      where c.id = $1 and c.org_id = $2 and c.status <> 'deleted'
      ${lock === 'update' ? 'for update of c' : lock === 'share' ? 'for share of c' : ''}`,
  [contactId, actor.orgId])).rows[0];
  if (!row) return null;
  const contact: ContactAccess = { orgId: row.org_id, ownerUserId: row.assigned_user_id ?? undefined, officeId: row.office_id ?? undefined, status: row.status };
  return canAccessContact(actor, action, contact) ? contact : null;
}

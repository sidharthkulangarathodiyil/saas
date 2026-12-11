import type { Tx } from '@keyline/db';

interface Signup {
  orgId: string;
  agentUserId: string;
  userId: string;
  email: string;
  name: string;
  handle: string;
  expressEmail: boolean;
}

/** Link, evidence and live activity are one transaction. The caller supplies a verified identity. */
export async function recordPortalSignup(tx: Tx, input: Signup): Promise<boolean> {
  const { orgId, agentUserId, userId, email, name, handle, expressEmail } = input;
  const existing = (await tx.query<{ agent_user_id: string }>(
    'select agent_user_id from homeowner_accounts where org_id = $1 and user_id = $2', [orgId, userId],
  )).rows[0];
  if (existing) return existing.agent_user_id === agentUserId;

  // Contacts are unique by (org, active email), not by agent. Reuse only the requested
  // agent's record; a public portal link does not grant access to another agent's book.
  const [first, ...rest] = name.trim().split(/\s+/);
  await tx.query(
    `insert into contacts (org_id, assigned_user_id, first_name, last_name, email, source)
     values ($1, $2, $3, $4, $5, 'portal')
     on conflict (org_id, email) where email is not null and status <> 'deleted' do nothing`,
    [orgId, agentUserId, first || null, rest.join(' ') || null, email],
  );
  const contact = (await tx.query<{ id: string }>(
    `select id from contacts where org_id = $1 and email = $2 and assigned_user_id = $3
       and status <> 'deleted' and merged_into is null for update`, [orgId, email, agentUserId],
  )).rows[0];
  if (!contact) return false;

  const account = (await tx.query<{ id: string }>(
    `insert into homeowner_accounts (org_id, user_id, contact_id, agent_user_id, vow_terms_accepted_at)
     values ($1, $2, $3, $4, now()) on conflict (org_id, user_id) do nothing
     returning id`, [orgId, userId, contact.id, agentUserId],
  )).rows[0];
  if (!account) {
    const linked = (await tx.query<{ agent_user_id: string }>(
      'select agent_user_id from homeowner_accounts where org_id = $1 and user_id = $2', [orgId, userId],
    )).rows[0];
    return linked?.agent_user_id === agentUserId;
  }

  // No extra consent records (including opt-in changes) on double-clicks, retries or page revisits.
  await tx.query(
    `insert into consents (org_id, contact_id, channel, basis, basis_date, evidence)
     values ($1, $2, 'email', $3, current_date, $4)`,
    [orgId, contact.id, expressEmail ? 'express' : 'implied_inquiry',
      JSON.stringify({ source: 'portal_signup', handle, user_id: userId,
        wording: expressEmail ? 'Yes, send me my monthly home report and market updates by email. I can unsubscribe any time.' : null })],
  );
  await tx.query(
    `insert into events (org_id, contact_id, type, props)
     values ($1, $2, 'portal_signup', jsonb_build_object('account_id', $3::uuid))`, [orgId, contact.id, account.id],
  );
  return true;
}

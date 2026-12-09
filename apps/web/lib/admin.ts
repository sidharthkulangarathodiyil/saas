/**
 * Superadmin (Keyline staff). Separate database login (keyline_admin): reads every tenant, writes only
 * the few columns admin actions need, can't delete data or edit the audit trail.
 * Access: signed in + listed in platform_admins + 2-step verification turned on.
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import pg from 'pg';
import { getPool } from '@keyline/db';
import { auth } from './auth';

export type StaffRole = 'owner' | 'support' | 'readonly';
const RANK: Record<StaffRole, number> = { readonly: 1, support: 2, owner: 3 };

let pool: pg.Pool | undefined;
export function adminDb(): pg.Pool {
  if (!pool) {
    const url = process.env.ADMIN_DATABASE_URL;
    if (!url) throw new Error('ADMIN_DATABASE_URL is not set');
    pool = new pg.Pool({ connectionString: url, max: 4, statement_timeout: 15_000 });
  }
  return pool;
}

export interface Staff { userId: string; email: string; role: StaffRole }

export async function requireStaff(min: StaffRole = 'readonly'): Promise<Staff> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in?next=/admin');
  const role = (await getPool().query<{ r: StaffRole | null }>('select is_platform_admin($1) as r', [session.user.id])).rows[0]?.r;
  if (!role) redirect('/today');
  if (process.env.NODE_ENV === 'production' && !(session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled) redirect('/staff-2fa');
  if (RANK[role] < RANK[min]) redirect('/admin?denied=1');
  return { userId: session.user.id, email: session.user.email, role };
}

export async function audit(s: Staff, action: string, orgId: string | null, detail: Record<string, unknown> = {}) {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  await adminDb().query('insert into platform_audit (admin_user_id, action, org_id, detail, ip) values ($1,$2,$3,$4,$5)',
    [s.userId, action, orgId, JSON.stringify(detail), ip]);
}

export const money = (cents: number) => '$' + (cents / 100).toLocaleString('en-CA', { maximumFractionDigits: 0 });
export const PRICE_CENTS: Record<string, number> = { solo: 4900, pro: 9900, team: 7900, brokerage: 7900 };

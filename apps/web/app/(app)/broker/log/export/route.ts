import { can } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { getActor } from '@/lib/session';
import { complianceLog } from '../query';

const csv = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };

export async function GET(req: Request) {
  const a = await getActor();
  if (!a || !can(a, 'compliance.log.export')) return new Response('forbidden', { status: 403 });
  const k = new URL(req.url).searchParams.get('k') ?? 'all';
  const rows = await withOrg(a.orgId, async (tx) => {
    const r = await complianceLog(tx, k, 100_000);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'compliance_log.exported',$3)`, [a.orgId, a.userId, JSON.stringify({ k, rows: r.length })]);
    return r;
  });
  const body = ['when,agent,what,person,detail', ...rows.map((r) => [r.at, r.agent, r.what, r.person, r.detail].map(csv).join(','))].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="keyline-compliance-${new Date().toISOString().slice(0, 10)}.csv"` } });
}

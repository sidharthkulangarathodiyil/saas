import { adminDb, requireStaff } from '@/lib/admin';
import { Shell, Table } from '../ui';

export const dynamic = 'force-dynamic';

export default async function AuditLog() {
  await requireStaff();
  const rows = (await adminDb().query<{ at: string; who: string; action: string; org: string | null; detail: unknown; ip: string | null }>(
    `select a.at::text, u.email as who, a.action, o.name as org, a.detail, a.ip from platform_audit a join users u on u.id = a.admin_user_id
     left join organizations o on o.id = a.org_id order by a.at desc limit 300`)).rows;
  return (
    <Shell title="Audit log" sub="Every staff action, including viewing an account. It can't be edited or deleted.">
      <Table head={['When', 'Staff', 'Action', 'Account', 'Detail', 'IP']}>
        {rows.map((r, i) => <tr key={i}><td className="text-muted-foreground">{r.at.slice(0, 19)}</td><td>{r.who}</td><td className="font-medium">{r.action}</td>
          <td>{r.org ?? '—'}</td><td className="max-w-xs truncate text-[13px] text-muted-foreground">{JSON.stringify(r.detail)}</td><td className="text-[13px] text-muted-foreground">{r.ip ?? ''}</td></tr>)}
      </Table>
    </Shell>
  );
}

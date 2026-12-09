import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { adminDb, audit, requireStaff, type StaffRole } from '@/lib/admin';
import { Shell, Table } from '../ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const dynamic = 'force-dynamic';

async function add(form: FormData) {
  'use server';
  const s = await requireStaff('owner');
  const email = z.string().email().parse(String(form.get('email')).trim().toLowerCase());
  const role = z.enum(['owner', 'support', 'readonly']).parse(form.get('role'));
  const r = await adminDb().query(`insert into platform_admins (user_id, role, added_by) select id, $2, $3 from users where lower(email) = $1 on conflict do nothing`, [email, role, s.userId]);
  await audit(s, 'staff.added', null, { email, role, found: !!r.rowCount });
  revalidatePath('/admin/staff');
}

async function remove(form: FormData) {
  'use server';
  const s = await requireStaff('owner');
  const id = z.string().uuid().parse(form.get('userId'));
  if (id === s.userId) return; // can't remove yourself (prevents locking everyone out)
  await adminDb().query('delete from platform_admins where user_id = $1', [id]);
  await audit(s, 'staff.removed', null, { userId: id });
  revalidatePath('/admin/staff');
}

export default async function Staff() {
  const s = await requireStaff();
  const rows = (await adminDb().query<{ user_id: string; email: string; role: StaffRole; created_at: string }>(
    `select p.user_id, u.email, p.role, p.created_at::date::text from platform_admins p join users u on u.id = p.user_id order by p.created_at`)).rows;
  return (
    <Shell title="Staff" sub="Owner: everything. Support: pause/resume email, retry jobs, notes. Read-only: look only.">
      {s.role === 'owner' ? (
        <form action={add} className="flex flex-wrap gap-3">
          <Input name="email" type="email" required placeholder="Their Keyline sign-in email" className="h-12 max-w-sm" />
          <select name="role" className="h-12 rounded-md border-[1.5px] border-border bg-card px-3"><option value="support">Support</option><option value="readonly">Read-only</option><option value="owner">Owner</option></select>
          <Button variant="dark">Add staff</Button>
        </form>) : null}
      <Table head={['Email', 'Role', 'Since', '']}>
        {rows.map((r) => <tr key={r.user_id}><td>{r.email}</td><td className="capitalize">{r.role}</td><td className="text-muted-foreground">{r.created_at}</td>
          <td>{s.role === 'owner' && r.user_id !== s.userId ? <form action={remove}><input type="hidden" name="userId" value={r.user_id} /><Button size="sm">Remove</Button></form> : null}</td></tr>)}
      </Table>
      <p className="text-[13px] text-muted-foreground">They must sign up for a normal Keyline account first, and turn on 2-step verification to open this panel.</p>
    </Shell>
  );
}

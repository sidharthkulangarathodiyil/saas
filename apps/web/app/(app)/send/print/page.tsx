/** Door hangers: pick streets, get a print-ready page with a tracked QR code. */
import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { can } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Printer, QrCode } from 'lucide-react';
import { Page } from '@/components/keyline/page';
import { Stagger } from '@/components/keyline/motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Textarea, Field } from '@/components/ui/input';

async function create(form: FormData) {
  'use server';
  const a = await requireActor();
  if (!can(a, 'print.order')) redirect('/today');
  const streets = String(form.get('streets') ?? '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 50);
  const pieces = Math.min(5000, Math.max(1, Number(form.get('pieces')) || 100));
  const kind = form.get('kind') === 'postcard' ? 'postcard' : 'door_hanger';
  const id = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string }>(
    `insert into print_campaigns (org_id, user_id, kind, streets, pieces, qr_token) values ($1,$2,$3,$4,$5,$6) returning id`,
    [a.orgId, a.worksForUserId ?? a.userId, kind, streets, pieces, randomBytes(9).toString('base64url')])).rows[0]!.id);
  redirect(`/print/${id}`);
}

export default async function PrintPage() {
  const a = await requireActor();
  const past = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string; kind: string; streets: string[]; pieces: number; scans: number; created_at: string }>(
    `select id, kind, streets, pieces, scans, created_at::date::text from print_campaigns order by created_at desc limit 20`)).rows);
  return (
    <Page title="Door hangers and postcards" subtitle="Print-ready files with your QR code. Scans show up here.">
      <Card>
        <form action={create} className="grid gap-4 p-6">
          <Field label="Streets (one per line)"><Textarea name="streets" rows={4} placeholder={'Elmwood Ave N\nMineola Rd E'} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <select name="kind" aria-label="Kind" className="h-12 rounded-md bg-card px-4 text-base ring-1 ring-inset ring-border focus-visible:ring-2 focus-visible:ring-ring">
              <option value="door_hanger">Door hanger</option><option value="postcard">Postcard</option></select>
            <Input name="pieces" type="number" min={1} max={5000} defaultValue={150} aria-label="How many" />
          </div>
          <p className="text-sm text-muted-foreground">Printed mail isn't covered by CASL, but check your board's rules on soliciting and never target homes listed with another agent.</p>
          <Button variant="primary" size="lg"><Printer />Make print file</Button>
        </form>
      </Card>
      {past.length ? (
        <Stagger className="grid gap-2">
          {past.map((p) => (
            <a key={p.id} href={`/print/${p.id}`} className="flex items-center gap-3 rounded-lg bg-card px-4 py-3 shadow-card transition-shadow hover:shadow-lift">
              <span className="grid size-10 place-items-center rounded-full bg-secondary"><QrCode className="size-5 text-violet" /></span>
              <span className="min-w-0 flex-1 truncate text-[15px]">{p.created_at} · {p.kind.replace('_', ' ')} · {p.pieces} pieces{p.streets.length ? ` · ${p.streets.slice(0, 2).join(', ')}` : ''}</span>
              <Badge tone={p.scans ? 'success' : 'neutral'}>{p.scans} scans</Badge>
            </a>))}
        </Stagger>) : null}
    </Page>
  );
}

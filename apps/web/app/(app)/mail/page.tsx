/** Mail: door hangers and postcards you've made. Postcards carry a QR code so people can say yes to emails. */
import { Send, QrCode } from 'lucide-react';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Page, Empty } from '@/components/keyline/page';
import { Card, CardRow } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface Row { id: string; kind: 'door_hanger' | 'postcard'; streets: string[]; pieces: number; scans: number; signups: number; created_at: string }

export default async function MailPage() {
  const actor = await requireActor();
  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<Row>(
    `select id, kind, streets, pieces, scans, signups, created_at::date::text as created_at
     from print_campaigns order by created_at desc limit 50`)).rows);

  return (
    <Page title="Mail" subtitle="Postcards and door hangers reach people you can't email or text yet."
      actions={<Button asChild variant="primary" size="lg"><a href="/send/print"><Send />New postcards</a></Button>}>
      <Card className="flex items-start gap-4 p-6">
        <QrCode className="mt-0.5 size-6 shrink-0 text-violet" />
        <div className="grid gap-1">
          <h2 className="text-lg font-semibold">How postcards win people back</h2>
          <p className="text-[15px] text-muted-foreground">
            Mail isn&apos;t covered by the email and text rules. Each card has a QR code; when someone scans it and says yes, you can email them again.
            For now you print and deliver them yourself; sending through a print partner is coming.
          </p>
        </div>
      </Card>
      {rows.length === 0 ? (
        <Empty art="envelope" title="No mail yet" line="Pick the streets or people you want to reach and Keyline makes a print-ready page." />
      ) : (
        <Card className="px-6 py-2">
          {rows.map((r) => (
            <CardRow key={r.id}>
              <a href={`/print/${r.id}`} className="grid gap-0.5 hover:underline">
                <span className="font-medium">{r.kind === 'postcard' ? 'Postcards' : 'Door hangers'} · {r.pieces.toLocaleString('en-CA')} pieces</span>
                <span className="text-[15px] text-muted-foreground">{r.created_at}{r.streets.length ? ` · ${r.streets.slice(0, 2).join(', ')}${r.streets.length > 2 ? ` +${r.streets.length - 2}` : ''}` : ''}</span>
              </a>
              <div className="flex gap-2">
                <Badge>{r.scans} {r.scans === 1 ? 'scan' : 'scans'}</Badge>
                <Badge tone={r.signups ? 'success' : 'neutral'}>{r.signups} said yes</Badge>
              </div>
            </CardRow>
          ))}
        </Card>
      )}
    </Page>
  );
}

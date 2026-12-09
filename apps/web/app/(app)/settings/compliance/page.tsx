/** What recipients see in the footer of every email, plus the plain-language rules Keyline follows for you. */
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Check } from 'lucide-react';
import { Page } from '@/components/keyline/page';
import { Card, CardRow } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface Org { name: string; brokerage_name: string | null; brokerage_disclosure: string | null; mailing_address: string; dncl_registration_no: string | null }

const RULES = [
  'Every email says who it is from and includes your mailing address.',
  'Every email has a one-tap unsubscribe, and it takes effect within 10 business days (Keyline does it at once).',
  'Keyline only emails or texts people who said yes, or who worked with you in the last 2 years.',
  'If someone only asked you a question, you can email them for 6 months.',
  'Texts always say who they are from and how to stop. Replying STOP ends them immediately.',
  "Postcards aren't covered by these rules, so they're how you ask for a yes from people you can't email.",
];

export default async function CompliancePage() {
  const actor = await requireActor();
  const org = await withOrg(actor.orgId, async (tx) => (await tx.query<Org>(
    'select name, brokerage_name, brokerage_disclosure, mailing_address, dncl_registration_no from organizations where id = $1', [actor.orgId])).rows[0]);

  const details: [string, string | null | undefined][] = [
    ['Brokerage', org?.brokerage_name], ['Mailing address', org?.mailing_address],
    ['Brokerage disclosure', org?.brokerage_disclosure], ['Do-not-call registration number', org?.dncl_registration_no],
  ];
  return (
    <Page title="Compliance" subtitle="What goes in the footer of every email, and the rules Keyline follows for you." back={{ href: '/me', label: 'Me' }}>
      <Card className="px-6 py-2">
        {details.map(([label, value]) => (
          <CardRow key={label} className="items-start">
            <span className="text-muted-foreground">{label}</span>
            <span className="max-w-[60%] text-right font-medium">{value || 'Not set'}</span>
          </CardRow>
        ))}
      </Card>
      <Card className="grid gap-3 p-6">
        <h2 className="text-lg font-semibold">Canada&apos;s anti-spam law, in plain words</h2>
        <ul className="grid gap-3">
          {RULES.map((r) => <li key={r} className="flex items-start gap-3 text-[15px]"><Check className="mt-0.5 shrink-0 text-success" />{r}</li>)}
        </ul>
        <p className="text-[13px] text-muted-foreground">This is a guide, not legal advice. Your brokerage may have stricter rules.</p>
      </Card>
      <div><Button asChild variant="secondary" size="md"><a href="/consent">See who you can contact</a></Button></div>
    </Page>
  );
}

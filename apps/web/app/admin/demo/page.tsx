/** Demo workspace switch: a sample brokerage with one login and data that walks through every workflow. */
import { requireStaff } from '@/lib/admin';
import { getDemo } from '@/lib/demo';
import { Card } from '@/components/ui/card';
import { Shell } from '../ui';
import { DemoSwitch, DemoLogin } from './ui';

export const dynamic = 'force-dynamic';

const TOUR: [string, string, string][] = [
  ['/today', 'Today', 'Replies, a home just listed with another brokerage, follow-ups due and renewals, in order.'],
  ['/inbox', 'Replies', 'Three people answered their home report. Reply right from the list.'],
  ['/people', 'People', '36 clients, search, and a duplicate (Rebecca and Becky Stein) to merge.'],
  ['/equity', 'Equity', 'Value and equity ranges for every home.'],
  ['/consent', 'Who you can contact', 'Permission running out soon, and people who need a call or postcard first.'],
  ['/approvals', 'New homeowners', 'Two homeowners waiting for approval.'],
  ['/mail', 'Mail', 'Two print campaigns with scans and sign-ups.'],
  ['/broker', 'Brokerage console', 'Team of three agents, sending health and the compliance log.'],
];

export default async function DemoPage() {
  const s = await requireStaff();
  const demo = await getDemo();
  const owner = s.role === 'owner';
  return (
    <Shell title="Demo workspace" sub="A sample brokerage with realistic clients, for demos and for testing the whole product end to end.">
      <Card className="grid gap-5 p-6">
        <DemoSwitch on={!!demo} disabled={!owner} />
        {!owner ? <p className="m-0 text-sm text-muted-foreground">Only owner-level staff can switch the demo on or off.</p> : null}
        <p className="m-0 text-[15px] text-muted-foreground">
          {demo
            ? `On since ${new Date(demo.createdAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })} · ${demo.people} people. Switching off deletes the demo brokerage, its login and every sample record.`
            : 'Switching on creates “Harbourline Realty (demo)” with one login, 36 clients, 2 teammates, homes, values, mortgages, consent, messages and mail. Nothing is ever emailed or texted: sample addresses use example.com and sending is blocked for the demo.'}
        </p>
      </Card>

      {demo ? (
        <>
          <DemoLogin email={demo.email} password={demo.password} />
          <Card className="grid gap-1 p-3">
            <h2 className="px-3 pb-1 pt-2 text-lg font-semibold">What to try</h2>
            {TOUR.map(([href, t, d]) => (
              <div key={href} className="flex items-start gap-4 rounded-md px-3 py-2.5">
                <code className="mt-0.5 w-24 shrink-0 text-[13px] text-violet">{href}</code>
                <span className="grid"><span className="font-medium">{t}</span><span className="text-[15px] text-muted-foreground">{d}</span></span>
              </div>
            ))}
          </Card>
        </>
      ) : null}
    </Shell>
  );
}

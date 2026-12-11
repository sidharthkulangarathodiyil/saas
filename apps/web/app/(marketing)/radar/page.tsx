/**
 * /radar serves two audiences from one route: signed-in agents see their renewal timeline,
 * everyone else sees the free Radar explainer. The upload flow itself lives in radar-web.
 */
import { CalendarClock, ShieldCheck, Lock } from 'lucide-react';
import { getActor } from '@/lib/session';
import { MarketingNav } from '@/components/keyline/marketing-nav';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AppShell } from '@/components/keyline/app-shell';
import { getShellUser } from '@/lib/shell-user';
import { RenewalTimeline } from '../../(app)/radar/timeline';

const POINTS = [
  { icon: CalendarClock, title: 'Who renews, and when', line: 'Your past clients lined up by the month their mortgage term likely ends.' },
  { icon: ShieldCheck, title: 'Who you can contact', line: 'A plain yes or no for email, text and calls, based on the consent you have on file.' },
  { icon: Lock, title: 'Your list stays yours', line: 'We show you totals, not people, and delete the file you upload after 7 days.' },
] as const;

export default async function RadarPage() {
  // Signed-in agents get the same app frame as every other agent screen.
  if (await getActor()) return <AppShell user={await getShellUser()}><RenewalTimeline /></AppShell>;
  return (
    <>
      <MarketingNav />
      <main className="mx-auto grid max-w-3xl gap-8 px-5 pb-24 pt-8 md:px-8">
        <header className="grid gap-3">
          <h1 className="text-4xl font-semibold tracking-tight">Free Radar</h1>
          <p className="text-lg leading-relaxed text-muted-foreground">
            Drop in your past-client list and see, in a minute, how many renew soon and how many you&apos;re allowed to contact. No credit card.
          </p>
        </header>
        <div className="grid gap-4 md:grid-cols-3">
          {POINTS.map(({ icon: Icon, title, line }) => (
            <Card key={title} className="grid content-start gap-2 p-6">
              <Icon className="size-6 text-violet" />
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="text-[15px] text-muted-foreground">{line}</p>
            </Card>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="primary" size="lg"><a href="/sign-up">Start free</a></Button>
          <Button asChild variant="secondary" size="lg"><a href="/pricing">See pricing</a></Button>
        </div>
      </main>
    </>
  );
}

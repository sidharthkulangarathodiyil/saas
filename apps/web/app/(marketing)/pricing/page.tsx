/** Pricing: Free Radar, Solo, Pro, Team, Partner. Prices in CAD; tax is added at checkout. */
import { Check } from 'lucide-react';
import { MarketingNav } from '@/components/keyline/marketing-nav';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const PLANS = [
  { name: 'Free Radar', price: '$0', unit: '', line: 'See who renews and who you can contact.', perks: ['Upload your list', 'Renewal timeline', 'Consent check'], href: '/radar', cta: 'Try Radar' },
  { name: 'Solo', price: '$49', unit: '/month', line: 'For one agent with a steady book.', perks: ['Up to 300 homes', 'Daily Today list', 'Home reports by email'], href: '/sign-up', cta: 'Start Solo', main: true },
  { name: 'Pro', price: '$99', unit: '/month', line: 'For agents with a large past-client list.', perks: ['Up to 1,000 homes', 'Equity ranges', 'Postcards to win back consent'], href: '/sign-up', cta: 'Start Pro' },
  { name: 'Team', price: '$79', unit: '/agent/month', line: 'For teams of three or more.', perks: ['Up to 1,000 homes', 'Assistants and viewers are free', 'Shared compliance log'], href: '/sign-up', cta: 'Start Team' },
  { name: 'Partner', price: '$99', unit: '/month', line: 'For mortgage professionals who co-sponsor agents.', perks: ['Share the cost of updates', 'Renewal leads from agents you sponsor'], href: '/sign-up', cta: 'Start Partner' },
] as const;

export default function Pricing() {
  return (
    <>
      <MarketingNav />
      <main className="mx-auto grid max-w-5xl gap-8 px-5 pb-24 pt-8 md:px-8">
        <header className="grid gap-2 text-center">
          <h1 className="text-4xl font-semibold tracking-tight">Simple pricing</h1>
          <p className="text-lg text-muted-foreground">Start free. Prices are in Canadian dollars; sales tax is added for your province.</p>
        </header>
        <div className="grid gap-5 md:grid-cols-3">
          {PLANS.map((p) => (
            <Card key={p.name} className="grid content-between gap-6 p-6">
              <div className="grid gap-3">
                <h2 className="text-xl font-semibold">{p.name}</h2>
                <div className="text-3xl font-semibold">{p.price}<span className="text-[15px] font-normal text-muted-foreground"> {p.unit}</span></div>
                <p className="text-muted-foreground">{p.line}</p>
                <ul className="grid gap-2 pt-1">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2 text-[15px]"><Check className="mt-0.5 text-success" />{perk}</li>
                  ))}
                </ul>
              </div>
              <Button asChild variant={'main' in p ? 'primary' : 'secondary'} size="md" block><a href={p.href}>{p.cta}</a></Button>
            </Card>
          ))}
        </div>
      </main>
    </>
  );
}

/** Landing page: brand, one headline, one sentence, one main action. */
import { ArrowRight } from 'lucide-react';
import { Orb } from '@/components/keyline/orb';
import { MarketingNav } from '@/components/keyline/marketing-nav';
import { Button } from '@/components/ui/button';

export default function Landing() {
  return (
    <>
      <MarketingNav />
      <main className="mx-auto grid max-w-3xl justify-items-center gap-6 px-5 pb-24 pt-16 text-center md:pt-24">
        <Orb size={96} breathe />
        <p className="text-lg font-semibold tracking-tight text-violet">Keyline</p>
        <h1 className="text-balance text-4xl font-semibold leading-tight tracking-tight md:text-5xl">
          Who in your past-client list renews in 2027, and who can you legally contact?
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
          Keyline watches your clients&apos; homes and mortgage renewals, and tells you each morning who to reach out to and how you&apos;re allowed to.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button asChild variant="primary" size="lg">
            <a href="/sign-up">Start free <ArrowRight /></a>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <a href="/pricing">See pricing</a>
          </Button>
        </div>
      </main>
    </>
  );
}

import { Orb } from './orb';
import { Button } from '@/components/ui/button';

/** Top bar for the public site: brand on the left, two quiet links and sign-in on the right. */
export function MarketingNav() {
  return (
    <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-5 md:px-8">
      <a href="/" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
        <Orb size={28} />
        Keyline
      </a>
      <nav className="flex items-center gap-1.5">
        <Button asChild variant="ghost" size="sm"><a href="/radar">Free Radar</a></Button>
        <Button asChild variant="ghost" size="sm"><a href="/pricing">Pricing</a></Button>
        <Button asChild variant="ghost" size="sm"><a href="/sign-in">Sign in</a></Button>
      </nav>
    </header>
  );
}

import { Page } from '@/components/keyline/page';
import { requireActor } from '@/lib/session';
import { MatchingLive } from './live';

export const dynamic = 'force-dynamic';

export default async function Matching() {
  await requireActor();
  return <Page title="Matching homes" back={{ href: '/people', label: 'People' }} width="lg"><MatchingLive /></Page>;
}

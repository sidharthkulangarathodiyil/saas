import { Page } from '@/components/keyline/page';
import { requireActor } from '@/lib/session';
import { isContactUuid } from '@/lib/contact-access';
import { MatchingLive } from './live';

export const dynamic = 'force-dynamic';

export default async function Matching({searchParams}: {searchParams: Promise<{focus?:string}>}) {
  await requireActor();
  const {focus} = await searchParams;
  return <Page title="Home matches" back={{ href: '/people/reports', label: 'Home reports' }} width="lg"><MatchingLive focus={isContactUuid(focus)?focus:undefined}/></Page>;
}

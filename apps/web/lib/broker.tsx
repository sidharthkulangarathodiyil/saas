import { redirect } from 'next/navigation';
import { can, type Action, type Actor } from '@keyline/core';
import { requireActor } from './session';

/** Brokerage console guard: broker of record (and office managers where allowed). */
export async function requireBroker(action: Action): Promise<Actor> {
  const a = await requireActor();
  if (!can(a, action)) redirect('/today');
  return a;
}

/** Shared class names for the brokerage console (design tokens only, no hex). */
export const S = {
  main: 'kl-rise mx-auto grid max-w-6xl gap-6 px-5 py-10 md:px-8 md:py-12',
  h1: 'text-[32px] font-semibold leading-10 tracking-tight',
  sub: 'mt-1.5 text-[17px] text-muted-foreground',
  card: 'overflow-x-auto rounded-xl bg-card px-6 py-2 shadow-card',
  th: 'border-b border-accent px-2.5 py-3 text-left text-[13px] font-medium text-muted-foreground',
  td: 'border-b border-accent px-2.5 py-3.5 text-[15px]',
  nav: 'flex flex-wrap gap-2',
} as const;

export { BrokerNav } from './broker-nav';

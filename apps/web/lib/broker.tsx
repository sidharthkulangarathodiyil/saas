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
  main: 'kl-rise mx-auto grid max-w-6xl gap-6 px-4 py-6 md:px-6 md:py-8',
  h1: 'text-2xl font-semibold tracking-tight',
  sub: 'mt-1 text-sm text-muted-foreground',
  card: 'overflow-x-auto rounded-xl bg-card px-6 py-2 shadow-card',
  th: 'border-b border-accent px-2.5 py-3 text-left text-[13px] font-medium text-muted-foreground',
  td: 'border-b border-accent px-2.5 py-3.5 text-[15px]',
  nav: 'flex flex-wrap gap-2',
} as const;

export { BrokerNav } from './broker-nav';

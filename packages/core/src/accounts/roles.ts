/**
 * Who can do what. One function, used by every API route and server action.
 * Tenancy: organization (brokerage or solo agent) → office → member.
 * Homeowners are portal users tied to one agent; they never see the agent app.
 */
export type Role =
  | 'broker_of_record'   // brokerage owner/admin: brand, seats, approvals, contacts rule, compliance log
  | 'office_manager'     // one office: agents, approvals for that office
  | 'agent'              // licensed REALTOR®: own people, sending, own board data
  | 'team_lead'          // agent who owns a team plan
  | 'assistant'          // works on a lead's people, sends in the lead's name, no own book
  | 'viewer'             // read-only
  | 'homeowner';         // portal only

export type Action =
  | 'people.read' | 'people.write' | 'people.import' | 'people.merge'
  | 'message.send' | 'message.compose'
  | 'value.review'
  | 'print.order'
  | 'settings.own' | 'billing.manage'
  | 'team.invite'
  | 'brokerage.brand' | 'brokerage.seats' | 'brokerage.approvals' | 'brokerage.contacts_rule'
  | 'brokerage.transfer_contacts' | 'compliance.log.read' | 'compliance.log.export'
  | 'portal.own_home';

export interface Actor {
  userId: string;
  orgId: string;
  officeId?: string;
  role: Role;
  /** For assistants: the agent whose book they work on. */
  worksForUserId?: string;
}

export interface Target {
  orgId: string;
  officeId?: string;
  /** Agent who owns the person/record, when the action touches one. */
  ownerUserId?: string;
}

const AGENT_ACTIONS: Action[] = [
  'people.read', 'people.write', 'people.import', 'people.merge', 'message.send', 'message.compose',
  'value.review', 'print.order', 'settings.own', 'billing.manage',
];

const BY_ROLE: Record<Role, Action[]> = {
  broker_of_record: [
    'people.read', 'brokerage.brand', 'brokerage.seats', 'brokerage.approvals', 'brokerage.contacts_rule',
    'brokerage.transfer_contacts', 'compliance.log.read', 'compliance.log.export', 'billing.manage', 'team.invite',
  ],
  office_manager: ['people.read', 'brokerage.approvals', 'compliance.log.read', 'team.invite'],
  agent: AGENT_ACTIONS,
  team_lead: [...AGENT_ACTIONS, 'team.invite'],
  assistant: ['people.read', 'people.write', 'people.import', 'message.compose', 'message.send', 'value.review', 'print.order'],
  viewer: ['people.read'],
  homeowner: ['portal.own_home'],
};

/** Actions an agent's own book is required for (not brokerage-wide). */
const BOOK_SCOPED = new Set<Action>([
  'people.write', 'people.import', 'people.merge', 'message.send', 'message.compose', 'value.review', 'print.order',
]);

export function can(actor: Actor, action: Action, target?: Target): boolean {
  if (!BY_ROLE[actor.role].includes(action)) return false;
  if (!target) return true;
  if (target.orgId !== actor.orgId) return false; // never cross tenants
  if (actor.role === 'office_manager' && target.officeId && target.officeId !== actor.officeId) return false;
  if (BOOK_SCOPED.has(action) && target.ownerUserId) {
    const book = actor.role === 'assistant' ? actor.worksForUserId : actor.userId;
    if (target.ownerUserId !== book) return false;
  }
  if (actor.role === 'viewer' && target.ownerUserId && actor.worksForUserId && target.ownerUserId !== actor.worksForUserId) return false;
  return true;
}

export type ContactBookScope =
  | { kind: 'org' }
  | { kind: 'office'; officeId: string }
  | { kind: 'book'; ownerUserId: string }
  | { kind: 'none' };

/** Record-level visibility is narrower than tenant RLS or a role's general permission to open People. */
export function contactBookScope(actor: Actor): ContactBookScope {
  switch (actor.role) {
    case 'broker_of_record': return { kind: 'org' };
    case 'office_manager': return actor.officeId ? { kind: 'office', officeId: actor.officeId } : { kind: 'none' };
    case 'agent':
    case 'team_lead': return { kind: 'book', ownerUserId: actor.userId };
    case 'assistant':
    case 'viewer': return actor.worksForUserId ? { kind: 'book', ownerUserId: actor.worksForUserId } : { kind: 'none' };
    default: return { kind: 'none' };
  }
}

export type ContactAction = Extract<Action, `people.${string}` | `message.${string}` | 'value.review'>;

/** Check the actual assigned owner and office of an existing contact, not values supplied by a form. */
export function canAccessContact(actor: Actor, action: ContactAction, target: Target): boolean {
  if (!can(actor, action, target)) return false;
  const scope = contactBookScope(actor);
  switch (scope.kind) {
    case 'org': return true;
    case 'office': return target.officeId === scope.officeId;
    case 'book': return target.ownerUserId === scope.ownerUserId;
    case 'none': return false;
  }
}

/** Seats are used by licensed members only; assistants and viewers are free. */
export function usesSeat(role: Role): boolean {
  return role === 'agent' || role === 'team_lead';
}

export function seatsUsed(roles: Role[]): number {
  return roles.filter(usesSeat).length;
}

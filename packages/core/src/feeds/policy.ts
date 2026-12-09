/**
 * Display permissions for MLS® feed data.
 *
 * IDX: active listings, for public advertising display with attribution.
 * VOW: adds sold, expired and other data, shown only to logged-in,
 *      registered VOW users with a brokerage relationship.
 *
 * Every piece of feed-derived data is checked here before it reaches any
 * surface. Defaults are deliberately conservative. Loosen them ONLY to match
 * the written terms of your board agreements, and record the clause in
 * `basis` so the decision is auditable.
 */

export type Feed = 'idx' | 'vow';

export type DataClass =
  | 'active_listing'      // listing currently for sale
  | 'sold'                // sold price/date, sold history
  | 'off_market'          // expired, terminated, withdrawn, suspended
  | 'derived_value'       // our value range computed from feed data
  | 'aggregate_stat';     // area statistics (median price, days on market)

export type Surface =
  | 'public_web'          // anyone, no login
  | 'email'               // monthly update / any email
  | 'sms'
  | 'vow_portal'          // logged-in registered VOW user (homeowner or buyer)
  | 'agent_app'           // licensed agent of the participating brokerage
  | 'internal_model';     // used inside models, never displayed

export interface FeedPolicy {
  feed: Feed;
  allowed: Partial<Record<DataClass, Surface[]>>;
  /** Text shown next to listing data (listing brokerage, board disclaimer). */
  attributionRequired: boolean;
  /** Agreement clause or note backing these permissions. */
  basis: string;
}

export const DEFAULT_IDX_POLICY: FeedPolicy = {
  feed: 'idx',
  allowed: {
    active_listing: ['public_web', 'vow_portal', 'agent_app'],
  },
  attributionRequired: true,
  basis: 'Conservative default: IDX active listings for display with attribution. Confirm email use in agreement.',
};

export const DEFAULT_VOW_POLICY: FeedPolicy = {
  feed: 'vow',
  allowed: {
    active_listing: ['vow_portal', 'agent_app'],
    sold: ['vow_portal', 'agent_app'],
    off_market: ['vow_portal', 'agent_app'],
    derived_value: ['vow_portal', 'agent_app'],
    aggregate_stat: ['vow_portal', 'agent_app'],
  },
  attributionRequired: true,
  basis: 'Conservative default: VOW data only behind login. Email/SMS display of derived values and internal_model use require written confirmation in the agreement.',
};

export interface Decision {
  allowed: boolean;
  reason: string;
}

export function canShow(policy: FeedPolicy, dataClass: DataClass, surface: Surface): Decision {
  const surfaces = policy.allowed[dataClass] ?? [];
  return surfaces.includes(surface)
    ? { allowed: true, reason: `${policy.feed.toUpperCase()} ${dataClass} allowed on ${surface}: ${policy.basis}` }
    : { allowed: false, reason: `${policy.feed.toUpperCase()} ${dataClass} not allowed on ${surface} under current policy.` };
}

/**
 * Data derived from several feeds is only as permissive as the strictest
 * source: every source must allow the surface.
 */
export function canShowDerived(sources: Array<{ policy: FeedPolicy; dataClass: DataClass }>, surface: Surface): Decision {
  for (const s of sources) {
    const d = canShow(s.policy, s.dataClass, surface);
    if (!d.allowed) return d;
  }
  return { allowed: true, reason: 'All sources allow this surface.' };
}

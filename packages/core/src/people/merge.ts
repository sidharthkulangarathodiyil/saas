/**
 * Merging two records for the same person. The agent picks field values;
 * permissions are never picked: a "no" on either record always wins.
 */
export interface Permissions {
  /** Express consent date for email, if any (ISO). */
  emailExpressAt?: string;
  /** Implied consent expiry for email, if any (ISO). */
  emailImpliedUntil?: string;
  emailUnsubscribed: boolean;
  smsStopped: boolean;
  /** Asked not to be called (internal do-not-call list). */
  doNotCall: boolean;
}

export interface PersonRecord {
  id: string;
  fields: Record<string, string | undefined>;
  emails: string[];
  phones: string[];
  permissions: Permissions;
}

export type Picks = Record<string, 'a' | 'b'>;

const earliest = (x?: string, y?: string) => (!x ? y : !y ? x : x < y ? x : y);
const latest = (x?: string, y?: string) => (!x ? y : !y ? x : x > y ? x : y);

export function mergePermissions(a: Permissions, b: Permissions): Permissions {
  return {
    emailExpressAt: earliest(a.emailExpressAt, b.emailExpressAt),
    emailImpliedUntil: latest(a.emailImpliedUntil, b.emailImpliedUntil),
    emailUnsubscribed: a.emailUnsubscribed || b.emailUnsubscribed,
    smsStopped: a.smsStopped || b.smsStopped,
    doNotCall: a.doNotCall || b.doNotCall,
  };
}

export function mergePeople(a: PersonRecord, b: PersonRecord, picks: Picks): PersonRecord & { mergedFrom: string[] } {
  const fields: Record<string, string | undefined> = {};
  for (const k of new Set([...Object.keys(a.fields), ...Object.keys(b.fields)])) {
    const pick = picks[k] ?? (a.fields[k] ? 'a' : 'b');
    fields[k] = (pick === 'a' ? a.fields[k] : b.fields[k]) ?? a.fields[k] ?? b.fields[k];
  }
  const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim().toLowerCase()).filter(Boolean))];
  return {
    id: a.id,
    fields,
    emails: uniq([...a.emails, ...b.emails]),
    phones: uniq([...a.phones, ...b.phones]),
    permissions: mergePermissions(a.permissions, b.permissions),
    mergedFrom: [a.id, b.id],
  };
}

/** Likely duplicates: same normalised phone, or same email. */
export function looksLikeSamePerson(a: PersonRecord, b: PersonRecord): boolean {
  const digits = (p: string) => p.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const pa = new Set(a.phones.map(digits).filter((p) => p.length === 10));
  if (b.phones.map(digits).some((p) => pa.has(p))) return true;
  const ea = new Set(a.emails.map((e) => e.trim().toLowerCase()));
  return b.emails.some((e) => ea.has(e.trim().toLowerCase()));
}

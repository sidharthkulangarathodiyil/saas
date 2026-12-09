/**
 * Column auto-detection and field normalization for past-client uploads.
 * Never guesses silently: ambiguous values come back flagged for the user.
 */

export type FieldKey =
  | 'firstName' | 'lastName' | 'fullName' | 'email' | 'phone'
  | 'address' | 'unit' | 'city' | 'province' | 'postalCode'
  | 'closingDate' | 'purchasePrice' | 'side';

const SYNONYMS: Record<FieldKey, string[]> = {
  firstName: ['first name', 'firstname', 'first', 'given name'],
  lastName: ['last name', 'lastname', 'last', 'surname', 'family name'],
  fullName: ['name', 'full name', 'client', 'client name', 'contact'],
  email: ['email', 'e-mail', 'email address'],
  phone: ['phone', 'mobile', 'cell', 'phone number', 'cell phone', 'telephone'],
  address: ['address', 'street', 'street address', 'property address', 'address 1'],
  unit: ['unit', 'suite', 'apt', 'address 2'],
  city: ['city', 'municipality', 'town'],
  province: ['province', 'prov', 'state'],
  postalCode: ['postal code', 'postal', 'postcode', 'zip', 'zip code'],
  closingDate: ['closing date', 'close date', 'closed', 'closing', 'possession date', 'completion date'],
  purchasePrice: ['purchase price', 'sale price', 'sold price', 'price', 'sold for'],
  side: ['side', 'represented', 'buyer/seller', 'client type'],
};

const norm = (s: string) => s.toLowerCase().replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Maps file headers to known fields. Exact synonym matches only; the user confirms in the UI. */
export function detectColumns(headers: string[]): Partial<Record<FieldKey, string>> {
  const map: Partial<Record<FieldKey, string>> = {};
  const used = new Set<string>();
  for (const [key, syns] of Object.entries(SYNONYMS) as [FieldKey, string[]][]) {
    const hit = headers.find((h) => !used.has(h) && syns.includes(norm(h)));
    if (hit) {
      map[key] = hit;
      used.add(hit);
    }
  }
  return map;
}

export interface Parsed<T> {
  value: T | null;
  ambiguous?: boolean;
  error?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
function validYMD(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Parses dates to ISO. Accepts YYYY-MM-DD, YYYY/MM/DD, and NN/NN/YYYY.
 * For NN/NN/YYYY, if both parts are <= 12 the date is ambiguous unless a
 * `dayFirst` preference is given (set once per file by the user).
 */
export function parseDate(raw: string, dayFirst?: boolean): Parsed<string> {
  const s = raw.trim();
  if (!s) return { value: null };
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return validYMD(y, mo, d) ? { value: `${y}-${pad(mo)}-${pad(d)}` } : { value: null, error: 'Invalid date' };
  }
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]), y = Number(m[3]);
    let mo: number, d: number;
    if (a > 12 && b <= 12) [d, mo] = [a, b];
    else if (b > 12 && a <= 12) [mo, d] = [a, b];
    else if (a <= 12 && b <= 12) {
      if (dayFirst === undefined) return { value: null, ambiguous: true, error: 'Day/month order unclear' };
      [d, mo] = dayFirst ? [a, b] : [b, a];
    } else return { value: null, error: 'Invalid date' };
    return validYMD(y, mo, d) ? { value: `${y}-${pad(mo)}-${pad(d)}` } : { value: null, error: 'Invalid date' };
  }
  return { value: null, error: 'Unrecognized date format' };
}

/** Parses "$1,250,000", "1.25M", "850k", "849 900". */
export function parseMoney(raw: string): Parsed<number> {
  const s = raw.trim().toLowerCase().replace(/[$\s,]/g, '').replace(/cad$/, '');
  if (!s) return { value: null };
  const m = /^(\d+(?:\.\d+)?)(k|m)?$/.exec(s);
  if (!m) return { value: null, error: 'Unrecognized amount' };
  const n = Number(m[1]) * (m[2] === 'm' ? 1_000_000 : m[2] === 'k' ? 1_000 : 1);
  return n > 0 ? { value: Math.round(n) } : { value: null, error: 'Amount must be positive' };
}

const POSTAL = /^([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])\s?(\d[ABCEGHJ-NPRSTV-Z]\d)$/i;

export function parsePostalCode(raw: string): Parsed<string> {
  const m = POSTAL.exec(raw.trim());
  return m ? { value: `${m[1]!.toUpperCase()} ${m[2]!.toUpperCase()}` } : { value: null, error: 'Invalid Canadian postal code' };
}

/** North American numbers to E.164 (+1XXXXXXXXXX). */
export function parsePhone(raw: string): Parsed<string> {
  const digits = raw.replace(/\D/g, '');
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (ten.length !== 10 || /^[01]/.test(ten) || /^\d{3}[01]/.test(ten)) {
    return digits ? { value: null, error: 'Invalid phone number' } : { value: null };
  }
  return { value: `+1${ten}` };
}

export function parseEmail(raw: string): Parsed<string> {
  const s = raw.trim().toLowerCase();
  if (!s) return { value: null };
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? { value: s } : { value: null, error: 'Invalid email' };
}

const PROVINCES: Record<string, string> = {
  on: 'ON', ontario: 'ON', bc: 'BC', 'british columbia': 'BC', ab: 'AB', alberta: 'AB',
  qc: 'QC', quebec: 'QC', 'québec': 'QC', mb: 'MB', manitoba: 'MB', sk: 'SK', saskatchewan: 'SK',
  ns: 'NS', 'nova scotia': 'NS', nb: 'NB', 'new brunswick': 'NB', nl: 'NL', 'newfoundland and labrador': 'NL',
  pe: 'PE', pei: 'PE', 'prince edward island': 'PE', yt: 'YT', yukon: 'YT', nt: 'NT', 'northwest territories': 'NT', nu: 'NU', nunavut: 'NU',
};

export function parseProvince(raw: string): Parsed<string> {
  const v = PROVINCES[norm(raw)];
  return v ? { value: v } : raw.trim() ? { value: null, error: 'Unknown province' } : { value: null };
}

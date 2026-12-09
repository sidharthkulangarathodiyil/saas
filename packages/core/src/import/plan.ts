/**
 * Turns an uploaded past-client file into rows ready to save, plus the questions for the
 * "Import problems" screen. Pure: no database. The server action saves what this returns.
 */
import { parseCsv } from './csv.js';
import { detectColumns, parseDate, parseEmail, parseMoney, parsePhone, parsePostalCode, parseProvince, type FieldKey } from './normalize.js';

export interface PlannedPerson {
  line: number;
  firstName?: string; lastName?: string;
  email?: string; phone?: string;
  address?: string; unit?: string; city?: string; province?: string; postalCode?: string;
  closingDate?: string; purchasePrice?: number;
  /** Past client with a closing date → implied consent from the transaction (CASL: 2 years). */
  consentBasis?: 'implied_ebr_transaction';
}

export interface ImportProblem { line: number; field: FieldKey | 'contact'; message: string; raw?: string }

export interface ImportPlan {
  columns: Partial<Record<FieldKey, string>>;
  ready: PlannedPerson[];
  problems: ImportProblem[];
  duplicatesInFile: number;
  /** True when some dates could be day/month or month/day and the user hasn't said which. */
  needsDayFirst: boolean;
}

export function planImport(text: string, opts: { dayFirst?: boolean; columns?: Partial<Record<FieldKey, string>> } = {}): ImportPlan {
  const csv = parseCsv(text);
  const columns = opts.columns ?? detectColumns(csv.headers);
  const get = (row: Record<string, string>, k: FieldKey) => {
    const h = columns[k];
    const v = h ? row[h] : undefined;
    return v && v.trim() ? v.trim() : undefined;
  };
  const ready: PlannedPerson[] = [];
  const problems: ImportProblem[] = csv.errors.map((e) => ({ line: e.line, field: 'contact', message: e.message }));
  const seen = new Set<string>();
  let dupes = 0;
  let needsDayFirst = false;

  csv.rows.forEach((row, i) => {
    const line = i + 2; // header is line 1
    const p: PlannedPerson = { line };
    const before = problems.length;

    let first = get(row, 'firstName'), last = get(row, 'lastName');
    const full = get(row, 'fullName');
    if (!first && !last && full) {
      const parts = full.split(/\s+/);
      first = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0];
      last = parts.length > 1 ? parts[parts.length - 1] : undefined;
    }
    if (first) p.firstName = first;
    if (last) p.lastName = last;

    const field = <T>(k: FieldKey, fn: (raw: string) => { value: T | null; ambiguous?: boolean; error?: string }, set: (v: T) => void) => {
      const raw = get(row, k);
      if (!raw) return;
      const r = fn(raw);
      if (r.ambiguous) { needsDayFirst = true; problems.push({ line, field: k, message: 'Day and month could be either way round', raw }); return; }
      if (r.value === null || r.error) { problems.push({ line, field: k, message: r.error ?? "Couldn't read this", raw }); return; }
      set(r.value);
    };
    field('email', parseEmail, (v) => (p.email = v));
    field('phone', parsePhone, (v) => (p.phone = v));
    field('postalCode', parsePostalCode, (v) => (p.postalCode = v));
    field('province', parseProvince, (v) => (p.province = v));
    field('closingDate', (raw) => parseDate(raw, opts.dayFirst), (v) => (p.closingDate = v));
    field('purchasePrice', parseMoney, (v) => (p.purchasePrice = v));
    const addr = get(row, 'address'); if (addr) p.address = addr;
    const unit = get(row, 'unit'); if (unit) p.unit = unit;
    const city = get(row, 'city'); if (city) p.city = city;

    if (!p.firstName && !p.lastName && !p.email) problems.push({ line, field: 'contact', message: 'No name or email' });
    if (!p.email && !p.phone && !p.address) problems.push({ line, field: 'contact', message: 'No way to reach them (no email, phone or address)' });
    if (p.closingDate) p.consentBasis = 'implied_ebr_transaction';

    const key = p.email ?? (p.phone ? `p:${p.phone}` : undefined);
    if (key) { if (seen.has(key)) { dupes++; return; } seen.add(key); }
    if (problems.length === before) ready.push(p);
  });

  return { columns, ready, problems, duplicatesInFile: dupes, needsDayFirst };
}

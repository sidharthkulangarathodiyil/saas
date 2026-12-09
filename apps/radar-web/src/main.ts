/**
 * Radar Report (free lead magnet). Runs entirely in the browser: the agent's
 * file is parsed here and never uploaded. Uses the same tested logic as the
 * backend (packages/core).
 */
import {
  parseCsv, detectColumns, parseDate, parseEmail, parsePhone, parsePostalCode,
  estimateNextRenewal, cemPermission, callPermission, decideOutreach,
  type FieldKey, type ConsentEvent, type RenewalEstimate, type OutreachDecision,
} from '../../../packages/core/src/index.js';

type Row = Record<string, string>;
interface Computed {
  renewal: RenewalEstimate;
  outreach: OutreachDecision;
  validAddress: boolean;
  dateProblem: 'missing' | 'ambiguous' | 'invalid' | null;
}

const FIELDS: { key: FieldKey | 'consent'; label: string }[] = [
  { key: 'fullName', label: 'Name' }, { key: 'firstName', label: 'First name' }, { key: 'lastName', label: 'Last name' },
  { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' }, { key: 'address', label: 'Street address' },
  { key: 'postalCode', label: 'Postal code' }, { key: 'closingDate', label: 'Closing date' }, { key: 'consent', label: 'Express consent (yes/no)' },
];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const state = {
  headers: [] as string[],
  rows: [] as Row[],
  map: {} as Partial<Record<FieldKey | 'consent', string>>,
  dayFirst: undefined as boolean | undefined,
  sample: false,
  fileName: '',
};

function detectAll(headers: string[]) {
  const m: typeof state.map = { ...detectColumns(headers) };
  const consent = headers.find((h) => /consent|opt.?in|newsletter/i.test(h));
  if (consent) m.consent = consent;
  return m;
}

function compute(asOf: string): Computed[] {
  const get = (r: Row, k: FieldKey | 'consent') => (state.map[k] ? r[state.map[k]!] ?? '' : '');
  return state.rows.map((r) => {
    const rawDate = get(r, 'closingDate');
    const d = parseDate(rawDate, state.dayFirst);
    const closing = d.value;
    const dateProblem = !rawDate.trim() ? 'missing' : d.ambiguous ? 'ambiguous' : d.value ? null : 'invalid';
    const renewal = estimateNextRenewal({ asOf, closingDate: closing });
    const consents: ConsentEvent[] = [];
    if (closing && closing <= asOf) consents.push({ basis: 'implied_ebr_transaction', channel: 'all', date: closing });
    if (/^(y|yes|true|1|x)$/i.test(get(r, 'consent').trim())) consents.push({ basis: 'express', channel: 'all', date: closing && closing <= asOf ? closing : asOf });
    const email = parseEmail(get(r, 'email')).value;
    const phone = parsePhone(get(r, 'phone')).value;
    const validAddress = !!get(r, 'address').trim() && !!parsePostalCode(get(r, 'postalCode')).value;
    const outreach = decideOutreach({
      email: cemPermission(consents, [], 'email', asOf),
      sms: cemPermission(consents, [], 'sms', asOf),
      call: callPermission({ asOf, lastTransactionDate: closing && closing <= asOf ? closing : null }),
      hasEmail: !!email, hasMobile: false, hasPhone: !!phone, hasMailingAddress: validAddress,
    });
    return { renewal, outreach, validAddress, dateProblem };
  });
}

const fmt = (n: number) => n.toLocaleString('en-CA');

function render() {
  const asOf = today();
  const c = compute(asOf);
  const n = c.length;
  const within = (x: Computed, m: number) => x.renewal.monthsUntil != null && x.renewal.monthsUntil <= m;
  const r12 = c.filter((x) => within(x, 12));
  const r24 = c.filter((x) => within(x, 24));
  const electronic = (x: Computed) => x.outreach.allowed.includes('email') || x.outreach.allowed.includes('sms');
  const canMessage = c.filter(electronic).length;
  const recovery = c.filter((x) => x.outreach.needsConsentRecovery).length;

  $('k12').textContent = fmt(r12.length);
  $('k24').textContent = fmt(r24.length);
  $('kmsg').textContent = fmt(canMessage);
  $('krec').textContent = fmt(recovery);
  $('k12s').textContent = n ? `${Math.round((r12.length / n) * 100)}% of ${fmt(n)} clients` : '';
  $('kmsgs').textContent = n ? `${Math.round((canMessage / n) * 100)}% of your list` : '';
  $('source').textContent = state.sample
    ? 'Sample list of 120 made-up clients. Load your own file to see your numbers.'
    : `${state.fileName}: ${fmt(n)} rows, read in this browser only.`;

  // Timeline: next 24 months, stacked by whether you can email/text today.
  const start = new Date(); start.setDate(1);
  const months = Array.from({ length: 24 }, (_, i) => { const d = new Date(start.getFullYear(), start.getMonth() + i, 1); return { key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, label: MONTHS[d.getMonth()]!, year: d.getFullYear(), jan: d.getMonth() === 0 || i === 0 }; });
  const counts = months.map((m) => {
    const hits = c.filter((x) => x.renewal.renewalMonth === m.key);
    return { ...m, ok: hits.filter(electronic).length, other: hits.filter((x) => !electronic(x)).length };
  });
  const max = Math.max(1, ...counts.map((m) => m.ok + m.other));
  $('bars').innerHTML = counts.map((m, i) => {
    const t = m.ok + m.other;
    return `<div class="col${i < 12 ? ' near' : ''}" title="${esc(`${m.label} ${m.year}: ${t} renewal${t === 1 ? '' : 's'}`)}">
      <span class="num">${t || ''}</span>
      <div class="stack" style="height:${(t / max) * 100}%"><i class="o" style="flex:${m.other}"></i><i class="k" style="flex:${m.ok}"></i></div>
      <span class="ml${i % 3 ? ' minor' : ''}">${esc(m.label)}${m.jan ? `<b>${m.year}</b>` : ''}</span></div>`;
  }).join('');
  const busiest = counts.slice(0, 12).reduce((a, b) => (b.ok + b.other > a.ok + a.other ? b : a), counts[0]!);
  $('finding').textContent = r12.length
    ? `${fmt(r12.length)} of your past clients likely renew in the next 12 months. The busiest month is ${busiest.label} ${busiest.year}.`
    : 'No renewals found in the next 12 months. Check that the closing date column is mapped.';

  // Reach among the 12-month renewals.
  const reach = [
    { label: 'Email or text allowed today', v: r12.filter(electronic).length, cls: 'k' },
    { label: 'Call allowed (recent client)', v: r12.filter((x) => !electronic(x) && x.outreach.allowed.includes('call')).length, cls: 'b' },
    { label: 'Call after a do-not-call list check', v: r12.filter((x) => !electronic(x) && !x.outreach.allowed.includes('call') && x.outreach.callNeedsDnclCheck).length, cls: 'b2' },
    { label: 'Postcard only (no valid email/phone consent)', v: r12.filter((x) => !electronic(x) && !x.outreach.callNeedsDnclCheck && x.outreach.allowed.includes('mail')).length, cls: 'o' },
    { label: 'No usable contact details', v: r12.filter((x) => x.outreach.primary === 'none').length, cls: 'g' },
  ];
  const rmax = Math.max(1, ...reach.map((x) => x.v));
  $('reach').innerHTML = reach.map((x) => `<div class="row"><span>${esc(x.label)}</span><div class="track"><i class="${x.cls}" style="width:${(x.v / rmax) * 100}%"></i></div><b>${fmt(x.v)}</b></div>`).join('');

  // Data check.
  const amb = c.filter((x) => x.dateProblem === 'ambiguous').length;
  const checks = [
    ['Rows read', fmt(n)],
    ['Valid street address and postal code', fmt(c.filter((x) => x.validAddress).length)],
    ['Closing date found', fmt(c.filter((x) => !x.dateProblem).length)],
    ['Closing date missing', fmt(c.filter((x) => x.dateProblem === 'missing').length)],
    ['Date order unclear (e.g. 04/05/2022)', fmt(amb)],
    ['Unreadable dates', fmt(c.filter((x) => x.dateProblem === 'invalid').length)],
    ['Express consent marked', state.map.consent ? fmt(state.rows.filter((r) => /^(y|yes|true|1|x)$/i.test((r[state.map.consent!] ?? '').trim())).length) : 'No column'],
  ];
  $('checks').innerHTML = checks.map(([k, v]) => `<tr><td>${esc(k!)}</td><td class="r">${esc(v!)}</td></tr>`).join('');
  $('order').hidden = amb === 0 && state.dayFirst === undefined;
  ($('dayfirst') as HTMLSelectElement).value = state.dayFirst === undefined ? '' : state.dayFirst ? 'd' : 'm';

  // Column mapping.
  $('mapping').innerHTML = FIELDS.map((f) => `<label class="map"><span>${esc(f.label)}</span><select id="map-${f.key}" data-k="${f.key}"><option value="">Not in file</option>${state.headers.map((h) => `<option${state.map[f.key] === h ? ' selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('');
}

function load(text: string, name: string, sample: boolean) {
  const p = parseCsv(text);
  if (!p.headers.length || !p.rows.length) { showError('That file has no rows. Save it as CSV with a header row and try again.'); return; }
  state.headers = p.headers; state.rows = p.rows; state.map = detectAll(p.headers);
  state.dayFirst = undefined; state.sample = sample; state.fileName = name;
  showError('');
  render();
}

function showError(msg: string) { const e = $('err'); e.textContent = msg; e.hidden = !msg; }

function readFile(f: File) {
  if (!/\.(csv|txt)$/i.test(f.name)) { showError('Please export your list as a .csv file (Excel: File > Save As > CSV).'); return; }
  if (f.size > 10 * 1024 * 1024) { showError('That file is over 10 MB. Split it and try again.'); return; }
  f.text().then((t) => load(t, f.name, false)).catch(() => showError('Could not read that file.'));
}

function sampleCsv(): string {
  const streets = ['Maple Ave', 'Birchmount Rd', 'Lakeshore Blvd W', 'Queen St E', 'Bathurst St', 'Elm Cres', 'Danforth Ave', 'Kingsway', 'Roncesvalles Ave', 'Pape Ave'];
  const first = ['Priya', 'Daniel', 'Mei', 'Omar', 'Sofia', 'Liam', 'Aisha', 'Noah', 'Grace', 'Arjun', 'Chloe', 'Mateo'];
  const last = ['Shah', 'Nguyen', 'Chen', 'Haddad', 'Rossi', 'Walsh', 'Khan', 'Martin', 'Okafor', 'Patel', 'Tremblay', 'Silva'];
  const pcs = ['M6H 1A1', 'M1K 3X2', 'M8V 1A3', 'M4M 1J5', 'M5R 2Z8', 'M4C 1M1', 'M8X 2T7', 'M6R 2L4', 'M4K 3S9', 'M5T 2B1'];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = ['First Name,Last Name,Email,Cell,Property Address,Postal Code,Close Date,Consent'];
  for (let i = 0; i < 120; i++) {
    const y = 2012 + Math.floor(rnd() * 14), m = 1 + Math.floor(rnd() * 12), d = 1 + Math.floor(rnd() * 28);
    const date = rnd() < 0.06 ? '' : rnd() < 0.15 ? `${pad(d)}/${pad(m)}/${y}` : `${y}-${pad(m)}-${pad(d)}`;
    const f = first[i % first.length]!, l = last[(i * 7) % last.length]!;
    rows.push([f, l, rnd() < 0.9 ? `${f}.${l}${i}@example.com`.toLowerCase() : '', rnd() < 0.8 ? `416-555-${String(1000 + i).slice(-4)}` : '',
      `${10 + Math.floor(rnd() * 300)} ${streets[i % streets.length]}`, rnd() < 0.95 ? pcs[i % pcs.length] : '', date, rnd() < 0.18 ? 'yes' : ''].join(','));
  }
  return rows.join('\n');
}

{
  const input = $('file') as HTMLInputElement;
  input.addEventListener('change', () => { const f = input.files?.[0]; if (f) readFile(f); input.value = ''; });
  const drop = $('drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer?.files?.[0]; if (f) readFile(f); });
  $('sample').addEventListener('click', () => load(sampleCsv(), 'Sample list', true));
  $('mapping').addEventListener('change', (e) => {
    const s = e.target as HTMLSelectElement; const k = s.dataset.k as FieldKey | 'consent';
    if (s.value) state.map[k] = s.value; else delete state.map[k];
    render();
  });
  $('dayfirst').addEventListener('change', (e) => { const v = (e.target as HTMLSelectElement).value; state.dayFirst = v === '' ? undefined : v === 'd'; render(); });
  $('copy').addEventListener('click', () => {
    const txt = `${$('finding').textContent}\nRenewing in 24 months: ${$('k24').textContent}\nCan email or text today: ${$('kmsg').textContent}\nNeed consent first: ${$('krec').textContent}`;
    navigator.clipboard.writeText(txt).then(() => { $('copy').textContent = 'Copied'; setTimeout(() => ($('copy').textContent = 'Copy summary'), 1600); }).catch(() => { $('copy').textContent = 'Copy blocked here'; });
  });
  $('gate').addEventListener('submit', (e) => {
    e.preventDefault();
    const em = parseEmail(($('gemail') as HTMLInputElement).value);
    const out = $('gmsg');
    if (!em.value) { out.textContent = 'Enter a valid email address.'; return; }
    out.textContent = 'Thanks. Accounts open soon; this preview does not send or store anything yet.';
  });
  load(sampleCsv(), 'Sample list', true);
}

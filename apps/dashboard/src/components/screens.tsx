import { useState } from 'react';
import { LIST_LABELS, type OpportunityList } from '../../../../packages/core/src/index.js';
import { draftMessage, money, monthLabel, type ContactView } from '../model.js';
import { ChannelBadge, Empty, Renewal, ScorePill } from './ui.js';

export type Outcome = 'called' | 'messaged' | 'snoozed' | 'not_interested';
const OUTCOME_LABEL: Record<Outcome, string> = { called: 'Called', messaged: 'Texted/emailed', snoozed: 'Snoozed', not_interested: 'Not interested' };

async function copy(text: string, btn: HTMLButtonElement) {
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; } catch { btn.textContent = 'Copy blocked'; }
  setTimeout(() => (btn.textContent = 'Copy draft'), 1500);
}

export function Today({ views, outcomes, onOutcome, onUndo, onOpen, agent }: {
  views: ContactView[]; outcomes: Record<string, Outcome>; onOutcome: (id: string, o: Outcome) => void; onUndo: (id: string) => void; onOpen: (id: string) => void; agent: string;
}) {
  const queue = views.filter((v) => v.outreach.primary !== 'none' && !outcomes[v.c.id] && (v.score.score ?? 0) > 0)
    .sort((a, b) => (b.score.score ?? 0) - (a.score.score ?? 0)).slice(0, 10);
  const done = views.filter((v) => outcomes[v.c.id]);
  const renew6 = views.filter((v) => v.renewal.monthsUntil != null && v.renewal.monthsUntil <= 6).length;
  const alerts = views.filter((v) => v.c.listingEvent).length;
  const msg = views.filter((v) => v.email.allowed || v.sms.allowed).length;
  const rich = views.filter((v) => (v.equity?.equityMid ?? 0) >= 250_000).length;

  return <>
    <div className="head"><h1>{queue.length ? `${queue.length} people to contact today` : 'You’re done for today'}</h1>
      <p className="mute">Ranked by move likelihood. Each shows the channel you may legally use.</p></div>
    <div className="kpis">
      <div className="kpi hot"><b>{renew6}</b><span>Renewing within 6 months</span></div>
      <div className="kpi"><b>{alerts}</b><span>Listing alerts</span></div>
      <div className="kpi"><b>{Math.round((msg / views.length) * 100)}%</b><span>Can email or text today</span></div>
      <div className="kpi"><b>{rich}</b><span>Equity over $250k</span></div>
    </div>
    <ol className="calls">
      {queue.map((v, i) => <li key={v.c.id} className="call">
        <div className="who">
          <span className="rank">{i + 1}</span>
          <div><button className="link name" onClick={() => onOpen(v.c.id)}>{v.name}</button>
            <div className="mute small">{v.c.address}, {v.c.area}</div></div>
          <ScorePill v={v} />
        </div>
        <ul className="reasons">{v.score.reasons.map((r) => <li key={r.key}>{r.text}</li>)}</ul>
        <div className="row-b"><ChannelBadge v={v} /></div>
        <p className="draft">{draftMessage(v, agent)}</p>
        <div className="acts">
          <button className="btn ghost" onClick={(e: any) => copy(draftMessage(v, agent), e.currentTarget)}>Copy draft</button>
          {(['called', 'messaged', 'snoozed', 'not_interested'] as Outcome[]).map((o) => <button key={o} className="btn" onClick={() => onOutcome(v.c.id, o)}>{OUTCOME_LABEL[o]}</button>)}
        </div>
      </li>)}
    </ol>
    {done.length ? <section className="done"><h2>Done today</h2>
      {done.map((v) => <div key={v.c.id} className="done-row"><span>{v.name}</span><span className="mute">{OUTCOME_LABEL[outcomes[v.c.id]!]}</span><button className="link" onClick={() => onUndo(v.c.id)}>Undo</button></div>)}
    </section> : null}
    <p className="foot">Drafts are templates you edit and send yourself; nothing is sent automatically.</p>
  </>;
}

const LIST_ORDER: OpportunityList[] = ['listing_expired', 'listed_elsewhere', 'said_moving', 'cma_requested', 'renewing_6m', 'renewing_12m', 'equity_rich', 'likely_to_move', 'highly_engaged', 'moved', 'needs_consent'];

export function ContactTable({ rows, onOpen }: { rows: ContactView[]; onOpen: (id: string) => void }) {
  if (!rows.length) return <Empty text="No one here right now." />;
  return <div className="scroll"><table className="tbl stack">
    <thead><tr><th>Name</th><th>Area</th><th className="r">Score</th><th>Renewal</th><th className="r">Equity (est.)</th><th>Contact</th></tr></thead>
    <tbody>{rows.map((v) => <tr key={v.c.id} onClick={() => onOpen(v.c.id)} className="click">
      <td><button className="link">{v.name}</button></td><td>{v.c.area}</td><td className="r">{v.score.score ?? '–'}</td>
      <td><Renewal v={v} /></td><td className="r nowrap">{v.equity ? money(v.equity.equityMid) : '–'}</td><td><ChannelBadge v={v} /></td>
    </tr>)}</tbody></table></div>;
}

export function Opportunities({ views, lists, onOpen }: { views: ContactView[]; lists: Record<OpportunityList, string[]>; onOpen: (id: string) => void }) {
  const [sel, setSel] = useState<OpportunityList>('renewing_6m');
  const byId = new Map(views.map((v) => [v.c.id, v]));
  const rows = (lists[sel] ?? []).map((id) => byId.get(id)!).filter(Boolean);
  return <>
    <div className="head"><h1>Opportunity lists</h1><p className="mute">Each list is sorted by move likelihood. Click a name for details.</p></div>
    <div className="chips">{LIST_ORDER.map((k) => <button key={k} className={`chip${k === sel ? ' on' : ''}`} onClick={() => setSel(k)}>{LIST_LABELS[k]} <b>{lists[k]?.length ?? 0}</b></button>)}</div>
    <ContactTable rows={rows} onOpen={onOpen} />
  </>;
}

export function Renewals({ views, onOpen }: { views: ContactView[]; onOpen: (id: string) => void }) {
  const [month, setMonth] = useState<string | null>(null);
  const now = new Date();
  const months = Array.from({ length: 24 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() + i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const counts = months.map((m) => ({ m, n: views.filter((v) => v.renewal.renewalMonth === m).length }));
  const max = Math.max(1, ...counts.map((x) => x.n));
  const rows = views.filter((v) => (month ? v.renewal.renewalMonth === month : v.renewal.monthsUntil != null && v.renewal.monthsUntil <= 12))
    .sort((a, b) => (a.renewal.renewalMonth ?? '9999').localeCompare(b.renewal.renewalMonth ?? '9999') || (b.score.score ?? 0) - (a.score.score ?? 0));
  return <>
    <div className="head"><h1>{views.filter((v) => v.renewal.monthsUntil != null && v.renewal.monthsUntil <= 12).length} renewals in the next 12 months</h1>
      <p className="mute">Estimated from closing dates and 5-year terms; confirmed dates replace estimates. Click a month to filter.</p></div>
    <div className="bars">{counts.map(({ m, n }, i) => <button key={m} className={`bar${i < 12 ? ' near' : ''}${month === m ? ' on' : ''}`} onClick={() => setMonth(month === m ? null : m)} title={`${monthLabel(m)}: ${n}`}>
      <span className="n">{n || ''}</span><i style={{ height: `${(n / max) * 100}%` }} /><span className={`ml${i % 3 ? ' minor' : ''}`}>{monthLabel(m, true).replace(' ', '\n')}</span></button>)}</div>
    <h2 className="sub">{month ? `Renewing ${monthLabel(month)}` : 'Renewing in the next 12 months'}{month ? <button className="link" onClick={() => setMonth(null)}> · show all</button> : null}</h2>
    <ContactTable rows={rows} onOpen={onOpen} />
  </>;
}

export function Consent({ views, asOf, queued, onLog, onQueue, onOpen }: {
  views: ContactView[]; asOf: string; queued: string[]; onLog: (id: string) => void; onQueue: (id: string) => void; onOpen: (id: string) => void;
}) {
  const ok = views.filter((v) => v.email.allowed || v.sms.allowed);
  const soon = Date.parse(asOf) + 60 * 86_400_000;
  const expiring = ok.filter((v) => v.email.expiresOn && Date.parse(v.email.expiresOn) <= soon);
  const need = views.filter((v) => v.outreach.needsConsentRecovery).sort((a, b) => (b.score.score ?? 0) - (a.score.score ?? 0));
  return <>
    <div className="head"><h1>You can email or text {ok.length} of {views.length} clients</h1>
      <p className="mute">CASL: implied consent from a purchase lasts 2 years, and asking for consent by email is itself a message. Recover consent by phone (where allowed) or postcard.</p></div>
    <div className="kpis">
      <div className="kpi"><b>{ok.length}</b><span>Email/text allowed</span></div>
      <div className="kpi warn"><b>{expiring.length}</b><span>Implied consent ends within 60 days</span></div>
      <div className="kpi hot"><b>{need.length}</b><span>Need consent recovery</span></div>
      <div className="kpi"><b>{queued.length}</b><span>Postcards queued</span></div>
    </div>
    {expiring.length ? <><h2 className="sub">Ask for express consent before it expires</h2>
      <div className="scroll"><table className="tbl stack"><thead><tr><th>Name</th><th>Implied consent ends</th><th></th></tr></thead><tbody>
        {expiring.map((v) => <tr key={v.c.id}><td><button className="link" onClick={() => onOpen(v.c.id)}>{v.name}</button></td><td className="nowrap">{v.email.expiresOn}</td><td><button className="btn" onClick={() => onLog(v.c.id)}>Log express consent</button></td></tr>)}
      </tbody></table></div></> : null}
    <h2 className="sub">Needs consent recovery</h2>
    <div className="scroll"><table className="tbl stack"><thead><tr><th>Name</th><th className="r">Score</th><th>Best route</th><th>Actions</th></tr></thead><tbody>
      {need.slice(0, 40).map((v) => <tr key={v.c.id}>
        <td><button className="link" onClick={() => onOpen(v.c.id)}>{v.name}</button></td><td className="r">{v.score.score ?? 0}</td>
        <td>{v.outreach.allowed.includes('call') ? 'Exempt call: ask permission' : v.outreach.callNeedsDnclCheck ? 'Call after DNCL check, or postcard' : 'Postcard with QR opt-in'}</td>
        <td className="acts-cell"><button className="btn" onClick={() => onLog(v.c.id)}>Log verbal consent</button>
          <button className="btn ghost" disabled={queued.includes(v.c.id) || v.c.possiblyMoved} onClick={() => onQueue(v.c.id)}>{queued.includes(v.c.id) ? 'Queued' : v.c.possiblyMoved ? 'Address outdated' : 'Queue postcard'}</button></td></tr>)}
    </tbody></table></div>
    <p className="foot">Logging consent records who, when and how (express consent has no expiry until withdrawn). Postcards send once print-and-mail is connected.</p>
  </>;
}

export function Alerts({ views, onOpen }: { views: ContactView[]; onOpen: (id: string) => void }) {
  const rows = views.filter((v) => v.c.listingEvent || v.c.possiblyMoved || v.c.cmaRequested)
    .sort((a, b) => (b.score.score ?? 0) - (a.score.score ?? 0));
  const text = (v: ContactView) => v.c.listingEvent
    ? v.c.listingEvent.type === 'listed' ? `Listed with ${v.c.listingEvent.brokerage} ${v.c.listingEvent.ageDays} days ago`
      : `Listing ${v.c.listingEvent.type} ${v.c.listingEvent.ageDays} days ago (was with ${v.c.listingEvent.brokerage})`
    : v.c.cmaRequested ? 'Asked for a home valuation' : 'Sold history shows a later sale: probably moved';
  const pri = (v: ContactView) => v.c.listingEvent && v.c.listingEvent.type !== 'listed' ? 'high' : v.c.cmaRequested || v.c.listingEvent ? 'medium' : 'low';
  return <>
    <div className="head"><h1>{rows.length} alerts</h1><p className="mute">From IDX/VOW listing changes and homeowner activity. Expired listings come first: those sellers still want to move.</p></div>
    {rows.length ? <ul className="alerts">{rows.map((v) => <li key={v.c.id} className={`alert ${pri(v)}`}>
      <span className="pri">{pri(v)}</span>
      <div><button className="link name" onClick={() => onOpen(v.c.id)}>{v.name}</button><div>{text(v)}</div><div className="mute small">{v.c.address}, {v.c.area}</div></div>
      <ChannelBadge v={v} /></li>)}</ul> : <Empty text="No alerts." />}
  </>;
}

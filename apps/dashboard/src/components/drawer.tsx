import { draftMessage, money, monthLabel, type ContactView } from '../model.js';
import { ChannelBadge, ScorePill } from './ui.js';

const TYPE: Record<string, string> = { detached: 'Detached', semi: 'Semi-detached', town: 'Townhouse', condo_apt: 'Condo apartment' };

export function Drawer({ v, onClose, onLog, agent }: { v: ContactView; onClose: () => void; onLog: (id: string) => void; agent: string }) {
  const e = v.equity;
  return <div className="veil" onClick={onClose}>
    <aside className="drawer" role="dialog" aria-label={`Details for ${v.name}`} onClick={(ev: any) => ev.stopPropagation()}>
      <div className="dh"><div><h2>{v.name}</h2><p className="mute">{v.c.address}, {v.c.area} · {TYPE[v.c.propertyType]} · {v.c.sqft.toLocaleString('en-CA')} sq ft</p></div>
        <button className="btn ghost" onClick={onClose} aria-label="Close">Close</button></div>

      <section className="ds"><h3>Why now <ScorePill v={v} /></h3>
        {v.score.reasons.length ? <ul className="reasons">{v.score.reasons.map((r) => <li key={r.key}>{r.text}</li>)}</ul> : <p className="mute">No strong signals yet.</p>}</section>

      <section className="ds grid2">
        <div><h3>Estimated value</h3>{v.value ? <>
          <b className="big">{money(v.value.mid)}</b>
          <div className="mute">{money(v.value.low)} to {money(v.value.high)}</div>
          <div className="mute small">From {v.compsUsed} recent nearby sales · confidence {Math.round(v.value.confidenceScore * 100)}%</div></> : <p className="mute">Not enough nearby sales yet.</p>}</div>
        <div><h3>Estimated equity</h3>{e ? <>
          <b className="big">{money(e.equityMid)}</b>
          <div className="mute">{money(e.equityLow)} to {money(e.equityHigh)}</div>
          <div className="mute small">Bought {v.c.closingDate} for {money(v.c.purchasePrice!)} · assumes minimum or 20% down, 25-year amortization</div></> : <p className="mute">Needs closing date and price.</p>}</div>
      </section>

      <section className="ds"><h3>Mortgage renewal</h3>
        {v.renewal.renewalMonth ? <p><b>{monthLabel(v.renewal.renewalMonth)}</b> <span className="mute">({v.renewal.monthsUntil} months · {v.renewal.confidence} confidence)</span><br /><span className="mute small">{v.renewal.note}</span></p> : <p className="mute">{v.renewal.note}</p>}</section>

      {v.explorer ? <section className="ds"><h3>Equity options</h3>
        <div className="mini">
          <div><span>HELOC limit</span><b>{money(v.explorer.helocLimit)}</b></div>
          <div><span>Cash-out refinance</span><b>{money(v.explorer.cashOutRefinanceMax)}</b></div>
          <div><span>Net if sold</span><b>{money(v.explorer.netSaleProceeds)}</b></div>
        </div><p className="mute small">{v.explorer.penaltyNote} Informational only; mortgage questions go to a licensed mortgage professional.</p></section> : null}

      <section className="ds"><h3>Contact rules</h3>
        <ul className="rules">
          <li><b>Email</b> {v.email.allowed ? 'allowed' : 'not allowed'}<span className="mute"> · {v.email.reason}</span></li>
          <li><b>Text</b> {v.sms.allowed ? 'allowed' : 'not allowed'}<span className="mute"> · {v.sms.reason}</span></li>
          <li><b>Call</b> {v.call.status === 'exempt' ? 'allowed' : v.call.status === 'blocked' ? 'blocked' : 'check DNCL first'}<span className="mute"> · {v.call.reason}</span></li>
        </ul>
        <div className="row-b"><ChannelBadge v={v} />{!v.email.allowed ? <button className="btn" onClick={() => onLog(v.c.id)}>Log express consent</button> : null}</div></section>

      <section className="ds"><h3>Draft message</h3><p className="draft">{draftMessage(v, agent)}</p></section>
    </aside>
  </div>;
}

import styles from './home-value-report.module.css';

const cad = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
const money = (amount: number) => cad.format(amount);
const date = (day: string) => new Intl.DateTimeFormat('en-CA', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));

export interface HomeValueReportProps {
  address: string;
  locality?: string;
  agent: string;
  brokerage?: string;
  estimate?: { low: number; mid: number; high: number; asOf: string; comps?: number; previous?: { mid: number; asOf: string } };
  market?: { area: string; period: string; summary: string; sales: number; median: number; days: number; history: { label: string; value: number }[] };
  agentHref?: string;
  detailsHref?: string;
  preview?: boolean;
}

function Chart({ history }: { history: NonNullable<HomeValueReportProps['market']>['history'] }) {
  const values = history.map(p => p.value);
  const min = Math.min(...values), max = Math.max(...values);
  const points = values.map((v, i) => [12 + i * 576 / Math.max(values.length - 1, 1), 105 - (v - min) / Math.max(max - min, 1) * 80]);
  const line = points.map(([x, y]) => `${x},${y}`).join(' ');
  return <figure className={styles.chart}>
    <svg viewBox="0 0 600 120" role="img" aria-label={history.map(p => `${p.label}: ${money(p.value)}`).join('; ')}>
      <defs><linearGradient id="report-market-fill" x2="0" y2="1"><stop stopColor="#b8d7c9"/><stop offset="1" stopColor="#fff"/></linearGradient></defs>
      {[24, 64, 105].map(y => <path key={y} d={`M12 ${y}H588`} stroke="#e2e9e5" strokeDasharray="3 4" />)}
      <polygon points={`12,116 ${line} 588,116`} fill="url(#report-market-fill)" opacity=".55"/>
      <polyline pathLength="1" points={line} fill="none" stroke="#276651" strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
      {points.map(([x,y], i) => <circle key={i} cx={x} cy={y} r="3.3" fill="#fff" stroke="#276651" strokeWidth="1.7"/>)}
    </svg>
    <figcaption><span>{history[0]?.label} · {values[0] === undefined ? '' : money(values[0])}</span><span>{history.at(-1)?.label} · {values.at(-1) === undefined ? '' : money(values.at(-1)!)}</span></figcaption>
  </figure>;
}

export function HomeValueReport({ address, locality, agent, brokerage, estimate, market, agentHref, detailsHref, preview }: HomeValueReportProps) {
  const change = estimate?.previous && estimate.previous.mid > 0 ? (estimate.mid / estimate.previous.mid - 1) * 100 : null;
  const enough = estimate && estimate.low > 0 && estimate.low <= estimate.mid && estimate.mid <= estimate.high;
  return <main className={styles.report}>
    <header className={styles.masthead}>
      <div className={styles.brand}><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M3 11.5 12 4l9 7.5v8H3v-8Z M9 19.5v-5h6v5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg>{brokerage || 'Keyline'}</div>
      <span>{preview ? 'Sample data · not a real estimate' : 'Prepared by ' + agent}</span>
    </header>
    <section className={styles.intro}>
      <p className={styles.eyebrow}>{estimate ? date(estimate.asOf) : 'Your property update'}</p>
      <h1>Your home report<span>.</span></h1>
      <p>{address}{locality ? ` · ${locality}` : ''}</p>
    </section>
    <section className={styles.valuation} aria-labelledby="estimate-heading">
      <div>
        <h2 id="estimate-heading" className={styles.eyebrow}>Estimated market value</h2>
        {enough ? <>
          <p className={styles.value}>{money(estimate.mid)}</p>
          <p className={styles.range}>Likely range <strong>{money(estimate.low)} – {money(estimate.high)}</strong></p>
        </> : <p className={styles.unavailable}>An estimate isn’t available yet.</p>}
      </div>
      <aside>
        <p className={styles.eyebrow}>{change !== null && enough ? 'Since the last estimate' : 'About this estimate'}</p>
        {change !== null && enough ? <><p className={styles.change}>{change > 0 ? '+' : change < 0 ? '−' : ''}{Math.abs(change).toFixed(1)}%</p><p>Compared with {date(estimate.previous!.asOf)}.</p></>
          : <p>{enough ? 'There’s no earlier estimate to compare with yet.' : 'We don’t have enough property data to show a reliable range.'}</p>}
      </aside>
      {enough && <p className={styles.basis}>{estimate.comps ? `Uses ${estimate.comps} comparable home sales. ` : ''}An automated estimate, not an appraisal.</p>}
    </section>
    {market && <section className={styles.market} aria-labelledby="market-heading">
      <p className={styles.eyebrow}>{market.area} · {market.period}</p>
      <h2 id="market-heading">Around your neighbourhood</h2>
      <p>{market.summary}</p>
      <dl className={styles.stats}>
        <div><dt>Median sold price</dt><dd>{money(market.median)}</dd></div>
        <div><dt>Homes sold</dt><dd>{market.sales}</dd></div>
        <div><dt>Median days to sell</dt><dd>{market.days}</dd></div>
      </dl>
      {market.history.length >= 2 && <><p className={styles.eyebrow}>Neighbourhood median sold price</p><Chart history={market.history}/></>}
    </section>}
    <footer className={styles.footer}>
      <div><strong>{agent}</strong><p>{brokerage || 'Your real estate agent'}</p></div>
      <div>{agentHref && <a className={styles.action} href={agentHref}>Ask your agent <span aria-hidden="true">↗</span></a>}
      {detailsHref && <a href={detailsHref}>Update home details</a>}</div>
    </footer>
  </main>;
}

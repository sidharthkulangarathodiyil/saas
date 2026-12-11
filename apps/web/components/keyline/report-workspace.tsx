import { ArrowRight, ArrowUpRight, ClipboardCheck, House, Plus } from 'lucide-react';
import type { SentReport } from './report-history';
import { ReportAnalytics, type DailyReports } from './report-analytics';
import { sampleHomeReport } from '@/lib/sample-home-report';
import styles from './report-workspace.module.css';

const date = (value: string) => new Date(value + 'T12:00:00Z');
const longDate = new Intl.DateTimeFormat('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateShort = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });

type WorkspaceProps = {
  stats: { pending: number };
  recent: DailyReports[];
  reports: SentReport[];
  asOf: string;
  preview?: boolean;
};

function HomeReportSheet() {
  const { estimate, address, locality, brokerage, market } = sampleHomeReport;
  const change = 100 * (estimate.mid / estimate.previous.mid - 1);
  const min = Math.min(...market.history.map(h => h.value)), max = Math.max(...market.history.map(h => h.value));
  const points = market.history.map((h, i) => [2 + i * 59, 47 - (h.value - min) / (max - min) * 33]);
  return <section className={styles.preview} aria-labelledby="preview-heading">
    <div className={styles.sheetHeading}><h2 id="preview-heading">Homeowner report</h2><span>Sample</span></div>
    <div className={styles.sheets}>
      <div className={styles.sheetBack} aria-hidden="true"><span>{month.format(date(estimate.previous.asOf))}</span></div>
      <article className={styles.sheet} aria-label="Sample report summary">
        <header><House size={14} strokeWidth={1.7} aria-hidden="true"/>{brokerage}<time dateTime={estimate.asOf}>{month.format(date(estimate.asOf))}</time></header>
        <p className={styles.property}>{address}<span>{locality}</span></p>
        <p className={styles.sheetLabel}>Estimated market value</p>
        <p className={styles.sheetValue}>{money.format(estimate.mid)}</p>
        <p className={styles.sheetRange}>{money.format(estimate.low)} – {money.format(estimate.high)}</p>
        <div className={styles.sheetChange}><strong>+{change.toFixed(1)}%</strong><span>since {dateShort.format(date(estimate.previous.asOf))}</span></div>
        <svg className={styles.sheetChart} viewBox="0 0 300 53" role="img" aria-label="Sample neighbourhood trend, June through November">
          <path d="M2 12H297M2 31H297M2 50H297" stroke="#9dada3" opacity=".38" strokeDasharray="3 5"/>
          <polyline points={points.map(p=>p.join(',')).join(' ')} stroke="#356a54" strokeWidth="1.8" strokeLinejoin="round" fill="none"/>
          <circle cx="297" cy={points.at(-1)?.[1]} r="3.5" fill="#356a54"/>
        </svg>
        <footer><span>Neighbourhood median sold price</span><span>Jun–Nov</span></footer>
      </article>
    </div>
    <a className={styles.openReport} href="/report-preview">Open sample report <ArrowUpRight size={16} aria-hidden="true"/></a>
  </section>;
}

export function ReportWorkspace({ stats, recent, reports, asOf, preview = false }: WorkspaceProps) {
  const approvalLink = preview ? '/sign-in' : '/approvals';
  return <main className={styles.workspace}>
    <header className={styles.top}>
      <div><p>{longDate.format(date(asOf))}{preview ? ' · Sample workspace' : ''}</p><h1>Report desk</h1></div>
      <div className={styles.topActions}>
        <a className={styles.mobilePreview} href="/report-preview">Sample report <ArrowUpRight size={14} aria-hidden="true"/></a>
        <a className={styles.primary} href={preview ? '/sign-in' : '/people/import'} title="Import homeowner contacts"><Plus size={17} aria-hidden="true"/>Add homeowners</a>
      </div>
    </header>
    <ReportAnalytics days={recent} asOf={asOf} reports={reports} sample={preview} approvals={<section className={styles.approvals} aria-labelledby="approvals-heading">
      <div className={styles.reviewTitle}><span className={styles.reviewIcon}><ClipboardCheck size={19} strokeWidth={1.65} aria-hidden="true"/></span>
        <div><p>Needs attention</p><h2 id="approvals-heading">Homeowner approvals</h2></div></div>
      <p className={styles.reviewCount}>{stats.pending ? <><strong>{stats.pending}</strong> {stats.pending === 1 ? 'homeowner is' : 'homeowners are'} waiting for review.</> : 'No homeowners are waiting for review.'}</p>
      <a className={styles.reviewLink} href={approvalLink}>Open approvals <ArrowRight size={15} aria-hidden="true"/></a>
    </section>} previewPanel={<HomeReportSheet/>}/>
  </main>;
}

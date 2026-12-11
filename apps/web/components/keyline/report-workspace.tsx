import { ArrowRight, ArrowUpRight, ClipboardCheck, House } from 'lucide-react';
import type { SentReport } from './report-history';
import { ReportAnalytics, type DailyReports } from './report-analytics';
import { ReportPreviewSwitch } from './report-preview-switch';
import { HomeownerOnboarding } from './homeowner-onboarding';
import { sampleHomeReportEmail } from '@/lib/sample-home-report-email';
import { sampleHomeReport } from '@/lib/sample-home-report';
import styles from './report-workspace.module.css';

const date = (value: string) => new Date(value + 'T12:00:00Z');
const longDate = new Intl.DateTimeFormat('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateShort = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });

type WorkspaceProps = {
  stats: { pending: number };
  pending: { id: string; name: string; since: string }[];
  signupUrl?: string;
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
  return <ReportPreviewSwitch emailHtml={sampleHomeReportEmail()}>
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
  </ReportPreviewSwitch>;
}

export function ReportWorkspace({ stats, pending, signupUrl, recent, reports, asOf, preview = false }: WorkspaceProps) {
  const approvalLink = preview ? '/sign-in?next=%2Fapprovals' : '/approvals';
  return <main className={styles.workspace}>
    <header className={styles.top}>
      <div className={styles.topText}><h1>Report desk</h1><p className={styles.workDate}>{longDate.format(date(asOf))}{preview ? ' · Sample workspace' : ''}</p></div>
      <div className={styles.topActions}>
        <a className={styles.setupShortcut} href={preview ? '/workspace-preview/setup' : '/today/setup'}>Set up reports <ArrowUpRight size={14} aria-hidden="true"/></a>
        <a className={styles.mobilePreview} href="/report-preview">Sample report <ArrowUpRight size={14} aria-hidden="true"/></a>
        <HomeownerOnboarding url={signupUrl} sample={preview}/>
      </div>
    </header>
    <ReportAnalytics days={recent} asOf={asOf} reports={reports} sample={preview} approvals={<section className={styles.approvals} aria-labelledby="approvals-heading">
      <div className={styles.reviewTitle}><span className={styles.reviewIcon}><ClipboardCheck size={19} strokeWidth={1.65} aria-hidden="true"/></span>
        <div><h2 id="approvals-heading">Approvals</h2></div><span className={styles.queueCount} aria-label={`${stats.pending} waiting`}>{stats.pending}</span></div>
      {pending.length > 0 ? <ol className={styles.queue}>
        {pending.map(row => <li key={row.id}>
          <span aria-hidden="true">{row.name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('')}</span>
          <div><strong>{row.name}</strong><time dateTime={row.since}>{dateShort.format(date(row.since))}</time></div>
          <a className={styles.queueLink} href={preview ? approvalLink : `${approvalLink}#approval-${encodeURIComponent(row.id)}`} aria-label={`Review ${row.name}`}><ArrowUpRight size={14} aria-hidden="true"/></a>
        </li>)}
      </ol> : <p className={styles.reviewCount}>No homeowners are waiting for review.</p>}
      <a className={styles.reviewLink} href={approvalLink}>{stats.pending ? `Review all ${stats.pending}` : 'Open approvals'} <ArrowRight size={15} aria-hidden="true"/></a>
    </section>} previewPanel={<HomeReportSheet/>}/>
  </main>;
}

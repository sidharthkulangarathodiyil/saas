import { ArrowRight, ArrowUpRight, CalendarDays, ChevronRight, ClipboardCheck, Mail, Users, UserRoundPlus } from 'lucide-react';
import type { SentReport } from './report-history';
import { ReportAnalytics, type DailyReports } from './report-analytics';
import styles from './report-workspace.module.css';

const date = (value: string) => new Date(value + 'T12:00:00Z');
const longDate = new Intl.DateTimeFormat('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat('en-CA', { weekday: 'short', timeZone: 'UTC' });
const num = new Intl.NumberFormat('en-CA');

type WorkspaceProps = {
  stats: { sent: number; pending: number; contacts: number };
  recent: DailyReports[];
  reports: SentReport[];
  asOf: string;
  preview?: boolean;
};

export function ReportWorkspace({ stats, recent, reports, asOf, preview = false }: WorkspaceProps) {
  const days = Array.from({length: 7}, (_, i) => {
    const day = date(asOf);
    day.setUTCDate(day.getUTCDate() + i - 6);
    return { day, iso: day.toISOString().slice(0, 10) };
  });
  const countByDay = new Map(recent.map(({ day, count }) => [day, count]));
  const approvalLink = preview ? '/sign-in' : '/approvals';
  return <main className={styles.workspace}>
    <header className={styles.top}>
      <div><p>{longDate.format(date(asOf))}{preview ? ' · Sample workspace' : ''}</p><h1>Home reports</h1></div>
      <a className={styles.primary} href={preview ? '/sign-in' : '/people/import'}><UserRoundPlus size={16} aria-hidden="true"/>Import clients</a>
    </header>
    <div className={styles.layout}>
      <div className={styles.center}>
        <div className={styles.overview}>
          <dl className={styles.metrics} aria-label="Report overview">
            <div><dt><Mail size={14} aria-hidden="true"/>Reports sent</dt><dd><strong>{num.format(stats.sent)}</strong><small>Last 30 days</small></dd></div>
            <div><dt><ClipboardCheck size={14} aria-hidden="true"/>Approvals</dt><dd><strong>{num.format(stats.pending)}</strong><small>Awaiting review</small></dd></div>
            <div><dt><Users size={14} aria-hidden="true"/>Contacts</dt><dd><strong>{num.format(stats.contacts)}</strong><small>Active clients</small></dd></div>
          </dl>
        </div>
        <ReportAnalytics days={recent} asOf={asOf} reports={reports} sample={preview}/>
      </div>
      <aside className={styles.rail} aria-labelledby="activity-heading">
        <div className={styles.sectionHeading}><div><h2 id="activity-heading">Activity</h2><p>Reports and approvals</p></div><CalendarDays size={17} strokeWidth={1.65} aria-hidden="true"/></div>
        <h3 className={styles.month}>{month.format(date(asOf))}</h3>
        <ol className={styles.days} aria-label="Reports sent in the past seven days">
          {days.map(({ day, iso }) => {
            const sent = countByDay.get(iso) ?? 0;
            return <li key={iso} aria-label={`${shortDate.format(day)}: ${sent} sent`} aria-current={iso === asOf ? 'date' : undefined}>
              <span>{weekday.format(day).slice(0, 2)}</span><time dateTime={iso}>{day.getUTCDate()}</time><i data-sent={sent > 0} aria-hidden="true"/>
            </li>;
          })}
        </ol>
        <section className={styles.railSection} aria-labelledby="recent-heading">
          <h3 id="recent-heading">Recent sends</h3>
          {recent.length ? <ol className={styles.recent}>{recent.slice(0, 4).map(({ day, count }) => <li key={day}>
            <div><time dateTime={day}>{shortDate.format(date(day))}</time><span>{count} {count === 1 ? 'report' : 'reports'} sent</span></div>
          </li>)}</ol> : <p className={styles.empty}>No recent sends yet.</p>}
        </section>
        <section className={styles.railSection} aria-labelledby="review-heading">
          <h3 id="review-heading">Homeowner approvals</h3>
          <a className={styles.review} href={approvalLink}><span>{stats.pending ? `${num.format(stats.pending)} to review` : 'No requests waiting'}</span><ChevronRight size={16} aria-hidden="true"/></a>
        </section>
        <a className={styles.previewLink} href="/report-preview"><span><strong>Sample homeowner report</strong><small>See what clients receive</small></span><ArrowUpRight size={16} aria-hidden="true"/></a>
        {!preview && <a className={styles.signalsLink} href="/today/signals">Client signals <ArrowRight size={13} aria-hidden="true"/></a>}
      </aside>
    </div>
  </main>;
}

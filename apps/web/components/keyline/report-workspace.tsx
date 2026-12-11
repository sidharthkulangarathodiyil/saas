import { ArrowUpRight, House, Send, UserRoundPlus, CalendarDays, ChevronRight, ClipboardCheck } from 'lucide-react';
import styles from './report-workspace.module.css';

const formatDay = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export function ReportWorkspace({ stats, recent, preview = false }: { stats: { sent: number; pending: number; contacts: number }; recent: { day: string; count: number }[]; preview?: boolean }) {
  return <main className="mx-auto max-w-[1440px] px-4 py-6 text-[#192820] sm:px-6 lg:py-9 xl:px-8">
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#dbe5df] pb-5">
      <div><p className="text-[11px] font-bold tracking-[.17em] uppercase text-[#235d49]">{preview ? 'Sample agent workspace' : 'Agent workspace'}</p>
        <h1 className="mt-2 font-serif text-[clamp(36px,4.9vw,57px)] leading-none tracking-tight">Home reports.</h1></div>
      <a href={preview ? "/sign-in" : "/people/import"} className="flex items-center gap-2 rounded-sm bg-[#235d49] px-4 py-3 text-sm font-semibold text-white shadow-[0_2px_5px_#19282028,inset_0_1px_0_#ffffff28] hover:bg-[#184334]"><UserRoundPlus className="size-4"/>Import clients</a>
    </header>
    <div className={styles.workspaceGrid}>
    <div className={styles.workspaceMain}>
    <section className={styles.stage} aria-labelledby="report-preview">
      <svg className={styles.parcels} viewBox="0 0 640 440" preserveAspectRatio="xMaxYMid slice" fill="none" aria-hidden="true">
        <g stroke="currentColor" strokeWidth=".8" opacity=".75">
          <path d="M93 124 411 4l219 138-318 126zM107 221 424 100l220 141-317 122zM92 317 410 196l220 139-316 123z" opacity=".22"/>
          <path d="m93 124 14 97-15 96m319-313 13 96-14 96m220-54 14 99-14 94m-318-67 15 95-13 95" opacity=".25"/>
          <path d="m194 86 215 140m-113-179 217 139m-314 37L517 100m-402 72L443 48"/>
          <path d="m215 151 96-36 58 38-94 38zM315 265l98-38 63 41-99 38z" opacity=".55"/>
          <path d="M78 349h76m474-242h-57m12-55v70" opacity=".66"/>
        </g>
        <g fill="currentColor"><circle cx="194" cy="86" r="2"/><circle cx="517" cy="100" r="2"/><circle cx="314" cy="458" r="2"/><circle cx="154" cy="349" r="2"/></g>
      </svg>
      <div className={styles.copy}>
        <p className={styles.kicker}>The homeowner report</p>
        <h2 id="report-preview">See what your clients see.</h2>
        <p className={styles.dek}>A home-value range, what changed, and the local numbers that put it in context.</p>
        <a href="/report-preview" className={styles.stageLink}>Open sample report <ArrowUpRight aria-hidden="true" className="size-4"/></a>
      </div>
      <div className={styles.art} aria-hidden="true">
        <div className={styles.sheet}>
          <div className={styles.sheetHead}><span><House strokeWidth={1.6} className="size-4 text-[#235d49]"/>Cedar &amp; Co. Realty</span><span>Sample report · 01</span></div>
          <p className={styles.sheetLabel}>Estimated home value</p>
          <div className={styles.numbers}><span className={styles.price}>$1,485,000</span><span className={styles.delta}>+1.1% vs. prior</span></div>
          <svg viewBox="0 0 340 75" className={styles.chart} fill="none">
            <defs><linearGradient id="workspace-sample-fill" x2="0" y2="1"><stop stopColor="#a7d1af" stopOpacity=".65"/><stop offset="1" stopColor="#a7d1af" stopOpacity="0"/></linearGradient></defs>
            <path d="M0 58H340M0 33H340M0 8H340" stroke="#dbe5df" strokeDasharray="3 4"/>
            <path d="M2 57 55 46 108 52 164 34 220 37 277 22 338 11V72H2Z" fill="url(#workspace-sample-fill)"/>
            <path className={styles.trace} pathLength="1" d="M2 57 55 46 108 52 164 34 220 37 277 22 338 11" stroke="#235d49" strokeWidth="1.8" strokeLinejoin="round"/>
            <circle cx="338" cy="11" r="3" fill="#235d49"/>
          </svg>
          <div className={styles.sheetFoot}><span>24 Cedarfield Lane · Oakville</span><span>December 2026</span></div>
        </div>
      </div>
    </section>
    <section aria-labelledby="delivery" className="mt-6">
      <h2 id="delivery" className="mb-3 font-serif text-[27px] tracking-tight">Your report activity</h2>
      <dl className={styles.summary}>
        <div><dt>Home reports sent</dt><dd>{stats.sent}</dd><p>Last 30 days</p></div>
        <div><dt>Awaiting approval</dt><dd>{stats.pending}</dd><a href={preview ? "/sign-in" : "/approvals"}>Review approvals</a></div>
        <div><dt>Active contacts</dt><dd>{stats.contacts}</dd><a href={preview ? "/sign-in" : "/people"}>Manage contacts</a></div>
      </dl>
      {!preview && <a href="/today/signals" className="mt-5 inline-block text-sm text-[#53655c] underline underline-offset-4">View client signals</a>}
    </section>
    </div>
    <aside className={styles.activity} aria-labelledby="activity-heading">
      <header className={styles.activityHeader}><span className={styles.activityMark}><CalendarDays size={17} strokeWidth={1.6} aria-hidden="true"/></span><div><h2 id="activity-heading">Delivery activity</h2><p>Last 30 days</p></div></header>
      {recent.length ? <ol className={styles.feed}>
        {recent.map(({ day, count }) => <li key={day}>
          <Send size={14} aria-hidden="true"/>
          <div><p>{count} {count === 1 ? 'report' : 'reports'} sent</p><time dateTime={day}>{formatDay.format(new Date(day + 'T12:00:00Z'))}</time></div>
        </li>)}
      </ol> : <p className={styles.empty}>No home reports have been sent in the last 30 days.</p>}
      <div className={styles.review}>
        <ClipboardCheck size={16} strokeWidth={1.6} aria-hidden="true"/>
        <div><h3>Homeowner approvals</h3><p>{stats.pending ? `${stats.pending} ${stats.pending === 1 ? 'request' : 'requests'} to review` : 'No requests waiting'}</p>
          <a href={preview ? "/sign-in" : "/approvals"}>Open approvals <ChevronRight size={13} aria-hidden="true"/></a>
        </div>
      </div>
    </aside>
    </div>
  </main>;
}

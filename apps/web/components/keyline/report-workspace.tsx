import { ArrowUpRight, House, Send, UserRoundPlus } from 'lucide-react';

export function ReportWorkspace({ stats, last, preview = false }: { stats: { sent: number; pending: number; contacts: number }; last: string | null; preview?: boolean }) {
  return <main className="mx-auto max-w-6xl px-5 py-9 text-[#192820] md:px-10 md:py-14">
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#dbe5df] pb-6">
      <div><p className="text-[11px] font-bold tracking-[.17em] uppercase text-[#235d49]">{preview ? 'Sample agent workspace' : 'Agent workspace'}</p>
        <h1 className="mt-2 font-serif text-[clamp(39px,6vw,65px)] leading-none tracking-tight">Home reports.</h1></div>
      <a href={preview ? "/sign-in" : "/people/import"} className="flex items-center gap-2 rounded-sm bg-[#235d49] px-4 py-3 text-sm font-semibold text-white shadow-[0_2px_5px_#19282028,inset_0_1px_0_#ffffff28] hover:bg-[#184334]"><UserRoundPlus className="size-4"/>Import clients</a>
    </header>
    <section className="grid gap-7 border-t-2 border-[#235d49] bg-[radial-gradient(ellipse_at_85%_0%,#fcfdfb_0%,#eef4ef_55%,#e7eee9_100%)] p-6 md:grid-cols-[1.1fr_1fr] md:items-center md:p-9" aria-labelledby="report-preview">
      <div>
        <p className="text-[11px] font-bold tracking-[.16em] uppercase text-[#235d49]">Report preview</p>
        <h2 id="report-preview" className="mt-3 max-w-sm font-serif text-[clamp(30px,4.7vw,53px)] leading-[1.06] tracking-tight">See what your clients see.</h2>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#53655c]">A home-value range, what changed, and the local numbers that put it in context.</p>
        <a href="/report-preview" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#235d49] underline underline-offset-4">Open sample report <ArrowUpRight className="size-4"/></a>
      </div>
      <div aria-hidden="true" className="border border-[#dbe5df] bg-white px-5 py-6 shadow-[0_16px_35px_-18px_#1d443875,0_1px_3px_#193a2012] md:px-7">
        <div className="flex items-center justify-between gap-3 border-b border-[#dbe5df] pb-3 text-xs font-semibold"><span className="flex items-center gap-2"><House strokeWidth={1.6} className="size-4 text-[#235d49]"/>Cedar &amp; Co. Realty</span><span className="text-[#53655c]">Sample data</span></div>
        <p className="mt-4 text-xs text-[#53655c]">Estimated home value</p>
        <p className="mt-1 text-[clamp(27px,4.3vw,45px)] font-semibold leading-none tracking-tight tabular-nums">$1,485,000</p>
        <svg viewBox="0 0 340 64" className="mt-5 w-full" fill="none">
          <path d="M0 53H340M0 31H340M0 9H340" stroke="#dbe5df" strokeDasharray="3 4"/>
          <path d="m2 52 66-9 68 5 68-22 66 3 68-18" stroke="#235d49" strokeWidth="2" strokeLinejoin="round"/>
          <circle cx="338" cy="11" r="3" fill="#235d49"/>
        </svg>
      </div>
    </section>
    <section aria-labelledby="delivery" className="mt-9">
      <h2 id="delivery" className="mb-3 font-serif text-3xl tracking-tight">Delivery at a glance</h2>
      <dl className="grid border-y border-[#dbe5df] sm:grid-cols-3">
        <div className="border-b border-[#dbe5df] py-4 sm:border-b-0"><dt className="text-sm text-[#53655c]">Home reports sent · last 30 days</dt><dd className="mt-1 text-3xl font-semibold tabular-nums">{stats.sent}</dd></div>
        <div className="border-b border-[#dbe5df] py-4 sm:border-b-0 sm:border-l sm:pl-5"><dt className="text-sm text-[#53655c]">Homeowners awaiting approval</dt><dd className="mt-1 text-3xl font-semibold tabular-nums">{stats.pending}</dd><a href={preview ? "/sign-in" : "/approvals"} className="text-sm font-medium text-[#235d49] underline underline-offset-4">Review approvals</a></div>
        <div className="py-4 sm:border-l sm:border-[#dbe5df] sm:pl-5"><dt className="text-sm text-[#53655c]">Active contacts</dt><dd className="mt-1 text-3xl font-semibold tabular-nums">{stats.contacts}</dd><a href={preview ? "/sign-in" : "/people"} className="text-sm font-medium text-[#235d49] underline underline-offset-4">Manage contacts</a></div>
      </dl>
      <p className="mt-4 flex items-center gap-2 text-sm text-[#53655c]"><Send className="size-4"/>{last ? `Last report sent ${last}` : 'No home reports have been sent yet.'}</p>
      {!preview && <a href="/today/signals" className="mt-6 inline-block text-sm text-[#53655c] underline underline-offset-4">View client signals</a>}
    </section>
  </main>;
}

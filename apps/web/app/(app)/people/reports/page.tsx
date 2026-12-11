import Link from 'next/link';
import { ArrowRight, ArrowUpRight, House, Send } from 'lucide-react';
import { requireActor } from '@/lib/session';
import { loadReportWorkflow } from '@/lib/report-workflow-query';
import { workflowNext, type ReportStage } from '@keyline/core';
import { Button } from '@/components/ui/button';
import { Activation } from './toggle';

export const dynamic = 'force-dynamic';

const STATUS: Record<ReportStage, { label: string; action: string }> = {
  address: { label: 'Missing address', action: 'Add address' },
  searching: { label: 'Finding home', action: 'Check progress' },
  review: { label: 'Home needs review', action: 'Review home' },
  estimate: { label: 'No current estimate', action: 'View home' },
  moved: { label: 'Ownership needs review', action: 'View client' },
  permission: { label: 'Delivery permission or details missing', action: 'View client' },
  mobile_access: { label: 'Homeowner access not approved', action: 'View approvals' },
  delivery: { label: 'Delivery on hold', action: 'Review delivery' },
  ready: { label: 'Report ready', action: 'Preview' },
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  const actor = await requireActor();
  const { settings: s, clients } = await loadReportWorkflow(actor);
  const manage = ['agent','team_lead','broker_of_record'].includes(actor.role);
  const ready = clients.filter(c => c.stage === 'ready');
  const review = clients.filter(c => c.stage !== 'ready' && c.stage !== 'searching');
  const searching = clients.length - ready.length - review.length;
  const next = workflowNext({ total: clients.length, ready: ready.length, searching, enabled:s.enabled, live:s.live,demo:s.demo,paused:s.pause });
  const { view, page } = await searchParams;
  const filter = view === 'ready' || view === 'review' ? view : 'all';
  const filtered = filter === 'ready' ? ready : filter === 'review' ? review : [...review, ...clients.filter(c=>c.stage==='searching'), ...ready];
  const pages = Math.max(1, Math.ceil(filtered.length/50));
  const current = Math.min(pages, /^\d{1,6}$/.test(page??'') ? Math.max(1,Number(page)) : 1);
  const pageLink = (n:number) => `/people/reports?view=${filter}&page=${n}#clients`;
  const preview = ready[0] ?? clients.find(c=>c.match==='matched' && c.estimate);
  const previewLink = preview ? `/me/email?contact=${preview.id}` : '/me/email';
  const main = ({
    import: ['Import your clients', 'Start with a CSV from your CRM. Review what we found before adding anyone. Nothing is sent during import.', '/people/import', 'Import clients'],
    data: ['Connect property data', 'Connect your brokerage’s property feed so Keyline can match homes and prepare estimates.', '/me/data', 'Open data connection'],
    waiting: ['Keyline is finding homes', 'You don’t have to wait here. Check the match list for progress or review addresses that need attention.', '/people/matching', 'View home matches'],
    review: ['Check what’s holding up reports', 'Review the client list below. Each row tells you what needs to change before a report can go out.', '#clients', 'Review clients'],
    preview: ['Preview the homeowner experience', 'This is a demo workspace. Automatic delivery is off.', previewLink, 'Preview report'],
    delivery: ['Delivery is on hold', 'Check the delivery settings before expecting new reports to go out.', '/consent#delivery-issues', 'Check delivery'],
    activate: ['Preview before turning on reports', 'Check what homeowners will see. Then enable automatic delivery when you’re ready.', previewLink, 'Preview report'],
    monitor: ['Your reports are on', 'Keyline checks for eligible reports as they come due. Homes that need attention stay in the list below.', '#clients', 'View your clients'],
  } as const)[next];
  const status = !s.enabled || s.demo ? 'Off' : !s.live || s.pause ? 'On hold' : 'On';
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-7 md:px-8 md:py-10">
      <header className="flex items-end justify-between gap-4">
        <div><h1 className="text-[clamp(1.75rem,4vw,2.5rem)] font-semibold leading-tight tracking-tight">Home reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">Prepare and track your clients’ home updates.</p></div>
        <span className="hidden items-center gap-2 text-sm text-muted-foreground sm:inline-flex"><span aria-hidden className={`size-2 rounded-full ${status==='On'?'bg-success':'bg-muted-foreground'}`}/>Delivery {status.toLowerCase()}</span>
      </header>
      <section aria-labelledby="next-report-step" className="relative isolate overflow-hidden rounded-2xl bg-card p-6 shadow-card ring-1 ring-inset ring-border sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_95%_0%,var(--secondary),transparent_62%)]"/>
        <svg aria-hidden="true" viewBox="0 0 360 250" fill="none" className="pointer-events-none absolute -bottom-8 -right-10 -z-10 hidden h-[115%] w-auto text-primary opacity-[.23] lg:block">
          <path d="M37 151 150 54l113 97M55 155l95-81 95 81v104H55zM102 258v-62h41v62m26-105h37v40h-37z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
          <path d="M37 151h12l101-86 101 86h12M55 203h47m41 0h102M150 74v27M41 178h14m190 0h48M274 209h46m-294 12h19M178 57l47-41 103 97m-28 2v134" stroke="currentColor" strokeWidth=".8"/>
          <path d="M15 225h320M15 239h320M19 128h24m272 0h30" stroke="currentColor" strokeWidth="1" strokeDasharray="3 6"/>
        </svg>
        <House aria-hidden="true" className="mb-6 size-7 text-primary" strokeWidth={1.6}/>
        <h2 id="next-report-step" className="text-2xl font-semibold tracking-tight sm:text-3xl">{main[0]}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{main[1]}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button variant="primary" asChild><Link href={main[2]}>{main[3]}<ArrowRight aria-hidden="true"/></Link></Button>
          {next!=='preview' && next!=='activate' && <Button variant="link" asChild><Link href={previewLink}>{preview?'Preview report':'See sample report'}</Link></Button>}
        </div>
      </section>
      <section className="grid grid-cols-3 divide-x divide-border border-y border-border py-4" aria-label="Report overview">
        {[[ready.length,'Report ready'],[review.length,'Needs attention'],[s.accepted,'Accepted (30 days)']].map(([value,label]) =>
          <div key={label} className="grid gap-1 px-3 first:pl-0 sm:px-6">
            <strong className="text-2xl font-semibold tabular-nums sm:text-3xl">{value}</strong><span className="text-xs text-muted-foreground sm:text-sm">{label}</span>
          </div>)}
      </section>
      {clients.length>0 && <section id="clients" className="scroll-mt-20">
        <header className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="text-xl font-semibold tracking-tight">Clients</h2>
          <Link href="/people/import" className="text-sm font-medium underline decoration-border underline-offset-4 hover:decoration-current">Import more</Link></header>
        <nav aria-label="Filter clients" className="mt-3 flex flex-wrap gap-x-5 border-b border-border">
          {([['all','All'],['review','Needs attention'],['ready','Report ready']] as const).map(([key,label])=>
            <Link key={key} href={key==='all'?'/people/reports#clients':`/people/reports?view=${key}#clients`} aria-current={filter===key?'page':undefined}
              className={`border-b-2 py-2 text-sm ${filter===key?'border-primary font-semibold':'border-transparent text-muted-foreground hover:text-foreground'}`}>{label}</Link>)}
        </nav>
        <ul className="divide-y divide-border">
          {filtered.slice((current-1)*50,current*50).map(c=>{
            const matchHref=`/people/matching?focus=${c.id}#home-${c.id}`;
            const href = ['address','review','searching'].includes(c.stage) ? matchHref : c.stage==='mobile_access' ? '/approvals' :
              c.stage==='delivery' ? '/consent#delivery-issues' : c.stage==='ready' ? `/me/email?contact=${c.id}` : `/contacts/${c.id}`;
            return <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <div className="min-w-0"><Link href={`/contacts/${c.id}`} className="block truncate font-medium hover:underline">{c.name}</Link>
                {c.address && c.match==='matched' && <p className="truncate text-xs text-muted-foreground">{c.address}</p>}
                <p className="mt-0.5 text-xs text-muted-foreground sm:hidden">{STATUS[c.stage].label}</p></div>
              <p className="hidden text-sm text-muted-foreground sm:block">{STATUS[c.stage].label}</p>
              <Link href={href} aria-label={`${STATUS[c.stage].action}: ${c.name}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:underline">{STATUS[c.stage].action}<ArrowUpRight aria-hidden="true" className="size-3.5"/></Link>
            </li>;
          })}
        </ul>
        {!filtered.length && <p className="py-6 text-sm text-muted-foreground">No clients in this view.</p>}
        {pages>1 && <nav aria-label="Client report pages" className="flex items-center justify-between gap-3 border-t border-border py-4 text-sm">
          <span className="text-muted-foreground">{(current-1)*50+1}–{Math.min(current*50,filtered.length)} of {filtered.length}</span>
          <span className="flex items-center gap-4">{current>1&&<Link className="underline" href={pageLink(current-1)}>Previous</Link>}
          {current<pages&&<Link className="underline" href={pageLink(current+1)}>Next</Link>}</span>
        </nav>}
      </section>}
      <section id="delivery" className="scroll-mt-20 border-t border-border pt-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid gap-1"><h2 className="flex items-center gap-2 text-base font-semibold"><Send aria-hidden="true" className="size-4"/>Automatic delivery · {status}</h2>
            <p className="max-w-lg text-sm text-muted-foreground">Default: every {s.cadence*30} days. Sends still depend on current data, consent and provider availability.</p></div>
          {manage && <Activation enabled={s.enabled} canEnable={!s.demo&&s.live&&ready.length>0&&!s.pause}/>}
        </div>
        <Link href="/consent" className="mt-3 inline-block text-sm underline decoration-border underline-offset-4 hover:decoration-current">Permissions and delivery issues</Link>
      </section>
    </main>
  );
}

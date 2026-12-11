'use client';
import { useActionState, useRef } from 'react';
import { CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { runImport, type ImportState } from './actions';
import { Page } from '@/components/keyline/page';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function ImportPage() {
  const [state, action, pending] = useActionState<ImportState, FormData>(runImport, { step: 'idle' });
  const dayFirst = useRef<HTMLInputElement>(null); // the pressed button's value isn't reliably sent, so set it explicitly
  return (
    <Page title="Bring in your people" back={{ href: '/people', label: 'People' }}>
      {state.step === 'done' ? (
        <Card className="grid gap-3 p-6">
          <h2 className="flex items-center gap-2 text-[22px] font-semibold"><CheckCircle2 className="size-6 text-success" />{state.saved} people added</h2>
          <p className="text-muted-foreground">We're finding their homes now. You'll see values in a few minutes.</p>
          {state.skippedExisting ? <p className="text-muted-foreground">{state.skippedExisting} were already in People, so we left them as they were.</p> : null}
          {state.duplicatesInFile ? <p className="text-muted-foreground">{state.duplicatesInFile} appeared twice in the file; we kept the first.</p> : null}
          {state.problems.length ? (
            <details className="rounded-lg bg-warning-soft px-4 py-3">
              <summary className="cursor-pointer font-medium text-warning">{state.problems.length} rows need a look</summary>
              <ul className="mt-2 grid gap-1 text-sm text-muted-foreground">{state.problems.slice(0, 50).map((p, i) => <li key={i}>Row {p.line}: {p.message}{p.raw ? ` ("${p.raw}")` : ''}</li>)}</ul>
            </details>
          ) : null}
          <Button asChild variant="primary" size="lg"><a href="/people/matching">Watch their homes get matched</a></Button>
        </Card>
      ) : (
        <Card>
          <form action={action} className="grid gap-4 p-6">
            {state.step === 'ask_day_first' ? (
              <>
                <input type="hidden" name="fileText" value={state.fileText} />
                <p className="text-[17px]">Some dates could be read two ways. In your file, is <strong>03/04/2021</strong>…</p>
                <div className="grid grid-cols-2 gap-3">
                  <input ref={dayFirst} type="hidden" name="dayFirst" defaultValue="" />
                  <Button size="lg" onClick={() => { if (dayFirst.current) dayFirst.current.value = 'yes'; }}>3 April 2021</Button>
                  <Button size="lg" onClick={() => { if (dayFirst.current) dayFirst.current.value = 'no'; }}>March 4, 2021</Button>
                </div>
              </>
            ) : (
              <>
                <label className="grid cursor-pointer justify-items-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/50 px-6 py-10 text-center transition-colors hover:border-violet hover:bg-secondary">
                  <span className="grid size-14 place-items-center rounded-full bg-card shadow-card"><FileSpreadsheet className="size-6 text-violet" /></span>
                  <span className="font-medium">Choose a CSV file</span>
                  <span className="max-w-sm text-sm text-muted-foreground">From your CRM or a spreadsheet. We read names, emails, phones, addresses and closing dates.</span>
                  <input type="file" name="file" accept=".csv,text/csv" required className="mt-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-4 file:py-2 file:text-white" />
                </label>
                {state.step === 'error' ? <p role="alert" className="text-destructive">{state.message}</p> : null}
                <Button variant="primary" size="lg" disabled={pending}>{pending ? 'Reading…' : 'Import'}</Button>
              </>
            )}
          </form>
        </Card>
      )}
    </Page>
  );
}

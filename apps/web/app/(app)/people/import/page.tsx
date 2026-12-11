'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, FileSpreadsheet } from 'lucide-react';
import { runImport, type ImportState } from './actions';
import { Page } from '@/components/keyline/page';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const template = 'data:text/csv;charset=utf-8,'+encodeURIComponent('First Name,Last Name,Email,Phone,Address,Unit,City,Province,Postal Code,Closing Date\n');

export default function ImportPage() {
  const [review, setReview] = useState(false);
  const [ready,setReady] = useState(false);
  useEffect(()=>setReady(true),[]);
  const [state, dispatch, pending] = useActionState<ImportState, FormData>(runImport, { step: 'idle' });
  const file = useRef<File | null>(null);
  function submit(intent: 'review'|'save', dayFirst?: 'yes'|'no'|null, transactions?: boolean) {
    if (!file.current) return;
    const form = new FormData();
    form.set('intent',intent);
    form.set('file',file.current);
    if (dayFirst) form.set('dayFirst',dayFirst);
    if (transactions) form.set('pastTransactions','yes');
    setReview(true);
    startTransition(() => dispatch(form));
  }
  const visible = review ? state : {step:'idle' as const};
  const issues = (problems: {line:number;message:string}[]) => problems.length > 0 && (
    <details className="border-t border-border pt-3">
      <summary className="cursor-pointer text-sm font-medium">{new Set(problems.map(p=>p.line)).size} rows need corrections</summary>
      <ul className="mt-2 grid gap-1 text-sm text-muted-foreground">{problems.slice(0,50).map((p,i)=><li key={i}>Row {p.line}: {p.message}</li>)}</ul>
    </details>
  );
  return (
    <Page title="Import clients" back={{ href:'/people/reports',label:'Home reports' }}>
      <Card className="grid gap-4 p-5 sm:p-7">
        {visible.step === 'done' ? <>
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Check aria-hidden="true" className="size-5 text-success"/>{visible.saved} {visible.saved === 1 ? 'client' : 'clients'} added</h2>
          <p className="text-sm text-muted-foreground">Addresses were queued for matching. This import did not send anything.</p>
          {visible.skippedExisting > 0 && <p className="text-sm text-muted-foreground">{visible.skippedExisting} existing clients were left unchanged.</p>}
          {issues(visible.problems)}
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="primary"><a href="/people/matching">Review home matches <ArrowRight aria-hidden="true"/></a></Button>
            <Button asChild variant="ghost"><a href="/people/reports">Back to reports</a></Button>
          </div>
        </> : visible.step === 'ask_day_first' ? <>
          <h2 className="text-xl font-semibold">How are dates written?</h2>
          <p className="text-sm text-muted-foreground">In this spreadsheet, would 03/04/2021 mean April 3 or March 4?</p>
          <div className="flex flex-wrap gap-3"><Button type="button" disabled={pending} onClick={()=>submit('review','yes')}>April 3</Button>
            <Button type="button" disabled={pending} onClick={()=>submit('review','no')}>March 4</Button></div>
        </> : visible.step === 'review' ? <>
          <div><h2 className="text-xl font-semibold">{visible.added} {visible.added === 1 ? 'client' : 'clients'} ready to import</h2>
            <p className="mt-1 text-sm text-muted-foreground">{visible.addresses} with an address. Existing clients are left unchanged. Nothing has been added or sent yet.</p></div>
          {visible.examples.length > 0 && <ul className="divide-y divide-border border-y border-border" aria-label="First clients in the file">
            {visible.examples.map((p,i)=><li key={i} className="flex flex-wrap justify-between gap-x-3 py-2 text-sm"><span className="font-medium">{p.name}</span><span className="text-muted-foreground">{p.address ?? 'No address'}</span></li>)}</ul>}
          {visible.duplicatesInFile > 0 && <p className="text-sm text-muted-foreground">{visible.duplicatesInFile} repeated entries will be skipped.</p>}
          {issues(visible.problems)}
          <form className="grid gap-4" onSubmit={e=>{
            e.preventDefault();
            submit('save',visible.dayFirst,new FormData(e.currentTarget).get('pastTransactions')==='yes');
          }}>
            {visible.dated > 0 && <label className="flex items-start gap-2 text-sm"><input name="pastTransactions" value="yes" type="checkbox" className="mt-1"/>
              The closing dates in this file are for transactions my brokerage handled. Use eligible dates to assess email permission.</label>}
            <div className="flex flex-wrap gap-3">
              <Button variant="primary" type="submit" disabled={pending || !visible.added}>{pending?'Adding clients…':'Add clients'}</Button>
              <Button variant="ghost" type="button" disabled={pending} onClick={()=>{setReview(false);file.current=null;}}>Choose another file</Button>
            </div>
          </form>
        </> : <form method="post" className="grid gap-4" onSubmit={e=>{e.preventDefault();const input=e.currentTarget.querySelector<HTMLInputElement>('input[type=file]');file.current=input?.files?.[0]??null;submit('review');}}>
          <h2 className="flex items-center gap-2 text-xl font-semibold"><FileSpreadsheet aria-hidden="true" className="size-5 text-primary"/>Choose a CSV file</h2>
          <p className="text-sm text-muted-foreground">Export from your CRM or spreadsheet. Include a name or email, and a street address and unit for the home match.</p>
          <label className="grid gap-2 text-sm font-medium">CSV file, up to 5 MB
            <input type="file" name="file" accept=".csv,text/csv" required aria-label="CSV file"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-muted file:px-3 file:py-1"/>
          </label>
          {visible.step === 'error' && <p role="alert" className="text-sm text-destructive">{visible.message}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" type="submit" disabled={!ready || pending}>{pending?'Reading file…':'Review import'}</Button>
            <a href={template} download="keyline-clients.csv" className="text-sm underline decoration-border underline-offset-4 hover:decoration-current">Download CSV template</a>
          </div>
        </form>}
      </Card>
    </Page>
  );
}

'use client';
import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { ArrowRight } from 'lucide-react';
import { confirmReportHome, submitMissingAddress } from './review-action';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';

type Row = {id:string;name:string; state:'matched'|'searching'|'help'|'no_address';address:string|null;
  value:number|null;property_id:string|null;queue_id:string|null;can_add:boolean};
type Data = {total:number;matched:number;searching:number;help:number;noAddress:number;rows:Row[]};
const format = new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD',maximumFractionDigits:0});

export function MatchingLive({focus}: {focus:string|undefined}) {
  const [data,setData]=useState<Data|null>(null), [error,setError]=useState(false), [epoch,setEpoch]=useState(0);
  useEffect(()=>{
    let timer: ReturnType<typeof setTimeout>;
    const controller=new AbortController();
    const tick=async()=>{
      try {
        const res=await fetch('/api/matching'+(focus?'?focus='+encodeURIComponent(focus):''),{cache:'no-store',signal:controller.signal});
        if(!res.ok)throw new Error('Could not load matches');
        const result=await res.json() as Data;
        if(controller.signal.aborted)return;
        setData(result);setError(false);
        if(result.searching)timer=setTimeout(tick,3500);
      } catch { if(!controller.signal.aborted){setError(true);timer=setTimeout(tick,8000);} }
    };
    void tick();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[focus,epoch]);
  const reload=()=>setEpoch(e=>e+1);
  if(!data) return <div className="grid justify-items-start gap-2 rounded-xl border border-border p-5" role="status">
    <p>{error?'Could not load home matches.':'Loading home matches…'}</p>{error&&<Button onClick={reload}>Try again</Button>}
  </div>;
  return <div className="grid gap-5">
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div><h2 className="text-xl font-semibold tracking-tight">{data.total ? `${data.matched} of ${data.total} homes verified` : 'No clients to match'}</h2>
        <p className="mt-1 text-sm text-muted-foreground" role="status">{data.searching>0?`${data.searching} searching. You can continue while Keyline checks addresses.`:data.total?`${data.help+data.noAddress} need an address or review.`:'Import a CSV to start matching.'}</p></div>
      <Button asChild variant="primary"><Link href={data.total?'/people/reports':'/people/import'}>{data.total?'Continue to reports':'Import clients'}<ArrowRight aria-hidden="true"/></Link></Button>
    </section>
    {error&&<p role="status" className="text-sm text-muted-foreground">Showing the last result. Reconnecting… <button type="button" onClick={reload} className="underline">Refresh now</button></p>}
    <ul className="divide-y divide-border">
      {data.rows.map(row=><MatchRow key={row.id} row={row} focused={focus===row.id} reload={reload}/>)}
    </ul>
    {data.total>data.rows.length&&<p className="text-sm text-muted-foreground">Showing {data.rows.length} of {data.total} clients.</p>}
  </div>;
}

const label = {matched:'Home verified',searching:'Finding home',help:'Needs review',no_address:'Missing address'};

function MatchRow({row,focused,reload}:{row:Row;focused:boolean;reload:()=>void}) {
  const [message,setMessage]=useState('');
  const [pending,start]=useTransition();
  function submit(form:FormData,kind:'confirm'|'address'){
    start(async()=>{
      try {
        const result=await (kind==='confirm'?confirmReportHome(form):submitMissingAddress(form));
        setMessage(result.ok ? (kind==='confirm'?'Home confirmed.':'Address added. Keyline will look for the home.')
          : (kind==='confirm'?'Could not confirm. Refresh and check the latest match.':'Could not add this address. Check the fields and refresh before trying again.'));
        if(result.ok)reload();
      }catch{setMessage('Could not save. Try again.');}
    });
  }
  return <li id={`home-${row.id}`} className={`scroll-mt-20 px-2 py-4 sm:px-4 ${focused?'bg-muted/60':''}`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><Link className="font-medium hover:underline" href={`/contacts/${row.id}`}>{row.name||'Client'}</Link>
        {row.address&&<p className="mt-0.5 text-sm text-muted-foreground">{row.address}</p>}</div>
      <span className="text-sm text-muted-foreground">{label[row.state]}{row.state==='matched'&&(row.value?` · ${format.format(row.value)} estimate`:' · Estimate unavailable')}</span>
    </div>
    {row.state==='help' && row.address && row.property_id && row.queue_id && <details open={focused} className="mt-2 text-sm">
      <summary className="cursor-pointer font-medium underline underline-offset-4">Review proposed home</summary>
      <form action={f=>submit(f,'confirm')} className="mt-3 flex flex-wrap items-center gap-3">
        <input type="hidden" name="contactId" value={row.id}/><input type="hidden" name="propertyId" value={row.property_id}/><input type="hidden" name="queueId" value={row.queue_id}/>
        <label className="flex items-center gap-2"><input required type="checkbox" name="checked" value="yes"/>I verified this address and unit belong to this client.</label>
        <Button type="submit" disabled={pending}>{pending?'Confirming…':'Confirm home'}</Button>
      </form>
    </details>}
    {row.can_add && (row.state==='no_address'||row.state==='help') && <details open={focused} className="mt-2 text-sm">
      <summary className="cursor-pointer font-medium underline underline-offset-4">{row.state==='help'?'Correct the address':'Add an address'}</summary>
      <form action={f=>submit(f,'address')} className="mt-3 grid max-w-lg gap-3 sm:grid-cols-2">
        <input type="hidden" name="contactId" value={row.id}/>
        <Field label="Street address"><Input name="address" autoComplete="off" required minLength={5} maxLength={150}/></Field>
        <Field label="Unit (if applicable)"><Input name="unit" autoComplete="off" maxLength={25}/></Field>
        <Field label="City"><Input name="city" autoComplete="off" required minLength={2} maxLength={80}/></Field>
        <Field label="Postal code"><Input name="postal" autoComplete="off" required maxLength={7} placeholder="M4K 3W1"/></Field>
        <Button type="submit" disabled={pending} className="justify-self-start">{pending?'Saving…':'Find home'}</Button>
      </form>
    </details>}
    {row.state==='help'&&!row.can_add&&!row.property_id&&<p className="mt-2 text-sm text-muted-foreground">This client has a linked property that needs a manual review. No report will send for an unverified home.</p>}
    {message&&<p className="mt-2 text-sm" role="status">{message}</p>}
  </li>;
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Copy, Upload, X } from 'lucide-react';
import s from './report-workspace.module.css';

type Props = { url?: string; sample: boolean };
const demoUrl = 'https://example.com/agent-preview';

export function HomeownerOnboarding({ url, sample }: Props) {
  const address = sample ? demoUrl : url;
  const importPath = sample ? '/sign-in?next=%2Fpeople%2Fimport' : '/people/import';
  const userPath = sample ? '/sign-in?next=%2Fme' : '/me';
  const [copy, setCopy] = useState<'idle'|'ok'|'error'>('idle');
  const modal = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (copy === 'error') { field.current?.focus(); field.current?.select(); return; }
    if (copy !== 'ok') return;
    const timer = window.setTimeout(() => setCopy('idle'),1900);
    return () => window.clearTimeout(timer);
  }, [copy]);
  async function copyInvite() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopy('ok');
    } catch {
      setCopy('error');
    }
  }
  const controls = <div className={s.enrolControls}>
    {address ? <>
      <button className={s.copyButton} onClick={copyInvite} type="button">{copy==='ok'?<Check size={15} aria-hidden="true"/>:<Copy size={15} aria-hidden="true"/>}{copy==='ok'?'Copied':sample?'Copy sample link':'Copy sign-up link'}</button>
      {copy==='error' && <label className={s.copyFallback}>Copy this address<input aria-label="Sign-up address" ref={field} value={address} readOnly/></label>}
      {copy==='ok' && <span className="sr-only" role="status">Sign-up link copied</span>}
    </> : <a className={s.copyButton} href={userPath}>Set up your sign-up link <ArrowUpRight size={15} aria-hidden="true"/></a>}
    <a className={s.importClients} href={importPath}><Upload size={15} aria-hidden="true"/>Import a CSV</a>
  </div>;
  return <>
    <button className={s.primary} type="button" onClick={()=>{setCopy('idle');modal.current?.showModal();}}>Add homeowners <ArrowUpRight size={16} aria-hidden="true"/></button>
    <dialog ref={modal} className={s.enrolDialog} aria-labelledby="onboard-dialog-heading">
      <form method="dialog"><button type="submit" aria-label="Close homeowner setup" className={s.dialogClose}><X size={20} aria-hidden="true"/></button></form>
      <h2 id="onboard-dialog-heading">Add homeowners</h2>
      {sample && <p className={s.sampleNote}>Preview only. The sample link is not a live invitation.</p>}
      {controls}
    </dialog>
  </>;
}

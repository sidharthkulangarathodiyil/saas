'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Copy, Link2, Upload, X } from 'lucide-react';
import s from './report-workspace.module.css';

type Props = { url?: string; sample: boolean };
const demoUrl = 'https://example.com/agent-preview';

export function HomeownerOnboarding({ url, sample, trigger = false }: Props & { trigger?: boolean }) {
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
  if (trigger) return <>
    <button className={s.primary} type="button" onClick={()=>{setCopy('idle');modal.current?.showModal();}}>Add homeowners <ArrowUpRight size={16} aria-hidden="true"/></button>
    <dialog ref={modal} className={s.enrolDialog} aria-labelledby="onboard-dialog-heading">
      <form method="dialog"><button type="submit" aria-label="Close homeowner setup" className={s.dialogClose}><X size={20} aria-hidden="true"/></button></form>
      <h2 id="onboard-dialog-heading">Add homeowners</h2>
      <p>Share your sign-up page with one homeowner, or import a CSV to add a list of clients.</p>
      {sample && <p className={s.sampleNote}>Preview only. The sample link is not a live invitation.</p>}
      {controls}
    </dialog>
  </>;
  return <section className={s.enrolPanel} aria-labelledby="onboard-panel-heading">
    <svg className={s.enrolArt} viewBox="0 0 290 220" fill="none" aria-hidden="true">
      <path d="m22 111 91-70 91 70m-164-8v73h147v-73m-92 73v-49h38v49" stroke="#ffd0a6" strokeWidth="1.2"/>
      <path d="m45 121 91-70 91 70m-164-8v73h147v-73m-92 73v-49h38v49" stroke="#ffd0a6" strokeWidth="1" opacity=".52"/>
      <path d="m68 131 91-70 91 70m-164-8v73h147v-73m-92 73v-49h38v49" stroke="#ffd0a6" strokeWidth=".9" opacity=".33"/>
      <path d="M11 176h255M38 186h239M61 196h222" stroke="#ffe0c3" strokeWidth=".6" opacity=".35"/>
    </svg>
    <header><Link2 size={16} aria-hidden="true"/><p>Homeowner setup</p></header>
    <h2 id="onboard-panel-heading">Add a homeowner</h2>
    <p className={s.enrolDescription}>{sample ? 'Try the sample sign-up link, or see how to import a client list.' : address ? 'Give clients a place to sign up for their home report.' : 'Set up a sign-up page, or import your existing clients.'}</p>
    {controls}
    <p className={s.enrolNext}>New sign-ups will appear in homeowner approvals.</p>
  </section>;
}

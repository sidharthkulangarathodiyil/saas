'use client';

import { useState } from 'react';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { Activity, ArrowLeft, ArrowRight, ArrowUpRight, FileSpreadsheet, House, Mail, Users } from 'lucide-react';
import s from './report-setup-studio.module.css';

type SetupData = { clients: number; linked: number; matching: number; review: number; estimates: number; sent: number };
const labels = ['Import clients','Match homes','Preview the report','Track activity'] as const;
const icons = [FileSpreadsheet,House,Mail,Activity] as const;
const num = new Intl.NumberFormat('en-CA');

function nextStep(d:SetupData) {
  if (!d.clients) return 0;
  if (d.review || d.matching || d.linked < d.clients) return 1;
  return d.sent ? 3 : 2;
}

export function ReportSetupStudio({ data:d, canInvite, sample=false }: { data:SetupData; canInvite:boolean; sample?:boolean }) {
  const [step,setStep]=useState(nextStep(d));
  const reduce=useReducedMotion();
  const secure = (path:string)=>sample ? '/sign-in?next='+encodeURIComponent(path) : path;
  const statuses = [
    d.clients ? `${num.format(d.clients)} in your book` : 'No clients yet',
    `${num.format(d.linked)} linked`,
    `${num.format(d.estimates)} with estimates`,
    d.sent ? `${num.format(d.sent)} clients sent a report` : 'No sends yet',
  ];
  const steps = [
    { title:'Start with your client list.', detail:'Upload a CSV from your CRM. Include names and emails, plus the home address and closing date if you have them.', action:'Import a CSV', href:secure('/people/import'), stats:[[d.clients,'Clients in your book']] },
    { title:'Check which homes matched.', detail:'Keyline matches imported addresses to properties. Check uncertain matches or missing addresses before using an estimate.', action:'Review home matches', href:secure('/people?homes=review'), stats:[[d.linked,'Homes linked'],[d.matching,'Matching'],[d.review,'Need review']] },
    { title:'See what clients will receive.', detail:'Check how the estimate and your branding appear in email and on the web. Check consent separately before sending.', action:'Open email sample', href:'/report-preview/email', stats:[[d.estimates,'Clients with estimates']] },
    { title:'See who needs a follow-up.', detail:'Use the report history for sends and tracked opens. Client signals shows replies, clicks, and portal activity. An email open alone is not proof someone read it.', action:'Open client signals', href:secure('/today/signals'), stats:[[d.sent,'Clients sent a report']] },
  ];
  const active=steps[step]!;
  return <MotionConfig reducedMotion="user"><main className={s.root}>
    <header className={s.top}>
      <a href={sample?'/workspace-preview':'/today'}><ArrowLeft size={15} aria-hidden="true"/>Report desk</a>
      {canInvite && <a href={secure('/me/team')}><Users size={16} aria-hidden="true"/>Invite agents <ArrowUpRight size={13} aria-hidden="true"/></a>}
    </header>
    <h1>Set up home reports</h1>
    {sample && <p className={s.sample}>Sample workspace</p>}
    <div className={s.studio}>
      <ol className={s.steps} aria-label="Setup steps">
        {labels.map((label,i)=>{const Icon=icons[i]!;return <li key={label}><button type="button" aria-current={i===step?'step':undefined} onClick={()=>setStep(i)}>
          <span className={s.stepIcon}><Icon size={18} aria-hidden="true"/></span><span><strong>{label}</strong><small>{statuses[i]}</small></span><span className={s.stepNum}>0{i+1}</span>
        </button></li>;})}
      </ol>
      <section className={s.detail} aria-label="Selected setup step">
        <div className={s.flow} aria-hidden="true">
          <svg viewBox="0 0 550 100" preserveAspectRatio="none">
            <path d="M26 75H154Q175 75 175 51V44Q175 25 200 25H340Q363 25 363 49V53Q363 75 384 75H524" fill="none" stroke="#62402e" strokeWidth="1"/>
            <motion.path key={step} d="M26 75H154Q175 75 175 51V44Q175 25 200 25H340Q363 25 363 49V53Q363 75 384 75H524" fill="none" stroke="#ffc28e" strokeWidth="2"
              initial={reduce ? false : {pathLength: Math.max(.05,step/4)}} animate={{pathLength:(step+1)/4}} transition={{duration:reduce?0:.46,ease:'easeOut'}}/>
          </svg>
          <div className={s.nodes}>{icons.map((Icon,i)=><span key={i} data-current={i===step} data-before={i<step}><Icon size={18}/></span>)}</div>
        </div>
        <AnimatePresence initial={false} mode="wait">
          <motion.div key={step} className={s.content} initial={reduce ? false : {opacity:0,y:6}} animate={{opacity:1,y:0}} exit={reduce ? undefined : {opacity:0,y:-4}} transition={{duration:reduce?0:.17}}>
            <p className={s.eyebrow}>Step {step+1} of 4</p>
            <h2>{active.title}</h2>
            <p className={s.explain}>{active.detail}</p>
            <dl className={s.counts}>
              {active.stats.map(([value,label])=><div key={label}><dt>{label}</dt><dd>{num.format(Number(value))}</dd></div>)}
            </dl>
            <div className={s.actions}>
              <a className={s.cta} href={active.href}>{active.action} <ArrowUpRight size={15} aria-hidden="true"/></a>
              {step===2 && <><a href="/report-preview">Open web report <ArrowUpRight size={13} aria-hidden="true"/></a><a href={secure('/consent')}>Check consent <ArrowUpRight size={13} aria-hidden="true"/></a></>}
              {step<3 && <button type="button" onClick={()=>setStep(step+1)}>Next step <ArrowRight size={14} aria-hidden="true"/></button>}
            </div>
          </motion.div>
        </AnimatePresence>
      </section>
    </div>
  </main></MotionConfig>;
}

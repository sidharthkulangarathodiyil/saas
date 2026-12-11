'use client';

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import s from './report-workspace.module.css';

export function ReportPreviewSwitch({ children, emailHtml }: { children: ReactNode; emailHtml: string }) {
  const [format, setFormat] = useState<'web'|'email'>('web');
  const reduce = useReducedMotion();
  const link = format === 'email' ? '/report-preview/email' : '/report-preview';

  return <section className={s.preview} aria-labelledby="preview-heading">
    <div className={s.sheetHeading}><h2 id="preview-heading">Sample report</h2>
      <div className={s.previewOptions} role="group" aria-label="Preview format">
        <button type="button" aria-pressed={format==='web'} onClick={()=>setFormat('web')}>Web</button>
        <button type="button" aria-pressed={format==='email'} onClick={()=>setFormat('email')}>Email</button>
      </div>
    </div>
    <div className={s.switchStage}>
      <AnimatePresence initial={false} mode="wait">
        <motion.div key={format} initial={reduce ? false : {opacity:0,y:5}} animate={{opacity:1,y:0}}
          exit={reduce ? undefined : {opacity:0,y:-3}} transition={{duration:reduce ? 0 : .16,ease:'easeOut'}}>
          {format==='web' ? children :
            <iframe className={s.emailFrame} srcDoc={emailHtml} title="Sample report email" sandbox=""/>}
        </motion.div>
      </AnimatePresence>
    </div>
    <a className={s.openReport} href={link}>{format === 'email' ? 'Open email preview' : 'Open web report'} <ArrowUpRight size={16} aria-hidden="true"/></a>
  </section>;
}

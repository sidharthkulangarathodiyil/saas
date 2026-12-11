'use client';
/** Brokerage onboarding: paste many agent emails (or drop a CSV) and invite them all at once. */
import { useActionState, useState } from 'react';
import { Users, FileUp, Send, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import { inviteMany, type BulkState } from './actions';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function BulkInvite() {
  const [state, action, pending] = useActionState<BulkState, FormData>(inviteMany, {});
  const [text, setText] = useState('');
  const count = new Set(text.match(/[^\s,;<>"']+@[^\s,;<>"']+\.[a-z]{2,}/gi) ?? []).size;
  return (
    <Card className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-brand opacity-10 blur-3xl" />
      <form action={action} className="relative grid gap-4 p-6">
        <div className="flex items-start gap-3"><span className="grid size-10 place-items-center rounded-full bg-brand text-white"><Users className="size-5" /></span>
          <div><h2 className="text-lg font-semibold">Invite your whole team</h2><p className="text-[15px] text-muted-foreground">Paste agent emails, or drop your roster CSV. Each agent gets an email, sets up their page in 2 minutes and imports their clients.</p></div></div>
        <textarea name="emails" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'jane@yourbrokerage.ca\nomar@yourbrokerage.ca, mei@yourbrokerage.ca'}
          className="w-full rounded-md bg-card p-4 font-mono text-sm ring-1 ring-inset ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-violet"><FileUp className="size-4" />Use a CSV file
            <input type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((csv) => setText((t) => `${t}\n${csv}`.trim())); }} /></label>
          <Button variant="primary" disabled={pending || !count}><Send />{pending ? 'Sending invites…' : count ? `Invite ${count} ${count === 1 ? 'agent' : 'agents'}` : 'Invite agents'}</Button>
        </div>
        {state.error ? <p role="alert" className="text-destructive">{state.error}</p> : null}
        {state.ok ? (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} role="status" className="flex items-center gap-2 rounded-lg bg-success-soft px-4 py-3 text-success">
            <CheckCircle2 className="size-5" />{state.sent} {state.sent === 1 ? 'invite' : 'invites'} sent{state.skipped?.length ? ` · ${state.skipped.length} already on the team or invited` : ''}.
          </motion.p>) : null}
      </form>
    </Card>
  );
}

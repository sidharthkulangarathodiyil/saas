'use client';
/** Brokerage onboarding: invite agents from a pasted list or CSV. */
import { useActionState, useRef, useState } from 'react';
import { Users, FileUp, Send } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { inviteMany, type BulkState } from './actions';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { inviteEmailCandidates, INVITE_STATUS_TEXT, type InviteStatus } from '@/lib/team-invite-input';

const TONE = {
  sent: 'success', member: 'neutral', already_invited: 'neutral', failed: 'danger', unknown: 'warning', invalid: 'danger',
} as const satisfies Record<InviteStatus, string>;

export function BulkInvite() {
  const [state, action, pending] = useActionState<BulkState, FormData>(inviteMany, {});
  const [text, setText] = useState('');
  const [fileError, setFileError] = useState('');
  const listInput = useRef<HTMLTextAreaElement>(null);
  const reduceMotion = useReducedMotion();
  const count = inviteEmailCandidates(text).length;
  const results = state.results ?? [];
  const sent = results.filter((r) => r.status === 'sent').length;
  const skipped = results.filter((r) => r.status === 'member' || r.status === 'already_invited').length;
  const failed = results.filter((r) => r.status === 'failed');
  const notConfirmed = results.filter((r) => r.status === 'unknown').length;
  const invalid = results.filter((r) => r.status === 'invalid').length;

  return (
    <Card className="relative overflow-hidden">
      <form action={action} aria-busy={pending} className="relative grid gap-4 p-6">
        <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand text-white"><Users className="size-5" /></span>
          <div><h2 className="text-lg font-semibold">Invite your whole team</h2><p className="text-[15px] text-muted-foreground">Paste agent emails or upload a CSV.</p></div></div>
        <label htmlFor="agent-emails" className="sr-only">Agent email addresses</label>
        <textarea ref={listInput} id="agent-emails" name="emails" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'jane@yourbrokerage.ca\nomar@yourbrokerage.ca, mei@yourbrokerage.ca'}
          className="w-full rounded-md bg-card p-4 font-mono text-sm ring-1 ring-inset ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md text-sm font-medium text-violet focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-ring"><FileUp className="size-4" />Use a CSV file
            <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              e.target.value = '';
              if (f.size > 250_000) { setFileError('Use a CSV file under 250 KB.'); return; }
              setFileError('');
              void f.text().then((csv) => setText((t) => `${t}\n${csv}`.trim()), () => setFileError("Couldn't read that CSV."));
            }} /></label>
          <Button variant="primary" disabled={pending || !count || count > 500}><Send />{pending ? 'Sending invites…' : count ? `Invite ${count} ${count === 1 ? 'agent' : 'agents'}` : 'Invite agents'}</Button>
        </div>
        {count > 500 ? <p role="alert" className="text-destructive">Use up to 500 addresses at a time.</p> : null}
        {fileError ? <p role="alert" className="text-destructive">{fileError}</p> : null}
        {state.error ? <p role="alert" className="text-destructive">{state.error}</p> : null}
        {results.length ? (
          <motion.div initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="grid gap-3 rounded-lg border border-border p-4">
            <p role="status" className="text-sm font-medium">
              {sent} sent{skipped ? ` · ${skipped} already on your team or invited` : ''}{failed.length ? ` · ${failed.length} not sent` : ''}
              {notConfirmed ? ` · ${notConfirmed} not confirmed` : ''}{invalid ? ` · ${invalid} invalid` : ''}
            </p>
            <ul aria-label="Invite results" className="max-h-64 divide-y divide-border overflow-auto">
              {results.map(({ email, status }) => (
                <li key={email} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                  <span className="min-w-0 break-all">{email}</span><Badge tone={TONE[status]}>{INVITE_STATUS_TEXT[status]}</Badge>
                </li>
              ))}
            </ul>
            {notConfirmed ? <p className="text-sm text-muted-foreground">Unconfirmed invites won’t be sent again automatically. Check with those recipients first.</p> : null}
            {failed.length ? <Button type="button" variant="secondary" size="sm" className="justify-self-start" disabled={pending} onClick={() => {
              setText(failed.map(({ email }) => email).join('\n'));
              listInput.current?.focus();
            }}>Use only addresses that weren’t sent</Button> : null}
          </motion.div>) : null}
      </form>
    </Card>
  );
}

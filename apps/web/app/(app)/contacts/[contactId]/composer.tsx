'use client';
/** Email or text one person: only the channels they allow, their latest reply quoted, a few honest starters. */
import { useActionState, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Mail, MessageSquare, Send, StickyNote, CornerDownRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { sendMessage, saveNote, type SendState } from './actions';

interface Props {
  contactId: string; firstName: string; agentFirst: string;
  email: { allowed: boolean; reason: string; to: string | null };
  sms: { allowed: boolean; reason: string; to: string | null };
  reply: { body: string; channel: 'email' | 'sms'; at: string } | null;
  homeLine: string | null; open: boolean;
  /** A ready message, e.g. when sending a valuation report. */
  draft?: { subject: string; body: string } | null;
}

export function Composer(p: Props) {
  const startChannel: 'email' | 'sms' = p.reply?.channel === 'sms' && p.sms.allowed ? 'sms' : p.email.allowed ? 'email' : 'sms';
  const [channel, setChannel] = useState<'email' | 'sms'>(startChannel);
  const [mode, setMode] = useState<'message' | 'note'>('message');
  const [subject, setSubject] = useState(p.draft?.subject ?? (p.reply ? 'Re: your home report' : ''));
  const [body, setBody] = useState(p.draft?.body ?? '');
  const [state, action, pending] = useActionState<SendState, FormData>(sendMessage, {});
  const [noteState, noteAction, notePending] = useActionState<SendState, FormData>(saveNote, {});
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { if (p.open) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [p.open]);
  useEffect(() => { if (state.ok) { toast.success(state.ok); setBody(''); } }, [state]);
  useEffect(() => { if (noteState.ok) { toast.success(noteState.ok); setBody(''); } }, [noteState]);

  const perm = channel === 'email' ? p.email : p.sms;
  const none = !p.email.allowed && !p.sms.allowed;
  const starters = [
    p.reply ? { t: 'Reply', s: 'Re: your home report', b: `Hi ${p.firstName},\n\nThanks for getting back to me. ` } : null,
    { t: 'Check in', s: `Quick check-in`, b: `Hi ${p.firstName},\n\nHope you're well! I was looking at a few recent sales near you and thought of you. Any plans for the home this year? Happy to run updated numbers whenever it's useful.\n\n${p.agentFirst}` },
    p.homeLine ? { t: 'Value update', s: 'Your home value this month', b: `Hi ${p.firstName},\n\nHomes like yours sold well this month. ${p.homeLine} Want me to walk you through what's behind it?\n\n${p.agentFirst}` } : null,
    { t: 'Renewal', s: 'Your mortgage renewal', b: `Hi ${p.firstName},\n\nYour mortgage may be up for renewal soon. Before you sign the bank's offer, it's worth knowing what your home is worth today — it can change your options. Want a quick call?\n\n${p.agentFirst}` },
  ].filter((x): x is { t: string; s: string; b: string } => !!x);

  return (
    <div ref={ref}>
      <Card className={cn('grid gap-4 p-6', p.open && 'ring-2 ring-violet/40')}>
        <div className="flex flex-wrap items-center gap-2">
          <Tab on={mode === 'message' && channel === 'email'} disabled={!p.email.allowed} onClick={() => { setMode('message'); setChannel('email'); }}><Mail className="size-4" />Email</Tab>
          <Tab on={mode === 'message' && channel === 'sms'} disabled={!p.sms.allowed} onClick={() => { setMode('message'); setChannel('sms'); }}><MessageSquare className="size-4" />Text</Tab>
          <Tab on={mode === 'note'} onClick={() => setMode('note')}><StickyNote className="size-4" />Note</Tab>
        </div>

        {p.reply && mode === 'message' ? (
          <div className="grid gap-1 rounded-lg bg-secondary px-4 py-3">
            <span className="text-sm text-muted-foreground">{p.firstName} wrote · {p.reply.at}</span>
            <p className="m-0 whitespace-pre-wrap text-[15px]">{p.reply.body}</p>
          </div>
        ) : null}

        {mode === 'note' ? (
          <form action={noteAction} className="grid gap-3">
            <input type="hidden" name="contactId" value={p.contactId} />
            <Textarea name="body" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={`Something to remember about ${p.firstName}`} />
            {noteState.error ? <p role="alert" className="m-0 text-destructive">{noteState.error}</p> : null}
            <Button variant="dark" disabled={notePending || !body.trim()} className="justify-self-start">{notePending ? 'Saving…' : 'Save note'}</Button>
          </form>
        ) : none ? (
          <p className="m-0 text-[15px] text-muted-foreground">You can&apos;t email or text {p.firstName} yet. {p.email.reason} Call them, or send a postcard with a QR code so they can say yes.</p>
        ) : !perm.allowed ? (
          <p className="m-0 text-[15px] text-muted-foreground">{perm.reason}</p>
        ) : (
          <form action={action} className="grid gap-3">
            <input type="hidden" name="contactId" value={p.contactId} />
            <input type="hidden" name="channel" value={channel} />
            <div className="flex flex-wrap gap-2">
              {starters.map((s) => (
                <button key={s.t} type="button" onClick={() => { setSubject(s.s); setBody(s.b); }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-muted px-3 py-1.5 text-sm font-medium text-muted-foreground ring-1 ring-inset ring-border/70 hover:bg-secondary hover:text-foreground">
                  <CornerDownRight className="size-3.5" />{s.t}</button>
              ))}
            </div>
            <span className="text-sm text-muted-foreground">To {perm.to}</span>
            {channel === 'email' ? <Input name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" aria-label="Subject" /> : null}
            <Textarea name="body" rows={channel === 'email' ? 7 : 3} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Message"
              placeholder={channel === 'email' ? `Write to ${p.firstName}…` : `Text ${p.firstName}…`} />
            <span className="text-[13px] text-muted-foreground">
              {channel === 'email' ? 'Your name, brokerage, mailing address and an unsubscribe link are added at the bottom.' : `Adds your name and “Reply STOP to opt out”. ${body.length} characters.`}
            </span>
            {state.error ? <p role="alert" className="m-0 text-destructive">{state.error}</p> : null}
            <Button variant="primary" disabled={pending || !body.trim()} className="justify-self-start"><Send />{pending ? 'Sending…' : channel === 'email' ? 'Send email' : 'Send text'}</Button>
          </form>
        )}
      </Card>
    </div>
  );
}

function Tab({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={on}
      className={cn('inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        on ? 'bg-ink text-white' : 'bg-muted text-muted-foreground ring-1 ring-inset ring-border/70 hover:bg-secondary')}>{children}</button>
  );
}

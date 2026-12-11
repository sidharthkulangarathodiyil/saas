'use client';
import { useActionState, useState } from 'react';
import { Send } from 'lucide-react';
import { inviteTeammate, type InviteState } from './actions';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { INVITE_STATUS_TEXT } from '@/lib/team-invite-input';

const ROLES = [
  { id: 'assistant', label: 'Assistant', desc: 'Works on your clients and sends in your name. Free.' },
  { id: 'agent', label: 'Agent on my team', desc: 'Has their own clients with the team brand. Uses a seat.' },
  { id: 'viewer', label: 'View only', desc: 'Can see people and reports, change nothing. Free.' },
] as const;

export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteTeammate, {});
  const [role, setRole] = useState<(typeof ROLES)[number]['id']>('assistant');
  const [email, setEmail] = useState('');
  const result = state.result;
  return (
    <Card>
      <form action={action} aria-busy={pending} className="grid gap-4 p-6">
        <Field label="Their email"><Input name="email" type="email" required maxLength={254} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <fieldset className="grid gap-2">
          <legend className="sr-only">What will they do?</legend>
          {ROLES.map((r) => (
            <label key={r.id} className={cn('cursor-pointer rounded-lg px-4 py-3.5 text-left text-sm ring-inset transition-[box-shadow,background-color] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring',
                role === r.id ? 'bg-secondary ring-2 ring-ink' : 'bg-card ring-1 ring-border hover:bg-muted')}>
              <input className="sr-only" type="radio" name="role" value={r.id} checked={role === r.id} onChange={() => setRole(r.id)} />
              <strong className="block text-base font-semibold">{r.label}</strong><span className="text-muted-foreground">{r.desc}</span>
            </label>
          ))}
        </fieldset>
        {state.error ? <p role="alert" className="text-destructive">{state.error}</p> : null}
        {result ? <p role="status" className={cn('break-all', result.status === 'sent' ? 'text-success' : result.status === 'failed' ? 'text-destructive' : 'text-muted-foreground')}>
          {result.status === 'sent' ? `Invite sent to ${result.email}.` : `${result.email}: ${INVITE_STATUS_TEXT[result.status]}.`}
          {result.status === 'unknown' ? ' Check with them before requesting another invite.' : ''}
        </p> : null}
        <Button variant="primary" size="lg" disabled={pending}><Send />{pending ? 'Sending…' : 'Send invite'}</Button>
      </form>
    </Card>
  );
}

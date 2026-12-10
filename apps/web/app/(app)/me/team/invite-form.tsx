'use client';
import { useActionState, useState } from 'react';
import { Send } from 'lucide-react';
import { inviteTeammate, type InviteState } from './actions';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const ROLES = [
  { id: 'assistant', label: 'Assistant', desc: 'Works on your clients and sends in your name. Free.' },
  { id: 'agent', label: 'Agent on my team', desc: 'Has their own clients with the team brand. Uses a seat.' },
  { id: 'viewer', label: 'View only', desc: 'Can see people and reports, change nothing. Free.' },
] as const;

export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteTeammate, {});
  const [role, setRole] = useState<(typeof ROLES)[number]['id']>('assistant');
  return (
    <Card>
      <form action={action} className="grid gap-4 p-6">
        <Field label="Their email"><Input name="email" type="email" required autoComplete="off" /></Field>
        <input type="hidden" name="role" value={role} />
        <div role="radiogroup" aria-label="What will they do?" className="grid gap-2">
          {ROLES.map((r) => (
            <button key={r.id} type="button" role="radio" aria-checked={role === r.id} onClick={() => setRole(r.id)}
              className={cn('rounded-lg px-4 py-3.5 text-left text-sm ring-inset transition-[box-shadow,background-color]',
                role === r.id ? 'bg-secondary ring-2 ring-ink' : 'bg-card ring-1 ring-border hover:bg-muted')}>
              <strong className="block text-base font-semibold">{r.label}</strong><span className="text-muted-foreground">{r.desc}</span>
            </button>
          ))}
        </div>
        {state.error ? <p role="alert" className="text-destructive">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-success">Invite sent to {state.sentTo} ✓</p> : null}
        <Button variant="primary" size="lg" disabled={pending}><Send />{pending ? 'Sending…' : 'Send invite'}</Button>
      </form>
    </Card>
  );
}

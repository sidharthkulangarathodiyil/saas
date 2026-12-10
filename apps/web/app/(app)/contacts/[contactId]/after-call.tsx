'use client';
import { useActionState, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Phone } from 'lucide-react';
import { Orb } from '@/components/keyline/orb';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/input';
import { saveAfterCall, type AfterCallState } from './actions';

const OUTCOMES = [
  { id: 'great', label: 'Went well' }, { id: 'later', label: 'Call back later' },
  { id: 'no_answer', label: 'No answer' }, { id: 'not_interested', label: "Don't call again" },
] as const;

export function AfterCall({ contactId, firstName, phone, open }: { contactId: string; firstName: string; phone: string | null; open: boolean }) {
  const [shown, setShown] = useState(open);
  const [outcome, setOutcome] = useState<string>('');
  const [state, action, pending] = useActionState<AfterCallState, FormData>(saveAfterCall, {});
  useEffect(() => { if (state.ok) toast.success('Call saved', { description: 'Today is updated.' }); }, [state.ok]);
  if (state.ok) return <p role="status" className="flex items-center gap-3 text-success"><Orb size={28} mood="happy" />Saved ✓</p>;
  return (
    <Card className="grid gap-3 p-6">
      {phone ? <Button asChild variant="primary" size="lg" block><a href={`tel:${phone}`} onClick={() => setShown(true)}><Phone />Call {firstName}</a></Button> : null}
      {!shown ? <Button type="button" variant="link" onClick={() => setShown(true)}>Log a call</Button> : (
        <form action={action} className="grid gap-3">
          <input type="hidden" name="contactId" value={contactId} />
          <input type="hidden" name="outcome" value={outcome} />
          <div className="font-semibold">How did it go?</div>
          <div className="grid grid-cols-2 gap-2">
            {OUTCOMES.map((o) => (
              <Button key={o.id} type="button" aria-pressed={outcome === o.id} onClick={() => setOutcome(o.id)} variant={outcome === o.id ? 'dark' : 'secondary'}>{o.label}</Button>
            ))}
          </div>
          <Textarea name="body" rows={3} placeholder="A quick note (optional)" />
          <select name="followUpDays" defaultValue={outcome === 'later' ? '7' : ''} aria-label="Follow-up"
            className="h-12 rounded-md bg-card px-4 text-base ring-1 ring-inset ring-border focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">No follow-up</option><option value="3">In 3 days</option><option value="7">In a week</option><option value="30">In a month</option><option value="90">In 3 months</option>
          </select>
          {state.error ? <p role="alert" className="text-destructive">{state.error}</p> : null}
          <Button variant="dark" size="lg" disabled={pending || !outcome}>{pending ? 'Saving…' : 'Save'}</Button>
        </form>
      )}
    </Card>
  );
}

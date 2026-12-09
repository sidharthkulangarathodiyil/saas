'use client';
import { useActionState, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Orb } from '@/components/keyline/orb';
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
    <section style={{ background: '#fff', borderRadius: 24, padding: 24, display: 'grid', gap: 12, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
      {phone ? <a href={`tel:${phone}`} onClick={() => setShown(true)} style={{ minHeight: 52, borderRadius: 16, background: '#d1006f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', fontWeight: 500 }}>Call {firstName}</a> : null}
      {!shown ? <button type="button" onClick={() => setShown(true)} style={{ background: 'none', border: 0, color: '#6d3ff2', font: '500 15px Poppins, sans-serif', cursor: 'pointer' }}>Log a call</button> : (
        <form action={action} style={{ display: 'grid', gap: 10 }}>
          <input type="hidden" name="contactId" value={contactId} />
          <input type="hidden" name="outcome" value={outcome} />
          <div style={{ fontWeight: 600 }}>How did it go?</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {OUTCOMES.map((o) => (
              <button key={o.id} type="button" aria-pressed={outcome === o.id} onClick={() => setOutcome(o.id)}
                style={{ minHeight: 48, borderRadius: 14, border: outcome === o.id ? 0 : '1.5px solid #e6e1f0', background: outcome === o.id ? '#14121f' : '#fff', color: outcome === o.id ? '#fff' : '#14121f', font: '500 15px Poppins, sans-serif', cursor: 'pointer' }}>{o.label}</button>
            ))}
          </div>
          <textarea name="body" rows={3} placeholder="A quick note (optional)" style={{ font: '400 16px Poppins, sans-serif', padding: 14, borderRadius: 14, border: '1.5px solid #e6e1f0' }} />
          <select name="followUpDays" defaultValue={outcome === 'later' ? '7' : ''} style={{ font: '400 16px Poppins, sans-serif', padding: 12, borderRadius: 14, border: '1.5px solid #e6e1f0' }}>
            <option value="">No follow-up</option><option value="3">In 3 days</option><option value="7">In a week</option><option value="30">In a month</option><option value="90">In 3 months</option>
          </select>
          {state.error ? <p role="alert" style={{ margin: 0, color: '#a3122e' }}>{state.error}</p> : null}
          <button disabled={pending || !outcome} style={{ minHeight: 52, borderRadius: 16, border: 0, background: '#14121f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer', opacity: outcome ? 1 : 0.5 }}>{pending ? 'Saving…' : 'Save'}</button>
        </form>
      )}
    </section>
  );
}

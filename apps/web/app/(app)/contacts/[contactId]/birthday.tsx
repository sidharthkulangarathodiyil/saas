'use client';
/** Small inline birthday editor: birthdays drive the "Upcoming dates" list on Today. */
import { useState, useTransition } from 'react';
import { Cake, Check } from 'lucide-react';
import { saveBirthday } from './actions';

export function BirthdayForm({ contactId, value, firstName }: { contactId: string; value: string | null; firstName: string }) {
  const [v, setV] = useState(value ?? ''), [saved, setSaved] = useState(false), [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <form className="flex flex-wrap items-center gap-2 text-sm" onSubmit={(e) => {
      e.preventDefault();
      setError(undefined);
      start(async () => {
        try {
          const result = await saveBirthday(contactId, v || null);
          if (!result.ok) return setError(result.error ?? 'Birthday not saved. Try again.');
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        } catch {
          setError('Birthday not saved. Try again.');
        }
      });
    }}>
      <Cake className="size-4 text-violet" /><label htmlFor="bday" className="text-muted-foreground">{firstName}&apos;s birthday</label>
      <input id="bday" type="date" value={v} disabled={pending} onChange={(e) => { setV(e.target.value); setSaved(false); setError(undefined); }} className="h-9 rounded-md bg-card px-3 ring-1 ring-inset ring-border" />
      <button disabled={pending || v === (value ?? '')} className="h-9 rounded-md bg-ink px-3 font-medium text-white disabled:opacity-40">{saved ? <Check className="size-4" /> : pending ? 'Saving…' : 'Save'}</button>
      {saved ? <span role="status" className="sr-only">Birthday saved.</span> : null}
      {error ? <p role="alert" className="w-full text-destructive">{error}</p> : null}
    </form>
  );
}

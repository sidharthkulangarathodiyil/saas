'use client';
import { useActionState } from 'react';
import { Share2, Ticket } from 'lucide-react';
import { sendInboxPass, type PassState } from './actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function InboxPassButton({ contactId, firstName }: { contactId: string; firstName: string }) {
  const [s, action, pending] = useActionState<PassState, FormData>(sendInboxPass, {});
  if (s.ok && !s.link) return <p role="status" className="text-success">Inbox Pass texted to {firstName} ✓</p>;
  if (s.link) return (
    <div className="grid gap-2">
      <p>We can't text {firstName} from Keyline yet, so send this from your own phone:</p>
      <Input readOnly value={s.link} onFocus={(e) => e.currentTarget.select()} className="text-sm" />
      <Button type="button" variant="dark" onClick={() => navigator.share ? navigator.share({ text: `Hi ${firstName}, here's your home report link: ${s.link}` }) : navigator.clipboard.writeText(s.link!)}>
        <Share2 />Share</Button>
    </div>);
  return (
    <form action={action}>
      <input type="hidden" name="contactId" value={contactId} />
      {s.error ? <p role="alert" className="mb-2 text-destructive">{s.error}</p> : null}
      <Button disabled={pending}><Ticket />{pending ? 'Sending…' : 'Send Inbox Pass'}</Button>
    </form>);
}

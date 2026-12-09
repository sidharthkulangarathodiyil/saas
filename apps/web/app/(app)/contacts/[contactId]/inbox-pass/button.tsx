'use client';
import { useActionState } from 'react';
import { sendInboxPass, type PassState } from './actions';

export function InboxPassButton({ contactId, firstName }: { contactId: string; firstName: string }) {
  const [s, action, pending] = useActionState<PassState, FormData>(sendInboxPass, {});
  if (s.ok && !s.link) return <p role="status" style={{ margin: 0, color: '#0b5e41' }}>Inbox Pass texted to {firstName} ✓</p>;
  if (s.link) return (
    <div style={{ display: 'grid', gap: 8 }}>
      <p style={{ margin: 0 }}>We can't text {firstName} from Keyline yet, so send this from your own phone:</p>
      <input readOnly value={s.link} onFocus={(e) => e.currentTarget.select()} style={{ font: '400 14px Poppins, sans-serif', padding: 12, borderRadius: 12, border: '1.5px solid #e6e1f0' }} />
      <button type="button" onClick={() => navigator.share ? navigator.share({ text: `Hi ${firstName}, here's your home report link: ${s.link}` }) : navigator.clipboard.writeText(s.link!)}
        style={{ minHeight: 48, borderRadius: 14, border: 0, background: '#14121f', color: '#fff', cursor: 'pointer' }}>Share</button>
    </div>);
  return (
    <form action={action}>
      <input type="hidden" name="contactId" value={contactId} />
      {s.error ? <p role="alert" style={{ margin: '0 0 8px', color: '#a3122e' }}>{s.error}</p> : null}
      <button disabled={pending} style={{ minHeight: 48, padding: '0 18px', borderRadius: 14, border: '1.5px solid #e6e1f0', background: '#fff', font: '500 15px Poppins, sans-serif', cursor: 'pointer' }}>
        {pending ? 'Sending…' : 'Send Inbox Pass'}</button>
    </form>);
}

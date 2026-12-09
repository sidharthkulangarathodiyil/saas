'use client';
import { useActionState, useState } from 'react';
import { inviteTeammate, type InviteState } from './actions';

const ROLES = [
  { id: 'assistant', label: 'Assistant', desc: 'Works on your clients and sends in your name. Free.' },
  { id: 'agent', label: 'Agent on my team', desc: 'Has their own clients with the team brand. Uses a seat.' },
  { id: 'viewer', label: 'View only', desc: 'Can see people and reports, change nothing. Free.' },
] as const;

export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteTeammate, {});
  const [role, setRole] = useState<(typeof ROLES)[number]['id']>('assistant');
  return (
    <form action={action} style={{ background: '#fff', borderRadius: 24, padding: 24, display: 'grid', gap: 14, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
      <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 500 }}>Their email
        <input name="email" type="email" required style={{ font: '400 16px Poppins, sans-serif', padding: '14px 16px', borderRadius: 14, border: '1.5px solid #e6e1f0' }} />
      </label>
      <input type="hidden" name="role" value={role} />
      <div role="radiogroup" aria-label="What will they do?" style={{ display: 'grid', gap: 8 }}>
        {ROLES.map((r) => (
          <button key={r.id} type="button" role="radio" aria-checked={role === r.id} onClick={() => setRole(r.id)}
            style={{ textAlign: 'left', padding: '14px 16px', borderRadius: 16, background: role === r.id ? '#fbfaff' : '#fff', border: role === r.id ? '2px solid #14121f' : '1.5px solid #e6e1f0', font: '400 14px Poppins, sans-serif', cursor: 'pointer' }}>
            <strong style={{ display: 'block', fontSize: 16, fontWeight: 600 }}>{r.label}</strong><span style={{ color: '#5c5870' }}>{r.desc}</span>
          </button>
        ))}
      </div>
      {state.error ? <p role="alert" style={{ margin: 0, color: '#a3122e' }}>{state.error}</p> : null}
      {state.ok ? <p role="status" style={{ margin: 0, color: '#0b5e41' }}>Invite sent to {state.sentTo} ✓</p> : null}
      <button disabled={pending} style={{ minHeight: 52, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer' }}>
        {pending ? 'Sending…' : 'Send invite'}
      </button>
    </form>
  );
}

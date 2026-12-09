'use client';
import { useActionState, useEffect, useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { joinAgent, type JoinState } from './actions';

export function JoinForm({ handle }: { handle: string }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [state, action, pending] = useActionState<JoinState, FormData>(joinAgent, {});
  useEffect(() => { authClient.getSession().then((s) => setSignedIn(!!s.data)); }, []);
  const box = { display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: '21px' } as const;
  const btn = { minHeight: 56, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' } as const;
  if (signedIn === null) return null;
  if (!signedIn) return <a href={`/sign-up?next=/${handle}`} style={btn}>Get my home report</a>;
  return (
    <form action={action} style={{ display: 'grid', gap: 12 }}>
      <input type="hidden" name="handle" value={handle} />
      <label style={box}><input type="checkbox" name="vow" required /> I agree to the website terms and that sold information is for my personal use only.</label>
      <label style={box}><input type="checkbox" name="emailOk" /> Yes, email me my monthly home report and market updates. I can unsubscribe any time. (optional)</label>
      {state.error ? <p role="alert" style={{ margin: 0, color: '#a3122e' }}>{state.error}</p> : null}
      <button disabled={pending} style={btn}>{pending ? 'One moment…' : 'Continue'}</button>
    </form>
  );
}

import type { ReactNode, InputHTMLAttributes } from 'react';

export function AuthShell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#fbfaff', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 440, display: 'grid', gap: 20 }}>
        <span aria-hidden style={{ width: 56, height: 56, borderRadius: 999, background: 'radial-gradient(55% 55% at 28% 78%, rgba(255,138,61,.95) 0%, rgba(255,107,44,0) 100%), radial-gradient(60% 60% at 82% 30%, rgba(109,63,242,.95) 0%, rgba(109,63,242,0) 100%), radial-gradient(70% 70% at 50% 45%, #e6007e 0%, #b8006a 100%)' }} />
        <div>
          <h1 style={{ margin: 0, fontSize: 30, lineHeight: '38px', fontWeight: 600 }}>{title}</h1>
          {sub ? <p style={{ margin: '6px 0 0', fontSize: 16, color: '#5c5870' }}>{sub}</p> : null}
        </div>
        {children}
      </div>
    </main>
  );
}

export function Field({ label, hint, ...rest }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 500 }}>
      {label}
      <input {...rest} style={{ font: '400 16px/24px Poppins, sans-serif', padding: '14px 16px', borderRadius: 14, border: '1.5px solid #e6e1f0' }} />
      {hint ? <span style={{ fontSize: 13, fontWeight: 400, color: '#5c5870' }}>{hint}</span> : null}
    </label>
  );
}

export function BigButton({ children, disabled, onClick, type = 'submit' }: { children: ReactNode; disabled?: boolean; onClick?: () => void; type?: 'submit' | 'button' }) {
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      style={{ minHeight: 56, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1, boxShadow: '0 10px 24px rgba(209,0,111,.22)' }}>
      {children}
    </button>
  );
}

export function ErrorLine({ children }: { children: ReactNode }) {
  return <p role="alert" style={{ margin: 0, color: '#a3122e', fontSize: 14 }}>{children}</p>;
}

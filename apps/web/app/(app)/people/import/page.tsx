'use client';
import { useActionState } from 'react';
import { runImport, type ImportState } from './actions';

export default function ImportPage() {
  const [state, action, pending] = useActionState<ImportState, FormData>(runImport, { step: 'idle' });
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '48px 32px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 20 }}>
      <a href="/people" style={{ color: '#6d3ff2', fontWeight: 500, textDecoration: 'none' }}>← People</a>
      <h1 style={{ margin: 0, fontSize: 32, fontWeight: 600 }}>Bring in your people</h1>

      {state.step === 'done' ? (
        <section style={card}>
          <h2 style={{ margin: 0, fontSize: 22 }}>{state.saved} people added ✓</h2>
          <p style={muted}>We're finding their homes now. You'll see values in a few minutes.</p>
          {state.skippedExisting ? <p style={muted}>{state.skippedExisting} were already in People, so we left them as they were.</p> : null}
          {state.duplicatesInFile ? <p style={muted}>{state.duplicatesInFile} appeared twice in the file; we kept the first.</p> : null}
          {state.problems.length ? (
            <details>
              <summary style={{ cursor: 'pointer', fontWeight: 500 }}>{state.problems.length} rows need a look</summary>
              <ul>{state.problems.slice(0, 50).map((p, i) => <li key={i} style={muted}>Row {p.line}: {p.message}{p.raw ? ` ("${p.raw}")` : ''}</li>)}</ul>
            </details>
          ) : null}
          <a href="/today" style={button}>Go to Today</a>
        </section>
      ) : (
        <form action={action} style={card}>
          {state.step === 'ask_day_first' ? (
            <>
              <input type="hidden" name="fileText" value={state.fileText} />
              <p style={{ margin: 0, fontSize: 17 }}>Some dates could be read two ways. In your file, is <strong>03/04/2021</strong>…</p>
              <div style={{ display: 'flex', gap: 10 }}>
                <button name="dayFirst" value="yes" style={choice}>3 April 2021</button>
                <button name="dayFirst" value="no" style={choice}>March 4, 2021</button>
              </div>
            </>
          ) : (
            <>
              <p style={muted}>A CSV from your CRM or a spreadsheet. We read names, emails, phones, addresses and closing dates.</p>
              <input type="file" name="file" accept=".csv,text/csv" required />
              {state.step === 'error' ? <p role="alert" style={{ margin: 0, color: '#a3122e' }}>{state.message}</p> : null}
              <button disabled={pending} style={button}>{pending ? 'Reading…' : 'Import'}</button>
            </>
          )}
        </form>
      )}
    </main>
  );
}

const card = { background: '#fff', borderRadius: 24, padding: 24, display: 'grid', gap: 14, boxShadow: '0 8px 24px rgba(59,10,87,.06)' } as const;
const muted = { margin: 0, color: '#5c5870', fontSize: 15 } as const;
const button = { minHeight: 52, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' } as const;
const choice = { flex: 1, minHeight: 52, borderRadius: 14, border: '1.5px solid #e6e1f0', background: '#fff', font: '500 15px Poppins, sans-serif', cursor: 'pointer' } as const;

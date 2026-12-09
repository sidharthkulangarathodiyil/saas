'use client';
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en"><body style={{ fontFamily: 'system-ui, sans-serif', display: 'grid', placeItems: 'center', minHeight: '100vh', margin: 0 }}>
      <div style={{ textAlign: 'center' }}>
        <h1>Something went wrong</h1>
        <button onClick={reset} style={{ padding: '10px 20px', borderRadius: 999, border: 0, background: '#111', color: '#fff' }}>Try again</button>
      </div>
    </body></html>
  );
}

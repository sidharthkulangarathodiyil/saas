'use client';
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-center">
      <div className="max-w-sm space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-muted-foreground">It's been logged and we'll look at it. Try again in a moment.</p>
        {error.digest && <p className="text-xs text-muted-foreground">Reference: {error.digest}</p>}
        <button onClick={reset} className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground">Try again</button>
      </div>
    </main>
  );
}

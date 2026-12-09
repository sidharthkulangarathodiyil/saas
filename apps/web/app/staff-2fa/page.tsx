export default function TwoFactorRequired() {
  return (
    <main className="mx-auto grid max-w-md gap-3 px-6 py-20 text-center">
      <h1 className="text-2xl font-semibold">Turn on 2-step verification</h1>
      <p className="text-muted-foreground">The staff panel can see every account, so it needs a second sign-in step. Turn it on in Me → Security, then come back.</p>
      <a href="/me" className="font-medium text-violet">Go to Me</a>
    </main>
  );
}

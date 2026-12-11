import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';

export function Shell({ title, sub, actions, children }: { title: string; sub?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="kl-rise mx-auto grid max-w-6xl gap-6 px-4 py-6 md:px-6 md:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{sub ? <p className="mt-1 text-sm text-muted-foreground">{sub}</p> : null}</div>{actions}
      </header>{children}
    </main>
  );
}

export function Stat({ label, value, note, tone }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: 'danger' | 'warning' | 'success' }) {
  return (
    <Card className="grid gap-1 p-5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={cn('text-2xl font-semibold tracking-tight', tone === 'danger' && 'text-destructive', tone === 'warning' && 'text-warning', tone === 'success' && 'text-success')}>{value}</span>
      {note ? <span className="text-[13px] text-muted-foreground">{note}</span> : null}
    </Card>
  );
}

export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <Card className="overflow-x-auto p-2">
      <table className="w-full border-collapse text-[15px]">
        <thead><tr>{head.map((h) => <th key={h} className="border-b border-border px-3 py-3 text-left text-[13px] font-medium text-muted-foreground">{h}</th>)}</tr></thead>
        <tbody className="[&_td]:border-b [&_td]:border-border [&_td]:px-3 [&_td]:py-3 [&_tr:last-child_td]:border-0">{children}</tbody>
      </table>
    </Card>
  );
}

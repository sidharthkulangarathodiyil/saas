/** Birthdays and home anniversaries in the next 30 days, soonest first: a reason to reach out that isn't a sales pitch. */
import { Cake, CalendarHeart } from 'lucide-react';

export interface UpcomingDate { contactId: string; name: string; kind: 'birthday' | 'anniversary'; on: string; days: number; years: number }

export function UpcomingDates({ items }: { items: UpcomingDate[] }) {
  return (
    <div className="grid content-start gap-2 rounded-xl bg-card p-4 shadow-card">
      <h2 className="px-1 font-semibold">Coming up</h2>
      {items.length === 0 ? <p className="px-1 py-2 text-[15px] text-muted-foreground">No birthdays or home anniversaries in the next 30 days. Add birthdays on a person&apos;s page.</p> : (
        <ul className="grid gap-1">
          {items.map((d) => {
            const Icon = d.kind === 'birthday' ? Cake : CalendarHeart;
            return (
              <li key={d.contactId + d.kind}>
                <a href={`/contacts/${d.contactId}`} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-full ${d.days <= 3 ? 'bg-brand text-white' : 'bg-secondary text-violet'}`}><Icon className="size-4" /></span>
                  <span className="min-w-0 flex-1 text-[15px]"><b className="font-semibold">{d.name}</b>
                    <span className="block text-[13px] text-muted-foreground">{d.kind === 'birthday' ? 'Birthday' : `${d.years}-year home anniversary`} · {new Date(d.on + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</span></span>
                  <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[12px] font-medium">{d.days === 0 ? 'Today' : d.days === 1 ? 'Tomorrow' : `${d.days} d`}</span>
                </a>
              </li>);
          })}
        </ul>)}
    </div>
  );
}

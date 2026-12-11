'use client';
/**
 * Live client activity. LiveToasts (in the app frame) pops a toast on any screen when a client opens their report,
 * visits their page or replies. ActivityFeed (on Today) shows the stream with new items sliding in.
 * Polls /api/activity every 10s while the tab is visible; no websockets needed on a single VPS.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { Eye, MousePointerClick, MessageCircle, UserPlus, MailOpen, Radio } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface Activity { id: string; contactId: string; name: string; type: string; text: string; page: string | null; at: string }
const ICON: Record<string, typeof Eye> = { email_open: MailOpen, email_click: MousePointerClick, portal_view: Eye, portal_signup: UserPlus, reply: MessageCircle };
const ago = (iso: string) => { const s = (Date.now() - Date.parse(iso)) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };

function usePoll(onNew: (items: Activity[], initial: boolean) => void) {
  const since = useRef<string | null>(null);
  const cb = useRef(onNew);
  cb.current = onNew; // latest handler, without restarting the poll
  useEffect(() => {
    let stop = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === 'visible') {
        try {
          const r = await fetch(`/api/activity${since.current ? `?since=${encodeURIComponent(since.current)}` : ''}`, { cache: 'no-store' });
          if (r.ok) { const j = (await r.json()) as { now: string; items: Activity[] }; const first = since.current === null; since.current = j.now; if (j.items.length || first) cb.current(j.items, first); }
        } catch { /* offline: try again next tick */ }
      }
      if (!stop) timer = setTimeout(tick, 10_000);
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, []);
}

export function LiveToasts() {
  usePoll((items, initial) => {
    if (initial) return; // only new activity after the page opened
    for (const it of items.slice(0, 3).reverse()) {
      const Icon = ICON[it.type] ?? Eye;
      toast.custom(() => (
        <a href={`/contacts/${it.contactId}`} className="flex w-[340px] items-center gap-3 rounded-xl bg-card p-3.5 shadow-lift ring-1 ring-border">
          <span className="relative grid size-10 place-items-center rounded-full bg-brand text-white"><Icon className="size-[18px]" /><span className="absolute inset-0 animate-ping rounded-full bg-primary/30" /></span>
          <span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{it.name}</span><span className="block truncate text-[13px] text-muted-foreground">{it.text}</span></span>
        </a>), { duration: 6000 });
    }
  });
  return null;
}

export function ActivityFeed() {
  const reduce = useReducedMotion();
  const [items, setItems] = useState<Activity[] | null>(null);
  const [, force] = useState(0);
  usePoll((fresh, initial) => setItems((cur) => initial ? fresh : [...fresh, ...(cur ?? [])].slice(0, 12)));
  useEffect(() => { const t = setInterval(() => force((n) => n + 1), 30_000); return () => clearInterval(t); }, []);
  return (
    <div className="grid content-start gap-2 rounded-xl bg-card p-4 ring-1 ring-inset ring-border/60">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-semibold">Live client activity</h2>
        <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><span className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-emerald-400" /><span className="relative size-2 rounded-full bg-emerald-500" /></span>Live</span>
      </div>
      {items === null ? <div className="grid gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />)}</div>
        : items.length === 0 ? <p className="flex items-center gap-2 px-1 py-3 text-[15px] text-muted-foreground"><Radio className="size-4" />When clients open their report or visit their page, it shows here instantly.</p>
        : (
          <ul className="grid gap-1">
            <AnimatePresence initial={false}>
              {items.map((it) => { const Icon = ICON[it.type] ?? Eye; return (
                <motion.li key={it.id} layout initial={reduce ? false : { opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
                  <a href={`/contacts/${it.contactId}`} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', it.type === 'reply' ? 'bg-brand text-white' : 'bg-secondary text-violet')}><Icon className="size-4" /></span>
                    <span className="min-w-0 flex-1 text-[15px]"><b className="font-semibold">{it.name}</b> <span className="text-muted-foreground">{it.text}</span></span>
                    <span className="shrink-0 text-[12px] text-muted-foreground">{ago(it.at)}</span>
                  </a>
                </motion.li>); })}
            </AnimatePresence>
          </ul>)}
    </div>
  );
}

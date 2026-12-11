'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { Eye, MousePointerClick, MessageCircle, UserPlus, MailOpen, Radio } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Activity, ActivityPage } from '@/lib/activity-page';

const ICON: Record<string, typeof Eye> = { email_open: MailOpen, email_click: MousePointerClick, portal_view: Eye, portal_signup: UserPlus, reply: MessageCircle };
const ago = (iso: string) => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`; };
const POLL_MS = 10_000;
const BATCH_LIMIT = 4;
const FEED_LIMIT = 12;

type Status = 'loading' | 'live' | 'reconnecting' | 'unavailable';
interface Snapshot { items: Activity[]; status: Status }
const EMPTY: Snapshot = { items: [], status: 'loading' };
const ActivityContext = createContext<Snapshot>(EMPTY);

function showActivityToast(it: Activity, config: { id: string; onDismiss: () => void; onAutoClose: () => void }) {
  const Icon = ICON[it.type] ?? Eye;
  toast.custom(() => (
    <Link href={`/contacts/${it.contactId}`} className="flex w-[min(340px,calc(100vw-2rem))] items-center gap-3 rounded-xl bg-card p-3.5 shadow-lift ring-1 ring-border">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white"><Icon className="size-[18px]" aria-hidden /></span>
      <span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{it.name}</span><span className="block text-[13px] text-muted-foreground">{it.text}</span></span>
    </Link>), { duration: 6000, ...config });
}

function mergeActivity(prev: Activity[], next: Activity[]) {
  return [...new Map([...prev, ...next].map((it) => [it.id, it])).values()]
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)).slice(0, FEED_LIMIT);
}

/** One workspace-scoped request loop, shared by the panel and shell toasts. */
export function ActivityProvider({ scope, children }: { scope: string | null; children: ReactNode }) {
  const [view, setView] = useState<Snapshot>(EMPTY);
  useEffect(() => {
    if (!scope) { setView({ items: [], status: 'unavailable' }); return; }
    let cursor: string | null = null;
    let running = false, stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let items: Activity[] = [];
    const visibleToasts = new Set<string>();
    let inFlight: AbortController | undefined;

    const dismissActivityToasts = () => {
      for (const id of visibleToasts) toast.dismiss(id);
      visibleToasts.clear();
    };

    const tick = async () => {
      if (stopped || running || document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      running = true;
      let catchUp = false;
      let notices: Activity[] = [];
      try {
        for (let i = 0; i < BATCH_LIMIT && document.visibilityState === 'visible'; i++) {
          const request = inFlight = new AbortController();
          const timeout = setTimeout(() => request.abort(), 8000);
          let r: Response;
          try {
            r = await fetch(`/api/activity?scope=${scope}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { cache: 'no-store', signal: request.signal });
          } finally {
            clearTimeout(timeout);
          }
          if (stopped) return;
          if (r.status === 401 || r.status === 403) {
            cursor = null;
            items = [];
            notices = [];
            catchUp = false;
            dismissActivityToasts();
            setView({ items, status: 'unavailable' });
            return;
          }
          if (!r.ok) throw new Error('Could not load activity');
          const page = (await r.json()) as ActivityPage;
          if (stopped) return;
          // A permission/workspace change can reset the cursor. Never mix results from two scopes.
          if (page.reset) {
            items = [];
            notices = [];
            dismissActivityToasts();
          } else {
            notices = [...notices, ...page.items].slice(-3);
          }
          items = mergeActivity(items, page.items);
          cursor = page.cursor;
          catchUp = page.hasMore;
          setView({ items, status: 'live' });
          if (!catchUp) break;
        }
      } catch {
        if (!stopped) setView({ items, status: 'reconnecting' });
        catchUp = false;
      } finally {
        running = false;
        inFlight = undefined;
        if (!stopped && document.visibilityState === 'visible') {
          for (const it of notices) {
            const id = `activity:${scope}:${it.id}`;
            visibleToasts.add(id);
            const forget = () => { visibleToasts.delete(id); };
            showActivityToast(it, { id, onAutoClose: forget, onDismiss: forget });
          }
          timer = setTimeout(tick, catchUp ? 250 : POLL_MS);
        }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void tick();
      else clearTimeout(timer);
    };
    document.addEventListener('visibilitychange', onVisibility);
    void tick();
    return () => {
      stopped = true;
      inFlight?.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      dismissActivityToasts();
    };
  }, [scope]);
  return <ActivityContext.Provider value={view}>{children}</ActivityContext.Provider>;
}

export function ActivityFeed() {
  const reduce = useReducedMotion();
  const { items, status } = useContext(ActivityContext);
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force((n) => n + 1), 30_000); return () => clearInterval(t); }, []);
  const statusLabel = status === 'loading' ? 'Connecting' : status === 'live' ? 'Live' : status === 'reconnecting' ? 'Reconnecting' : 'Unavailable';
  return (
    <div className="grid content-start gap-2 rounded-xl bg-card p-4 ring-1 ring-inset ring-border/60">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-semibold">Live client activity</h2>
        <span role="status" className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <span aria-hidden className={cn('size-2 rounded-full', status === 'live' ? 'bg-emerald-500' : 'bg-muted-foreground/50')} />{statusLabel}
        </span>
      </div>
      {status === 'loading' ? <div className="grid gap-2" aria-hidden>{[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-lg bg-muted motion-safe:animate-pulse" />)}</div>
        : items.length === 0 ? <p className="flex items-center gap-2 px-1 py-3 text-[15px] text-muted-foreground"><Radio className="size-4 shrink-0" aria-hidden />
          {status === 'live' ? 'Recent portal visits, email activity and replies will show up here.' : status === 'unavailable' ? 'Activity isn’t available in this session.' : 'Couldn’t refresh activity. Retrying…'}</p>
        : (
          <ul className="grid gap-1">
            <AnimatePresence initial={false}>
              {items.map((it) => { const Icon = ICON[it.type] ?? Eye; return (
                <motion.li key={it.id} layout={!reduce} initial={reduce ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 34 }}>
                  <Link href={`/contacts/${it.contactId}`} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', it.type === 'reply' ? 'bg-brand text-white' : 'bg-secondary text-violet')}><Icon className="size-4" aria-hidden /></span>
                    <span className="min-w-0 flex-1 text-[15px]"><b className="font-semibold">{it.name}</b> <span className="text-muted-foreground">{it.text}</span></span>
                    <time dateTime={it.at} className="shrink-0 text-[12px] text-muted-foreground">{ago(it.at)}</time>
                  </Link>
                </motion.li>); })}
            </AnimatePresence>
          </ul>)}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { makeSample } from './data/sample.js';
import { buildViews, lists as buildLists, type LoggedConsent } from './model.js';
import { Alerts, Consent, Opportunities, Renewals, Today, type Outcome } from './components/screens.js';
import { Drawer } from './components/drawer.js';

const ROUTES = ['today', 'opportunities', 'renewals', 'consent', 'alerts'] as const;
type Route = (typeof ROUTES)[number];
const LABEL: Record<Route, string> = { today: 'Today', opportunities: 'Opportunities', renewals: 'Renewals', consent: 'Consent', alerts: 'Alerts' };
const AGENT = 'Jordan';

const pad = (n: number) => String(n).padStart(2, '0');
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const readRoute = (): Route => { const h = location.hash.slice(1); return (ROUTES as readonly string[]).includes(h) ? (h as Route) : 'today'; };

function load<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function save(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } }

function App() {
  const asOf = useMemo(localToday, []);
  const sample = useMemo(() => makeSample(asOf), [asOf]);
  const [route, setRoute] = useState<Route>(readRoute());
  const [logged, setLogged] = useState<LoggedConsent[]>(() => load('kl.logged', []));
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>(() => load(`kl.out.${asOf}`, {}));
  const [queued, setQueued] = useState<string[]>(() => load('kl.queued', []));
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { const f = () => setRoute(readRoute()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  useEffect(() => save('kl.logged', logged), [logged]);
  useEffect(() => save(`kl.out.${asOf}`, outcomes), [outcomes]);
  useEffect(() => save('kl.queued', queued), [queued]);
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  const views = useMemo(() => buildViews(sample.contacts, sample.sales, asOf, logged), [sample, logged]);
  const lists = useMemo(() => buildLists(views), [views]);
  const counts: Record<Route, number | null> = {
    today: null, opportunities: null,
    renewals: views.filter((v) => v.renewal.monthsUntil != null && v.renewal.monthsUntil <= 12).length,
    consent: views.filter((v) => v.outreach.needsConsentRecovery).length,
    alerts: views.filter((v) => v.c.listingEvent || v.c.possiblyMoved || v.c.cmaRequested).length,
  };

  const logConsent = (id: string) => setLogged((l) => [...l, { contactId: id, channel: 'all', date: asOf, how: 'Verbal, recorded by agent' }]);
  const current = open ? views.find((v) => v.c.id === open) : null;

  return <div className="app">
    <nav className="side">
      <div className="brand">Keyline</div>
      <div className="navs">{ROUTES.map((r) => <a key={r} href={`#${r}`} className={r === route ? 'on' : ''}>{LABEL[r]}{counts[r] ? <b>{counts[r]}</b> : null}</a>)}</div>
      <div className="agent"><span>{AGENT} Lee</span><small>Sample brokerage</small></div>
    </nav>
    <main className="main">
      <p className="sample">Sample data: 160 made-up past clients, made-up sold comparables and illustrative rates.</p>
      {route === 'today' && <Today views={views} outcomes={outcomes} agent={AGENT} onOpen={setOpen}
        onOutcome={(id, o) => setOutcomes((x) => ({ ...x, [id]: o }))} onUndo={(id) => setOutcomes((x) => { const y = { ...x }; delete y[id]; return y; })} />}
      {route === 'opportunities' && <Opportunities views={views} lists={lists} onOpen={setOpen} />}
      {route === 'renewals' && <Renewals views={views} onOpen={setOpen} />}
      {route === 'consent' && <Consent views={views} asOf={asOf} queued={queued} onLog={logConsent} onQueue={(id) => setQueued((q) => [...q, id])} onOpen={setOpen} />}
      {route === 'alerts' && <Alerts views={views} onOpen={setOpen} />}
      <button className="link reset" onClick={() => { setLogged([]); setOutcomes({}); setQueued([]); }}>Reset sample actions</button>
    </main>
    {current ? <Drawer v={current} agent={AGENT} onClose={() => setOpen(null)} onLog={logConsent} /> : null}
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);

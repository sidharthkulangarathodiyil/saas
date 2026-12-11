'use client';

import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Search } from 'lucide-react';
import styles from './report-workspace.module.css';

export type SentReport = { id: string; contactId: string; name: string; sentOn: string; opened: boolean };
const dates = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function ReportHistory({ reports, sample, selectedDay, firstDay, onSelectDay }: { reports: SentReport[]; sample: boolean; selectedDay: string; firstDay: string; onSelectDay: (day: string) => void }) {
  const reduce = useReducedMotion();
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState(false);
  const [visibleCount, setVisibleCount] = useState(6);
  const windowReports = reports.filter(row => row.sentOn >= firstDay);
  const dateOptions = [...new Set([...windowReports.map(row => row.sentOn), ...(selectedDay ? [selectedDay] : [])])].sort().reverse();
  const matching = windowReports.filter(row => (!selectedDay || row.sentOn === selectedDay) && (!opened || row.opened) && row.name.toLocaleLowerCase('en-CA').includes(query.trim().toLocaleLowerCase('en-CA')));
  const displayed = matching.slice(0, visibleCount);
  return <section aria-labelledby="reports-heading" className={styles.history}>
    <div className={styles.sectionHeading}><div><h2 id="reports-heading">Report history</h2></div>
      <label className={styles.reportSearch}><Search size={15} aria-hidden="true"/><input aria-label="Filter sent reports by client" placeholder="Find a client" value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(6); }}/></label>
    </div>
    <div className={styles.filters} aria-label="Filter report history">
      <button type="button" aria-pressed={!opened} onClick={() => { setOpened(false); setVisibleCount(6); }}>All reports</button>
      <button type="button" aria-pressed={opened} onClick={() => { setOpened(true); setVisibleCount(6); }}>Opened</button>
      <label className={styles.dateFilter}><span className="sr-only">Filter reports by date</span><select aria-label="Filter reports by date" value={selectedDay} onChange={event => { onSelectDay(event.target.value); setVisibleCount(6); }}>
        <option value="">All dates</option>{dateOptions.map(day => <option key={day} value={day}>{dates.format(new Date(day+'T12:00:00Z'))}</option>)}
      </select></label>
    </div>
    <div className={styles.tableScroll}>
      <table><thead><tr><th scope="col">Homeowner</th><th scope="col">Sent on</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Open client</span></th></tr></thead>
        <tbody><AnimatePresence initial={false}>{displayed.map(row => <motion.tr key={row.id} layout={reduce ? false : "position"} initial={reduce ? false : {opacity:0,y:3}} animate={{opacity:1,y:0}} exit={reduce ? undefined : {opacity:0}} transition={{duration:reduce ? 0 : .16}}><th scope="row">{row.name}</th><td><time dateTime={row.sentOn}>{dates.format(new Date(row.sentOn + 'T12:00:00Z'))}</time></td>
          <td><span className={`${styles.status} ${row.opened ? styles.statusOpened : ''}`}>{row.opened ? 'Opened' : 'Sent'}</span></td>
          <td>{!sample && <a aria-label={`Open ${row.name}'s contact`} href={`/contacts/${encodeURIComponent(row.contactId)}`}><ArrowUpRight size={15} aria-hidden="true"/></a>}</td>
        </motion.tr>)}</AnimatePresence></tbody>
      </table>
      <p role="status" className="sr-only">{matching.length} matching reports. This view shows the latest 20 per day.</p>
      {!displayed.length && <p className={styles.empty} role="status">{reports.length ? 'No reports match this filter.' : 'No home reports have been sent in this period.'}</p>}
    </div>
    {matching.length > visibleCount && <button className={styles.more} onClick={() => setVisibleCount(value => value + 12)} type="button">Show {Math.min(12, matching.length - visibleCount)} more</button>}
  </section>;
}

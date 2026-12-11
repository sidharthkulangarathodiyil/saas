'use client';

import { useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import styles from './report-workspace.module.css';

export type SentReport = { id: string; contactId: string; name: string; sentOn: string; opened: boolean };
const dates = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function ReportHistory({ reports, sample }: { reports: SentReport[]; sample: boolean }) {
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const matching = reports.filter(row => (!opened || row.opened) && row.name.toLocaleLowerCase('en-CA').includes(query.trim().toLocaleLowerCase('en-CA')));
  const displayed = expanded ? matching : matching.slice(0, 6);
  return <section aria-labelledby="reports-heading" className={styles.history}>
    <div className={styles.sectionHeading}><div><h2 id="reports-heading">Report history</h2><p>Latest home reports sent in the last 30 days.</p></div>
      <label className={styles.reportSearch}><Search size={15} aria-hidden="true"/><input aria-label="Filter sent reports by client" placeholder="Find a client" value={query} onChange={event => { setQuery(event.target.value); setExpanded(false); }}/></label>
    </div>
    <div className={styles.filters} aria-label="Filter report history">
      <button type="button" aria-pressed={!opened} onClick={() => { setOpened(false); setExpanded(false); }}>All reports</button>
      <button type="button" aria-pressed={opened} onClick={() => { setOpened(true); setExpanded(false); }}>Opened</button>
    </div>
    <div className={styles.tableScroll}>
      <table><thead><tr><th scope="col">Homeowner</th><th scope="col">Sent on</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Open client</span></th></tr></thead>
        <tbody>{displayed.map(row => <tr key={row.id}><th scope="row">{row.name}</th><td><time dateTime={row.sentOn}>{dates.format(new Date(row.sentOn + 'T12:00:00Z'))}</time></td>
          <td><span className={`${styles.status} ${row.opened ? styles.statusOpened : ''}`}>{row.opened ? 'Opened' : 'Sent'}</span></td>
          <td>{!sample && <a aria-label={`Open ${row.name}'s contact`} href={`/contacts/${encodeURIComponent(row.contactId)}`}><ArrowUpRight size={15} aria-hidden="true"/></a>}</td>
        </tr>)}</tbody>
      </table>
      {!displayed.length && <p className={styles.empty} role="status">{reports.length ? 'No reports match this filter.' : 'No home reports have been sent in the last 30 days.'}</p>}
    </div>
    {matching.length > 6 && <button className={styles.more} onClick={() => setExpanded(value => !value)} type="button">{expanded ? 'Show fewer' : `Show all ${matching.length} matches`}</button>}
  </section>;
}

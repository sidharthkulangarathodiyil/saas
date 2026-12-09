import type { ContactView } from '../model.js';
import { monthLabel } from '../model.js';

export function ChannelBadge({ v }: { v: ContactView }) {
  const o = v.outreach;
  const map: Record<string, [string, string]> = {
    call: ['call', v.call.exemptUntil ? `Call · exempt until ${v.call.exemptUntil}` : 'Call · consent on file'],
    sms: ['msg', 'Text allowed'],
    email: ['msg', 'Email allowed'],
    mail: ['mail', o.callNeedsDnclCheck ? 'Postcard, or call after DNCL check' : 'Postcard only'],
    none: ['none', 'No usable contact'],
  };
  const [cls, label] = map[o.primary]!;
  return <span className={`badge ${cls}`}>{label}</span>;
}

export function ScorePill({ v }: { v: ContactView }) {
  const s = v.score.score ?? 0;
  return <span className={`score${s >= 60 ? ' hot' : ''}`} title="Move-likelihood score (rules v1)">{s}</span>;
}

export function Renewal({ v }: { v: ContactView }) {
  const r = v.renewal;
  if (!r.renewalMonth || r.monthsUntil == null) return <span className="mute">Unknown</span>;
  return <span className="nowrap">{monthLabel(r.renewalMonth, true)} <span className="mute">· {r.monthsUntil} mo{r.confidence === 'low' ? ' · low conf.' : ''}</span></span>;
}

export function Empty({ text }: { text: string }) {
  return <p className="empty">{text}</p>;
}

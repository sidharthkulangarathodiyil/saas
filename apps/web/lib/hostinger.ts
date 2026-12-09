/**
 * Server health from Hostinger's API (optional: set HOSTINGER_API_TOKEN and HOSTINGER_VM_ID).
 * Read-only use: metrics and VM state. Never used to change the server from the app.
 */
import { trackApi } from '@keyline/db';

export interface ServerHealth { state: string; plan: string; cpus: number; memoryMb: number; diskMb: number; latest: Record<string, { value: number; unit: string }> }

type Series = { unit?: string; usage?: Record<string, number> };

export async function serverHealth(): Promise<ServerHealth | null> {
  const token = process.env.HOSTINGER_API_TOKEN, id = process.env.HOSTINGER_VM_ID;
  if (!token || !id) return null;
  const h = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const base = 'https://developers.hostinger.com/api/vps/v1/virtual-machines';
  const to = new Date(), from = new Date(to.getTime() - 3600_000);
  const [vm, metrics] = await Promise.all([
    trackApi('hostinger', 'vm.get', 1, async () => { const r = await fetch(`${base}/${id}`, { headers: h, signal: AbortSignal.timeout(10_000) }); if (!r.ok) throw new Error(`Hostinger HTTP ${r.status}`); return r.json(); }),
    trackApi('hostinger', 'vm.metrics', 1, async () => {
      const u = new URL(`${base}/${id}/metrics`); u.searchParams.set('date_from', from.toISOString()); u.searchParams.set('date_to', to.toISOString());
      const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(10_000) }); if (!r.ok) throw new Error(`Hostinger HTTP ${r.status}`); return r.json();
    }),
  ]) as [{ state: string; plan: string; cpus: number; memory: number; disk: number }, Record<string, Series>];
  const latest: ServerHealth['latest'] = {};
  for (const [k, s] of Object.entries(metrics ?? {})) {
    const pts = Object.entries(s?.usage ?? {}).sort(([a], [b]) => Number(a) - Number(b));
    const last = pts[pts.length - 1];
    if (last) latest[k] = { value: Number(last[1]), unit: s.unit ?? '' };
  }
  return { state: vm.state, plan: vm.plan, cpus: vm.cpus, memoryMb: vm.memory, diskMb: vm.disk, latest };
}

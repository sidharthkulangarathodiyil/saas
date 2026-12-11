'use client';
import { useActionState } from 'react';
import { setHomeReports } from '../../consent/report-actions';
import { Button } from '@/components/ui/button';

export function Activation({ enabled, canEnable }: { enabled: boolean; canEnable: boolean }) {
  const [state, action, pending] = useActionState(setHomeReports, { message: '' });
  if (!enabled && !canEnable) return <p className="text-sm text-muted-foreground">Not ready to enable yet.</p>;
  return <form action={action} className="grid max-w-sm gap-2">
    <input type="hidden" name="intent" value={enabled ? 'pause' : 'enable'}/>
    {enabled ? <Button type="submit" disabled={pending}>{pending?'Pausing…':'Pause delivery'}</Button> :
      <details>
        <summary className="cursor-pointer text-sm font-semibold underline underline-offset-4">Enable automatic delivery</summary>
        <p className="mt-2 text-sm text-muted-foreground">Eligible clients in your workspace, including future eligible clients, can start receiving reports when due.</p>
        <label className="my-3 flex items-start gap-2 text-sm"><input required type="checkbox" name="confirmed" value="yes" className="mt-1"/>I reviewed the report and want to enable automatic delivery.</label>
        <Button type="submit" disabled={pending}>{pending?'Enabling…':'Confirm and enable'}</Button>
      </details>}
    {state.message && <p role="status" className="text-sm">{state.message}</p>}
  </form>;
}

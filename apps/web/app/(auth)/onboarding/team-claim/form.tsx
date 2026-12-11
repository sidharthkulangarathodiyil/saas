'use client';

import { useActionState } from 'react';
import { activateTeam } from './actions';
import { BigButton, ErrorLine, Field } from '../../ui';

export function ActivateTeamForm({ id, handle }: { id: string; handle: string }) {
  const [state, formAction, pending] = useActionState(activateTeam, {});
  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="claim" value={id} />
      <Field name="handle" label="Homeowner web address" defaultValue={handle} required minLength={3} maxLength={30} autoCapitalize="none" autoComplete="off" />
      {state.error ? <ErrorLine>{state.error}</ErrorLine> : null}
      <BigButton disabled={pending}>{pending ? 'Opening…' : 'Open brokerage workspace'}</BigButton>
    </form>
  );
}

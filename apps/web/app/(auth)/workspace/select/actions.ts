'use server';

import { redirect } from 'next/navigation';
import { selectWorkspace, WORKSPACE_SELECTION_PATH } from '@/lib/session';

export async function openWorkspace(form: FormData) {
  const orgId = form.get('workspace');
  if (typeof orgId !== 'string' || !await selectWorkspace(orgId)) {
    redirect(WORKSPACE_SELECTION_PATH + '?unavailable=1');
  }
  redirect('/today');
}

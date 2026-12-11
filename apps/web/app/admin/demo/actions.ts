'use server';
import { revalidatePath } from 'next/cache';
import { audit, requireStaff } from '@/lib/admin';
import { createDemo, removeDemo } from '@/lib/demo';

export type DemoState = { error?: string; done?: 'on' | 'off' };

/** Owner-level staff only: creates or removes a whole sample brokerage. */
export async function setDemo(_prev: DemoState, form: FormData): Promise<DemoState> {
  const s = await requireStaff('owner');
  const on = form.get('on') === 'true';
  try {
    if (on) await createDemo(s.userId); else await removeDemo();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Something went wrong.' };
  }
  await audit(s, on ? 'demo.on' : 'demo.off', null);
  revalidatePath('/admin/demo'); revalidatePath('/admin');
  return { done: on ? 'on' : 'off' };
}

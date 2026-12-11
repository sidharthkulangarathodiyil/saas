import { ArrowLeft, Mail, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { withOrg } from '@keyline/db';
import { requireHomeowner } from '@/lib/homeowner';
import { SavePreference } from './save-preference';

const PAGE = '/home/preferences';
const MOBILE = `coalesce(c.mobile_e164 ~ '^[+][1-9][0-9]{7,14}$', false)`;
const APPROVED_CONTACT = `c.org_id = $1 and c.id = $2 and c.status = 'active' and c.merged_into is null
  and exists (select 1 from homeowner_accounts h where h.org_id = c.org_id and h.contact_id = c.id
    and h.user_id = $3 and h.status = 'approved')`;
type Channel = 'email' | 'sms';

async function save(form: FormData) {
  'use server';
  const h = await requireHomeowner(PAGE);
  const channel = form.get('channel');
  if (channel !== 'email' && channel !== 'sms') redirect(`${PAGE}?state=invalid`);

  // Recheck account ownership, approval, and mobile availability at write time.
  // Preference is deliberately independent of consent or unsubscribe records.
  const result = await withOrg(h.orgId, (tx) => tx.query(
    `update contacts c set home_report_channel = $4
      where ${APPROVED_CONTACT} and ($4 <> 'sms' or ${MOBILE})`,
    [h.orgId, h.contactId, h.userId, channel]));
  if (!result.rowCount) redirect(`${PAGE}?state=unavailable`);
  revalidatePath(PAGE);
  redirect(`${PAGE}?state=saved`);
}

export default async function ReportPreferences({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const h = await requireHomeowner(PAGE);
  const { state } = await searchParams;
  const contact = await withOrg(h.orgId, async (tx) => (await tx.query<{ channel: Channel; has_mobile: boolean }>(
    `select c.home_report_channel as channel, ${MOBILE} as has_mobile from contacts c where ${APPROVED_CONTACT}`,
    [h.orgId, h.contactId, h.userId])).rows[0]);
  if (!contact) redirect('/home');

  const options = [
    { value: 'email', title: 'Email', detail: 'Read the report in your inbox.', icon: Mail, disabled: false },
    { value: 'sms', title: 'Text message', detail: contact.has_mobile ? 'Get a link to sign in and view the report.' : 'Ask your agent to add your mobile number.', icon: MessageSquare, disabled: !contact.has_mobile },
  ] as const;

  return (
    <main className="kl-rise mx-auto max-w-xl px-5 py-10 sm:px-8 sm:py-14">
      <Link href="/home" className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft size={16} aria-hidden="true" /> My home
      </Link>
      <header className="mb-7 mt-4 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Report delivery</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">Choose how you get your home report.</p>
      </header>
      <form action={save} className="space-y-5">
        <fieldset aria-describedby="delivery-permission" className="grid gap-2.5">
          <legend className="sr-only">Delivery method</legend>
          {options.map(({ value, title, detail, icon: Icon, disabled }) => (
            <label key={value} className="flex min-h-[4.25rem] cursor-pointer items-center gap-3.5 rounded-xl border border-border px-4 py-3 transition-colors hover:bg-muted/60 has-checked:border-foreground has-checked:bg-muted/60 has-disabled:cursor-not-allowed has-disabled:hover:bg-transparent">
              <Icon size={19} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{title}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{detail}</span>
              </span>
              <input type="radio" name="channel" value={value} defaultChecked={contact.channel === value && !disabled} disabled={disabled} required className="size-4 shrink-0 accent-foreground" />
            </label>
          ))}
        </fieldset>
        <p id="delivery-permission" className="text-sm leading-relaxed text-muted-foreground">
          Texts require a separate opt-in. This setting won’t subscribe you or switch you to email if a text can’t be sent.
        </p>
        <SavePreference />
        {state === 'saved' && <p role="status" className="text-sm font-medium text-success">Delivery preference saved.</p>}
        {state === 'invalid' && <p role="alert" className="text-sm text-destructive">Choose a delivery method and try again.</p>}
        {state === 'unavailable' && <p role="alert" className="text-sm text-destructive">Couldn’t save this preference. If it still doesn’t work, contact your agent.</p>}
      </form>
    </main>
  );
}

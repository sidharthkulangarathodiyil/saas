import Link from 'next/link';
import { LayoutDashboard, Building2, Rss, Wrench, ScrollText, Users, Bug, PlugZap, FileSignature, FlaskConical, Landmark } from 'lucide-react';
import { Orb } from '@/components/keyline/orb';
import { Badge } from '@/components/ui/badge';
import { requireStaff } from '@/lib/admin';

const NAV = [
  ['/admin', 'Overview', LayoutDashboard], ['/admin/orgs', 'Accounts', Building2], ['/admin/brokerages', 'Brokerages', Landmark], ['/admin/agreements', 'Data agreements', FileSignature], ['/admin/feeds', 'Data feeds', Rss],
  ['/admin/jobs', 'Jobs', Wrench], ['/admin/errors', 'Errors', Bug], ['/admin/apis', 'APIs and server', PlugZap], ['/admin/audit', 'Audit log', ScrollText], ['/admin/staff', 'Staff', Users], ['/admin/demo', 'Demo data', FlaskConical],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r border-border bg-rail px-3 py-5 md:flex">
        <div className="flex items-center gap-2.5 px-2"><Orb size={28} /><span className="text-lg font-semibold">Keyline</span><Badge tone="brand" className="ml-auto">Staff</Badge></div>
        <nav aria-label="Admin" className="grid gap-1">
          {NAV.map(([href, label, Icon]) => (
            <Link key={href} href={href} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground">
              <Icon className="size-4" />{label}</Link>))}
        </nav>
        <div className="mt-auto px-2 text-sm text-muted-foreground">{s.email}<br /><span className="capitalize">{s.role}</span></div>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

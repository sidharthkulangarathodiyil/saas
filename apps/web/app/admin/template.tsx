import { PageTransition } from '@/components/keyline/page-transition';

/** Re-mounts on every navigation inside this group, so each page enters with the same motion. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}

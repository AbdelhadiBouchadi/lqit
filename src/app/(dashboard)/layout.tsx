import type { ReactNode } from 'react';

import DashboardShell from '@/modules/dashboard/ui/dashboard-shell';

interface Props {
  children: ReactNode;
  breadcrumb: ReactNode;
}

/**
 * Thin: renders the dashboard slice's shell. Never redirects: each page checks its own session (docs/02-auth.md §3).
 * The layout reads the session only to decide the shell's protected prefetches, and there are none yet: 03 adds
 * `getSession()` here with the `dashboard.getSummary` prefetch (docs/03-trpc.md §6.2). The account row reads the
 * session on the client (SessionNavUser).
 */
const DashboardLayout = ({ children, breadcrumb }: Props) => (
  <DashboardShell breadcrumb={breadcrumb}>{children}</DashboardShell>
);

export default DashboardLayout;

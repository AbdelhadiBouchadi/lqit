import type { ReactNode } from 'react';

import DashboardShell from '@/modules/dashboard/ui/dashboard-shell';

interface Props {
  children: ReactNode;
  breadcrumb: ReactNode;
}

/**
 * Thin: renders the dashboard slice's shell. No auth yet (02-auth adds the session read and, from 03, the
 * `dashboard.getSummary` prefetch the shell shows: docs/03-trpc.md §6.2).
 */
const DashboardLayout = ({ children, breadcrumb }: Props) => (
  <DashboardShell breadcrumb={breadcrumb}>{children}</DashboardShell>
);

export default DashboardLayout;

import type { ReactNode } from 'react';

import DashboardShell from '@/modules/dashboard/ui/dashboard-shell';

interface Props {
  children: ReactNode;
  breadcrumb: ReactNode;
}

/** Never redirects: each page checks its own session, and the account row reads it on the client (SessionNavUser). */
const DashboardLayout = ({ children, breadcrumb }: Props) => (
  <DashboardShell breadcrumb={breadcrumb}>{children}</DashboardShell>
);

export default DashboardLayout;

import { useMemo } from 'react';
import {
  LayoutDashboard,
  Target,
  UserCheck,
  CalendarClock,
  CheckSquare,
  Activity,
  TrendingUp,
  UserCircle
} from 'lucide-react';
import RoleShellLayout from './RoleShellLayout';

const SalesLayout = () => {
  const navGroups = useMemo(
    () => [
      {
        title: '',
        items: [{ label: 'Dashboard', to: '/sales/dashboard', icon: LayoutDashboard }]
      },
      {
        title: 'My Workspace',
        items: [
          { label: 'My Leads', to: '/sales/leads', icon: Target },
          { label: 'My Customers', to: '/sales/customers', icon: UserCheck },
          { label: 'My Follow-ups', to: '/sales/followups', icon: CalendarClock },
          { label: 'My Tasks', to: '/sales/tasks', icon: CheckSquare },
          { label: 'My Activities', to: '/sales/activities', icon: Activity },
          { label: 'My Performance', to: '/sales/performance', icon: TrendingUp }
        ]
      },
      {
        title: 'Account',
        items: [{ label: 'My Profile', to: '/sales/profile', icon: UserCircle }]
      }
    ],
    []
  );

  const getHeaderMeta = (loc) => {
    const path = loc.pathname;
    if (path === '/sales/profile') return { title: 'My Profile', crumbs: ['Sales', 'My Profile'] };
    if (path === '/sales/performance') return { title: 'My Performance', crumbs: ['Sales', 'My Performance'] };
    if (path.startsWith('/sales/leads/')) return { title: 'Lead Details', crumbs: ['Sales', 'My Leads', 'Details'] };
    if (path.startsWith('/sales/leads')) return { title: 'My Leads', crumbs: ['Sales', 'My Leads'] };
    if (path.startsWith('/sales/customers/')) return { title: 'Customer Details', crumbs: ['Sales', 'My Customers', 'Details'] };
    if (path.startsWith('/sales/customers')) return { title: 'My Customers', crumbs: ['Sales', 'My Customers'] };
    if (path.startsWith('/sales/followups/')) return { title: 'Follow-up Details', crumbs: ['Sales', 'My Follow-ups', 'Details'] };
    if (path.startsWith('/sales/followups')) return { title: 'My Follow-ups', crumbs: ['Sales', 'My Follow-ups'] };
    if (path.startsWith('/sales/tasks/')) return { title: 'Task Details', crumbs: ['Sales', 'My Tasks', 'Details'] };
    if (path.startsWith('/sales/tasks')) return { title: 'My Tasks', crumbs: ['Sales', 'My Tasks'] };
    if (path.startsWith('/sales/activities/')) return { title: 'Activity Details', crumbs: ['Sales', 'My Activities', 'Details'] };
    if (path.startsWith('/sales/activities')) return { title: 'My Activities', crumbs: ['Sales', 'My Activities'] };
    return { title: 'Sales Dashboard', crumbs: ['Sales', 'Dashboard'] };
  };

  return (
    <RoleShellLayout
      workspaceLabel="Sales Portal"
      navGroups={navGroups}
      profilePath="/sales/profile"
      getHeaderMeta={getHeaderMeta}
    />
  );
};

export default SalesLayout;

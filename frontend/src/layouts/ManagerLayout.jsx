import { useMemo } from 'react';
import {
  LayoutDashboard,
  Target,
  UserPlus,
  UserCheck,
  CalendarClock,
  CheckSquare,
  Users,
  BarChart3,
  Activity,
  UserCircle
} from 'lucide-react';
import RoleShellLayout from './RoleShellLayout';

const ManagerLayout = () => {
  const navGroups = useMemo(
    () => [
      {
        title: '',
        items: [{ label: 'Dashboard', to: '/manager/dashboard', icon: LayoutDashboard }]
      },
      {
        title: 'Team Workspace',
        items: [
          { label: 'Team Leads', to: '/manager/leads', icon: Target },
          { label: 'Assign Leads', to: '/manager/assign-leads', icon: UserPlus },
          { label: 'Team Customers', to: '/manager/customers', icon: UserCheck },
          { label: 'Follow-ups', to: '/manager/followups', icon: CalendarClock },
          { label: 'Assign Tasks', to: '/manager/tasks', icon: CheckSquare },
          { label: 'Sales Team', to: '/manager/team', icon: Users }
        ]
      },
      {
        title: 'Insights',
        items: [
          { label: 'Reports', to: '/manager/reports', icon: BarChart3 },
          { label: 'Activities', to: '/manager/activities', icon: Activity }
        ]
      },
      {
        title: 'Account',
        items: [{ label: 'My Profile', to: '/manager/profile', icon: UserCircle }]
      }
    ],
    []
  );

  const getHeaderMeta = (loc) => {
    const path = loc.pathname;
    if (path === '/manager/profile') return { title: 'My Profile', crumbs: ['Manager', 'My Profile'] };
    if (path === '/manager/assign-leads') return { title: 'Assign Leads', crumbs: ['Manager', 'Assign Leads'] };
    if (path.startsWith('/manager/team/')) return { title: 'Team Member Profile', crumbs: ['Manager', 'Sales Team', 'Profile'] };
    if (path === '/manager/team') return { title: 'Sales Team', crumbs: ['Manager', 'Sales Team'] };
    if (path.startsWith('/manager/leads/')) return { title: 'Lead Details', crumbs: ['Manager', 'Team Leads', 'Details'] };
    if (path.startsWith('/manager/leads')) return { title: 'Team Leads', crumbs: ['Manager', 'Team Leads'] };
    if (path.startsWith('/manager/customers/')) return { title: 'Customer Details', crumbs: ['Manager', 'Team Customers', 'Details'] };
    if (path.startsWith('/manager/customers')) return { title: 'Team Customers', crumbs: ['Manager', 'Team Customers'] };
    if (path.startsWith('/manager/followups/')) return { title: 'Follow-up Details', crumbs: ['Manager', 'Follow-ups', 'Details'] };
    if (path.startsWith('/manager/followups')) return { title: 'Team Follow-ups', crumbs: ['Manager', 'Follow-ups'] };
    if (path.startsWith('/manager/tasks/')) return { title: 'Task Details', crumbs: ['Manager', 'Tasks', 'Details'] };
    if (path.startsWith('/manager/tasks')) return { title: 'Assign Tasks', crumbs: ['Manager', 'Tasks'] };
    if (path.startsWith('/manager/activities/')) return { title: 'Activity Details', crumbs: ['Manager', 'Activities', 'Details'] };
    if (path.startsWith('/manager/activities')) return { title: 'Team Activities', crumbs: ['Manager', 'Activities'] };
    if (path.startsWith('/manager/reports')) return { title: 'Team Reports', crumbs: ['Manager', 'Reports'] };
    return { title: 'Manager Dashboard', crumbs: ['Manager', 'Dashboard'] };
  };

  return (
    <RoleShellLayout
      workspaceLabel="Manager Portal"
      navGroups={navGroups}
      profilePath="/manager/profile"
      getHeaderMeta={getHeaderMeta}
    />
  );
};

export default ManagerLayout;

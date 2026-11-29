import { useMemo } from 'react';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  UserCog,
  Briefcase,
  Target,
  UserCheck,
  CalendarClock,
  CheckSquare,
  Activity,
  BarChart3,
  UserCircle,
  Mail,
  Send,
  CalendarClock as ScheduleIcon,
  History,
  Settings
} from 'lucide-react';
import RoleShellLayout from './RoleShellLayout';

const AdminLayout = () => {
  const navGroups = useMemo(
    () => [
      {
        title: '',
        items: [{ label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard }]
      },
      {
        title: 'Administration',
        items: [
          {
            key: 'userManagement',
            label: 'User Management',
            icon: Users,
            children: [
              {
                label: 'All Users',
                to: '/admin/users',
                icon: Users,
                isActive: (loc) =>
                  loc.pathname === '/admin/users' && !new URLSearchParams(loc.search).get('role')
              },
              {
                label: 'Managers',
                to: '/admin/users?role=manager',
                icon: UserCog,
                isActive: (loc) =>
                  loc.pathname === '/admin/users' &&
                  new URLSearchParams(loc.search).get('role') === 'manager'
              },
              {
                label: 'Sales Executives',
                to: '/admin/users?role=sales_executive',
                icon: Briefcase,
                isActive: (loc) =>
                  loc.pathname === '/admin/users' &&
                  new URLSearchParams(loc.search).get('role') === 'sales_executive'
              },
              {
                label: 'Create User',
                to: '/admin/users/create',
                icon: UserPlus,
                isActive: (loc) => loc.pathname === '/admin/users/create'
              }
            ]
          }
        ]
      },
      {
        title: 'Organization CRM',
        items: [
          { label: 'All Leads', to: '/admin/leads', icon: Target },
          { label: 'All Customers', to: '/admin/customers', icon: UserCheck },
          { label: 'All Follow-ups', to: '/admin/followups', icon: CalendarClock },
          { label: 'All Tasks', to: '/admin/tasks', icon: CheckSquare },
          { label: 'Activities', to: '/admin/activities', icon: Activity },
          { label: 'Reports', to: '/admin/reports', icon: BarChart3 }
        ]
      },
      {
        title: 'Communication',
        items: [
          {
            key: 'emailReports',
            label: 'Email & Reports',
            icon: Mail,
            children: [
              {
                label: 'Send Reports',
                to: '/admin/email-reports/send',
                icon: Send,
                isActive: (loc) => loc.pathname === '/admin/email-reports/send'
              },
              {
                label: 'Scheduled Reports',
                to: '/admin/email-reports/schedules',
                icon: ScheduleIcon,
                isActive: (loc) => loc.pathname === '/admin/email-reports/schedules'
              },
              {
                label: 'Email History',
                to: '/admin/email-reports/history',
                icon: History,
                isActive: (loc) => loc.pathname === '/admin/email-reports/history'
              },
              {
                label: 'Email Settings',
                to: '/admin/email-reports/settings',
                icon: Settings,
                isActive: (loc) => loc.pathname === '/admin/email-reports/settings'
              }
            ]
          }
        ]
      },
      {
        title: 'Account',
        items: [{ label: 'My Profile', to: '/admin/profile', icon: UserCircle }]
      }
    ],
    []
  );

  const getHeaderMeta = (loc) => {
    const path = loc.pathname;
    const roleQuery = new URLSearchParams(loc.search).get('role');
    if (path === '/admin/profile') return { title: 'My Profile', crumbs: ['Admin', 'My Profile'] };
    if (path === '/admin/users/create') {
      return { title: 'Create User', crumbs: ['Admin', 'User Management', 'Create User'] };
    }
    if (path.startsWith('/admin/users/')) {
      return { title: 'User Profile', crumbs: ['Admin', 'User Management', 'User Profile'] };
    }
    if (path === '/admin/users') {
      const sub =
        roleQuery === 'manager'
          ? 'Managers'
          : roleQuery === 'sales_executive'
          ? 'Sales Executives'
          : 'All Users';
      return { title: sub, crumbs: ['Admin', 'User Management', sub] };
    }
    if (path.startsWith('/admin/leads/')) return { title: 'Lead Details', crumbs: ['Admin', 'All Leads', 'Details'] };
    if (path.startsWith('/admin/leads')) return { title: 'All Leads', crumbs: ['Admin', 'Leads'] };
    if (path.startsWith('/admin/customers/')) return { title: 'Customer Details', crumbs: ['Admin', 'All Customers', 'Details'] };
    if (path.startsWith('/admin/customers')) return { title: 'All Customers', crumbs: ['Admin', 'Customers'] };
    if (path.startsWith('/admin/followups/')) return { title: 'Follow-up Details', crumbs: ['Admin', 'All Follow-ups', 'Details'] };
    if (path.startsWith('/admin/followups')) return { title: 'All Follow-ups', crumbs: ['Admin', 'Follow-ups'] };
    if (path.startsWith('/admin/tasks/')) return { title: 'Task Details', crumbs: ['Admin', 'All Tasks', 'Details'] };
    if (path.startsWith('/admin/tasks')) return { title: 'All Tasks', crumbs: ['Admin', 'Tasks'] };
    if (path.startsWith('/admin/activities/')) return { title: 'Activity Details', crumbs: ['Admin', 'Activities', 'Details'] };
    if (path.startsWith('/admin/activities')) return { title: 'Organization Activities', crumbs: ['Admin', 'Activities'] };
    if (path === '/admin/email-reports/send') {
      return { title: 'Send Reports', crumbs: ['Admin', 'Email & Reports', 'Send Reports'] };
    }
    if (path === '/admin/email-reports/schedules') {
      return { title: 'Scheduled Reports', crumbs: ['Admin', 'Email & Reports', 'Scheduled Reports'] };
    }
    if (path === '/admin/email-reports/history') {
      return { title: 'Email History', crumbs: ['Admin', 'Email & Reports', 'Email History'] };
    }
    if (path === '/admin/email-reports/settings') {
      return { title: 'Email Settings', crumbs: ['Admin', 'Email & Reports', 'Email Settings'] };
    }
    if (path.startsWith('/admin/reports')) return { title: 'Organization Reports', crumbs: ['Admin', 'Reports'] };
    return { title: 'Admin Dashboard', crumbs: ['Admin', 'Dashboard'] };
  };

  return (
    <RoleShellLayout
      workspaceLabel="Admin Portal"
      navGroups={navGroups}
      profilePath="/admin/profile"
      getHeaderMeta={getHeaderMeta}
    />
  );
};

export default AdminLayout;

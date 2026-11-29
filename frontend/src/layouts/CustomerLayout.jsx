import { useMemo } from 'react';
import { LayoutDashboard, UserCircle, CalendarClock, MessageSquare } from 'lucide-react';
import RoleShellLayout from './RoleShellLayout';

const CustomerLayout = () => {
  const navGroups = useMemo(
    () => [
      {
        title: '',
        items: [
          { label: 'Dashboard', to: '/customer/dashboard', icon: LayoutDashboard },
          { label: 'My Profile', to: '/customer/profile', icon: UserCircle },
          { label: 'Follow-ups', to: '/customer/follow-ups', icon: CalendarClock },
          { label: 'Contact Us', to: '/customer/contact', icon: MessageSquare }
        ]
      }
    ],
    []
  );

  const getHeaderMeta = (loc) => {
    const path = loc.pathname;
    if (path === '/customer/profile') {
      return { title: 'My Profile', crumbs: ['Customer Portal', 'My Profile'] };
    }
    if (path === '/customer/follow-ups') {
      return { title: 'Follow-ups', crumbs: ['Customer Portal', 'Follow-ups'] };
    }
    if (path === '/customer/contact') {
      return { title: 'Contact Us', crumbs: ['Customer Portal', 'Contact Us'] };
    }
    return { title: 'Dashboard', crumbs: ['Customer Portal', 'Dashboard'] };
  };

  return (
    <RoleShellLayout
      workspaceLabel="Customer Portal"
      navGroups={navGroups}
      profilePath="/customer/profile"
      getHeaderMeta={getHeaderMeta}
    />
  );
};

export default CustomerLayout;

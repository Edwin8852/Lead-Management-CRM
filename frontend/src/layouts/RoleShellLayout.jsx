import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LogOut,
  Menu,
  X,
  Building2,
  ChevronDown,
  ChevronRight,
  User as UserIcon
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS, getRoleDashboardPath } from '../utils/constants';
import UserAvatar from '../components/common/UserAvatar';
import DateTimeDisplay from '../components/common/DateTimeDisplay';

/**
 * Shared responsive shell rendered by AdminLayout, ManagerLayout, and SalesLayout.
 * Sidebar navigation items, section titles, profile target, and header metadata are injected strictly per role.
 */
const RoleShellLayout = ({
  workspaceLabel = 'Lead CRM',
  navGroups = [],
  profilePath = '/profile',
  getHeaderMeta
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openDropdowns, setOpenDropdowns] = useState({});
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const { user, logout } = useAuth();
  const location = useLocation();

  useEffect(() => {
    const initial = {};
    navGroups.forEach((group) => {
      group.items.forEach((item) => {
        if (item.children) {
          initial[item.key] = true;
        }
      });
    });
    setOpenDropdowns((prev) => ({ ...initial, ...prev }));
  }, [navGroups]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  const headerMeta = getHeaderMeta ? getHeaderMeta(location) : { title: 'Dashboard', crumbs: ['CRM'] };
  const dashboardHome = getRoleDashboardPath(user?.role);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 overflow-x-hidden">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Role-Specific Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 max-w-[85vw] bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800/80 transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
          <Link
            to={dashboardHome}
            onClick={() => setSidebarOpen(false)}
            className="flex items-center gap-2.5"
          >
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-600/30">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-sm tracking-tight text-white block">Flareminds</span>
              <span className="text-[11px] text-slate-400 block -mt-0.5">{workspaceLabel}</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-3 overflow-y-auto">
          {navGroups.map((group) => (
            <div key={group.title || 'primary'} className="space-y-1">
              {group.title && (
                <p className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                if (item.children && item.children.length > 0) {
                  const isOpen = openDropdowns[item.key] ?? true;
                  return (
                    <div key={item.key} className="pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenDropdowns((prev) => ({ ...prev, [item.key]: !isOpen }))
                        }
                        className="w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200 hover:bg-slate-900/70 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="w-4 h-4 text-blue-400" />
                          {item.label}
                        </span>
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="mt-1 space-y-0.5 pl-3">
                          {item.children.map((sub) => {
                            const SubIcon = sub.icon;
                            const active = sub.isActive(location);
                            return (
                              <Link
                                key={sub.to}
                                to={sub.to}
                                onClick={() => setSidebarOpen(false)}
                                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                                  active
                                    ? 'bg-blue-600 text-white shadow-sm'
                                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                                }`}
                              >
                                <SubIcon className="w-4 h-4 shrink-0" />
                                <span>{sub.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Account Footer */}
        <div className="p-3.5 border-t border-slate-800/80 space-y-2">
          <Link
            to={profilePath}
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-3 p-2 rounded-lg transition-colors ${
              location.pathname === profilePath
                ? 'bg-slate-800 text-white'
                : 'hover:bg-slate-900 text-slate-200'
            }`}
          >
            <UserAvatar name={user?.name} role={user?.role} src={user?.profileImage} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">{user?.name}</p>
              <p className="text-xs text-slate-400 truncate">
                {user?.userCode ? `${user.userCode} · ` : ''}
                {ROLE_LABELS[user?.role] || user?.role}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium text-slate-300 bg-slate-900 hover:bg-rose-600 hover:text-white transition-colors border border-slate-800"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                {headerMeta.crumbs.map((crumb, idx) => (
                  <span key={idx} className="flex items-center gap-1.5">
                    {idx > 0 && <span>/</span>}
                    <span className={idx === headerMeta.crumbs.length - 1 ? 'text-slate-600' : ''}>
                      {crumb}
                    </span>
                  </span>
                ))}
              </div>
              <h1 className="text-sm sm:text-lg font-semibold text-slate-900 truncate leading-tight">
                {headerMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <DateTimeDisplay />

            <div className="relative" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              className="flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors"
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
            >
              <UserAvatar name={user?.name} role={user?.role} src={user?.profileImage} size="sm" />
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-slate-900 leading-tight max-w-[140px] truncate">
                  {user?.name}
                </p>
                <p className="text-[11px] text-slate-500 leading-tight">
                  {ROLE_LABELS[user?.role] || user?.role}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  profileMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {profileMenuOpen && (
              <div
                className="absolute right-0 mt-2 w-60 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-30"
                role="menu"
              >
                <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-3">
                  <UserAvatar name={user?.name} role={user?.role} src={user?.profileImage} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{user?.name}</p>
                    <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      {user?.userCode && (
                        <span className="font-mono px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          {user.userCode}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                        {ROLE_LABELS[user?.role] || user?.role}
                      </span>
                    </div>
                  </div>
                </div>

                <Link
                  to={profilePath}
                  role="menuitem"
                  onClick={() => setProfileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors"
                >
                  <UserIcon className="w-4 h-4" />
                  My Profile
                </Link>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 transition-colors border-t border-slate-100"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 max-w-7xl w-full mx-auto min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default RoleShellLayout;

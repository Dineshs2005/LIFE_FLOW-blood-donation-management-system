import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  Calendar,
  Droplets,
  FileSpreadsheet,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  ClipboardList,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from './UiPrimitives';

export function PublicLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const dashboardPath =
    user?.role === 'ADMIN'
      ? '/admin/dashboard'
      : user?.role === 'HOSPITAL'
        ? '/hospital/dashboard'
        : '/donor/dashboard';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <Link to="/" className="shrink-0 whitespace-nowrap">
            <BrandMark />
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${isActive ? 'text-blue-700 underline underline-offset-4' : ''}`
              }
            >
              About Donation
            </NavLink>
            <NavLink
              to="/availability"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${isActive ? 'text-blue-700 underline underline-offset-4' : ''}`
              }
            >
              Blood Availability
            </NavLink>
            <NavLink
              to="/register/donor"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${isActive ? 'text-blue-700 underline underline-offset-4' : ''}`
              }
            >
              Donor Sign Up
            </NavLink>
            <NavLink
              to="/register/hospital"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 ${isActive ? 'text-blue-700 underline underline-offset-4' : ''}`
              }
            >
              Hospital Sign Up
            </NavLink>
          </nav>

          <div className="shrink-0">
            {user ? (
              <Link
                to={dashboardPath}
                className="inline-flex items-center rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-blue-800"
              >
                Open Workspace
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-red-800"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 text-xs text-slate-600 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-semibold text-slate-800">LifeFlow Blood Bank & Hospital Coordination System</p>
            <p className="mt-1">
              Educational portfolio project. Not a clinically validated transfusion or medical device platform; clinical crossmatching is always mandatory.
            </p>
          </div>
          <div className="flex flex-wrap gap-5 whitespace-nowrap">
            <Link to="/about" className="hover:text-slate-900">Eligibility & Compatibility</Link>
            <Link to="/availability" className="hover:text-slate-900">Live Stock</Link>
            <Link to="/login" className="hover:text-slate-900">Portal Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

export function WorkspaceLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: NavItem[] = (() => {
    if (user?.role === 'ADMIN') {
      return [
        { to: '/admin/dashboard', label: 'Analytics Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
        { to: '/inventory', label: 'Blood Inventory', icon: <Droplets className="h-4 w-4" /> },
        { to: '/requests', label: 'Blood Requests', icon: <ClipboardList className="h-4 w-4" /> },
        { to: '/appointments', label: 'Appointments', icon: <Calendar className="h-4 w-4" /> },
        { to: '/donations', label: 'Donation Ledger', icon: <HeartHandshake className="h-4 w-4" /> },
        { to: '/admin/donors', label: 'Donor Directory', icon: <Users className="h-4 w-4" /> },
        { to: '/admin/hospitals', label: 'Hospitals', icon: <Building2 className="h-4 w-4" /> },
        { to: '/reports', label: 'Reports & Audit', icon: <FileSpreadsheet className="h-4 w-4" /> },
        { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
        { to: '/profile', label: 'Profile', icon: <UserCircle className="h-4 w-4" /> },
      ];
    }
    if (user?.role === 'HOSPITAL') {
      return [
        { to: '/hospital/dashboard', label: 'Hospital Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
        { to: '/inventory', label: 'Search Inventory', icon: <Droplets className="h-4 w-4" /> },
        { to: '/requests', label: 'Blood Requests', icon: <ClipboardList className="h-4 w-4" /> },
        { to: '/reports', label: 'Request Reports', icon: <FileSpreadsheet className="h-4 w-4" /> },
        { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
        { to: '/profile', label: 'Hospital Profile', icon: <UserCircle className="h-4 w-4" /> },
      ];
    }
    return [
      { to: '/donor/dashboard', label: 'Donor Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
      { to: '/appointments', label: 'Appointments', icon: <Calendar className="h-4 w-4" /> },
      { to: '/donations', label: 'Donation History', icon: <HeartHandshake className="h-4 w-4" /> },
      { to: '/availability', label: 'Blood Availability', icon: <Activity className="h-4 w-4" /> },
      { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
      { to: '/profile', label: 'Donor Profile', icon: <UserCircle className="h-4 w-4" /> },
    ];
  })();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <Link to="/" className="whitespace-nowrap">
            <BrandMark />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4">
        <div className="mb-3">
          <p className="truncate text-sm font-semibold text-slate-900">{user?.fullName}</p>
          <p className="truncate text-xs text-slate-500">
            {user?.role} · {user?.email}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-50 w-64 border-r border-slate-200 bg-white">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="font-display text-lg font-semibold text-slate-900 truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/notifications"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Bell className="h-3.5 w-3.5" />
              Alerts
            </Link>
            <Link
              to="/availability"
              className="hidden rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 sm:inline-flex whitespace-nowrap"
            >
              Live Stock
            </Link>
          </div>
        </header>

        <main className="flex-1 p-6">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

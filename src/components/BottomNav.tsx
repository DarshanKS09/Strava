import { NavLink, useLocation } from 'react-router-dom';
import { Activity, Compass, Home, List, User, type LucideIcon } from 'lucide-react';
import { useRunStore } from '../store/runStore';

interface TabDef {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  primary?: boolean;
}

const TABS: TabDef[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/record', label: 'Record', icon: Activity, primary: true },
  { to: '/activities', label: 'Activities', icon: List },
  { to: '/profile', label: 'Profile', icon: User },
];

export default function BottomNav() {
  const location = useLocation();
  const runStatus = useRunStore((s) => s.status);

  if (location.pathname === '/record' && (runStatus === 'running' || runStatus === 'paused')) {
    return null;
  }

  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <div className="nav-brand">
        <span className="brand-dot" /> Stride
      </div>
      <div className="nav-items">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `nav-item${tab.primary ? ' nav-record' : ''}${isActive ? ' active' : ''}`
              }
            >
              {tab.primary ? (
                <span className="record-circle">
                  <Icon size={24} />
                </span>
              ) : (
                <Icon size={22} />
              )}
              <span className="nav-label">{tab.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

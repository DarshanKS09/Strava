import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Activity } from 'lucide-react';

interface AuthShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export default function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="auth-page">
      <div className="auth-container">
        <Link to="/welcome" className="auth-brand">
          <span className="brand-mark">
            <Activity size={20} />
          </span>
          <span className="brand-name">Stride</span>
        </Link>
        <div className="auth-card card">
          <div>
            <h1 className="auth-title">{title}</h1>
            {subtitle && <p className="auth-subtitle muted">{subtitle}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

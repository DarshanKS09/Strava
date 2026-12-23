import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity as ActivityIcon } from 'lucide-react';
import { getActivities } from '../db';
import type { Activity } from '../types';
import { useProfile } from '../hooks/useProfile';
import ActivityCard from '../components/ActivityCard';
import { aggregate, weeklyActivities } from '../utils/activity';
import { formatDuration } from '../services/stats';

export default function HomePage() {
  const { profile } = useProfile();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getActivities()
      .then((list) => {
        if (cancelled) return;
        setActivities(list);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const name = profile?.name ?? 'Runner';
  const initial = name.trim().charAt(0).toUpperCase() || 'R';
  const week = aggregate(weeklyActivities(activities));

  return (
    <div className="page">
      <header className="home-header">
        <div className="brand-row">
          <div className="brand-mark">
            <ActivityIcon size={18} />
          </div>
          <span className="brand-name">Stride</span>
        </div>
        <div className="header-actions">
          <Link to="/profile" className="avatar" aria-label="Profile">
            {initial}
          </Link>
        </div>
      </header>

      <section className="card week-card">
        <div className="section-title">This Week</div>
        <div className="week-grid">
          <div className="week-stat">
            <span className="week-stat-value">{(week.distanceMeters / 1000).toFixed(1)}</span>
            <span className="week-stat-label">Distance (km)</span>
          </div>
          <div className="week-stat">
            <span className="week-stat-value">{week.count}</span>
            <span className="week-stat-label">Activities</span>
          </div>
          <div className="week-stat">
            <span className="week-stat-value">{formatDuration(week.movingMs)}</span>
            <span className="week-stat-label">Moving time</span>
          </div>
          <div className="week-stat">
            <span className="week-stat-value">{Math.round(week.elevationGainM)}</span>
            <span className="week-stat-label">Elevation (m)</span>
          </div>
        </div>
      </section>

      <section className="stack">
        <div className="section-title">Activity Feed</div>
        {loading ? (
          <div className="loading-row">
            <span className="spinner" /> Loading activities...
          </div>
        ) : activities.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <ActivityIcon size={22} />
            </div>
            <div className="empty-title">No activities yet</div>
            <p className="muted">Start your first run and it will appear here.</p>
            <Link to="/record" className="btn btn-primary">
              Record a Run
            </Link>
          </div>
        ) : (
          <div className="stack">
            {activities.map((a) => (
              <ActivityCard key={a.id} activity={a} authorName={name} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

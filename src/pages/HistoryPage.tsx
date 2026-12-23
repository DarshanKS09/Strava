import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity as ActivityIcon, Trash2 } from 'lucide-react';
import { getActivities, removeActivity } from '../db';
import type { Activity } from '../types';
import { formatDuration, formatPace } from '../services/stats';
import { activityTitle, aggregate, formatClock, groupActivitiesByDay } from '../utils/activity';
import RouteThumbnail from '../components/RouteThumbnail';

type RangeKey = 'all' | '7d' | '30d' | 'month';

export default function HistoryPage() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<RangeKey>('all');
  const [type, setType] = useState<'all' | 'run'>('all');

  const load = async () => {
    setLoading(true);
    const list = await getActivities();
    setActivities(list);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const now = Date.now();
    let cutoff = 0;
    if (range === '7d') cutoff = now - 7 * 24 * 60 * 60 * 1000;
    else if (range === '30d') cutoff = now - 30 * 24 * 60 * 60 * 1000;
    else if (range === 'month') {
      const d = new Date();
      cutoff = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    }
    return activities.filter((a) => cutoff === 0 || a.startTime >= cutoff);
  }, [activities, range]);

  // Every saved activity is a run, so both type options show the same list.
  const visible = filtered;
  const totals = aggregate(visible);
  const groups = groupActivitiesByDay(visible);
  void type;

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this activity?')) return;
    await removeActivity(id);
    load();
  };

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Activities</h1>
      </header>

      <section className="card">
        <div className="section-title">Summary</div>
        <div className="summary-grid" style={{ marginTop: 12 }}>
          <div>
            <div className="summary-stat-value">{(totals.distanceMeters / 1000).toFixed(1)}</div>
            <div className="summary-stat-label">Total km</div>
          </div>
          <div>
            <div className="summary-stat-value">{totals.count}</div>
            <div className="summary-stat-label">Activities</div>
          </div>
          <div>
            <div className="summary-stat-value">{formatDuration(totals.movingMs)}</div>
            <div className="summary-stat-label">Moving time</div>
          </div>
        </div>
      </section>

      <div className="filter-row">
        <select
          className="filter-select"
          value={type}
          onChange={(e) => setType(e.target.value as 'all' | 'run')}
          aria-label="Activity type filter"
        >
          <option value="all">All activities</option>
          <option value="run">Running</option>
        </select>
        <select
          className="filter-select"
          value={range}
          onChange={(e) => setRange(e.target.value as RangeKey)}
          aria-label="Date range filter"
        >
          <option value="all">All time</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="month">This month</option>
        </select>
      </div>

      {loading ? (
        <div className="loading-row">
          <span className="spinner" /> Loading activities...
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <ActivityIcon size={22} />
          </div>
          <div className="empty-title">No activities found</div>
          <p className="muted">
            {activities.length === 0
              ? 'Record your first run to see it here.'
              : 'No activities match these filters.'}
          </p>
          {activities.length === 0 && (
            <Link to="/record" className="btn btn-primary">
              Record a Run
            </Link>
          )}
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.key} className="date-group">
            <div className="date-group-label">{group.label}</div>
            {group.items.map((a) => (
              <div key={a.id} className="activity-row">
                <Link to={`/activity/${a.id}`} className="activity-row-thumb">
                  <RouteThumbnail points={a.route} height={64} />
                </Link>
                <Link to={`/activity/${a.id}`} className="activity-row-main">
                  <span className="activity-row-title">{activityTitle(a.startTime)}</span>
                  <span className="activity-row-meta">
                    {formatClock(a.startTime)} · Run
                  </span>
                  <span className="activity-row-stats">
                    <span>{(a.distanceMeters / 1000).toFixed(2)} km</span>
                    <span>{formatDuration(a.durationMs)}</span>
                    <span>{formatPace(a.avgPaceMinPerKm)} /km</span>
                  </span>
                </Link>
                <button
                  className="icon-btn"
                  onClick={() => handleDelete(a.id)}
                  aria-label="Delete activity"
                  title="Delete activity"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </section>
        ))
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getActivities, removeActivity } from '../db';
import type { Activity } from '../types';
import { formatDuration, formatPace } from '../services/stats';

export default function HistoryPage() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const list = await getActivities();
    setActivities(list);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this activity?')) return;
    await removeActivity(id);
    load();
  };

  if (loading) return <div className="page">Loading...</div>;

  return (
    <div className="page">
      <h1>Run History</h1>
      {activities.length === 0 && <p className="muted">No activities yet. Start a run!</p>}
      <ul className="activity-list">
        {activities.map((a) => (
          <li key={a.id} className="activity-item">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600 }}>{new Date(a.startTime).toLocaleString()}</div>
                <div className="muted">
                  {(a.distanceMeters / 1000).toFixed(2)} km · {formatDuration(a.durationMs)} · {a.avgSpeedKmh.toFixed(1)} km/h · {formatPace(a.avgPaceMinPerKm)} min/km
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <Link to={`/replay/${a.id}`}>Replay</Link>
                <button onClick={() => handleDelete(a.id)}>Delete</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
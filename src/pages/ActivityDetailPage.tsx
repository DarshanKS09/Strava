import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Play, Route as RouteIcon } from 'lucide-react';
import { getActivity } from '../db';
import type { Activity } from '../types';
import MapView from '../components/MapView';
import { formatDuration, formatPace } from '../services/stats';
import { activityTitle, formatClock, formatDateLong } from '../utils/activity';

export default function ActivityDetailPage() {
  const { id } = useParams();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      const a = await getActivity(id);
      if (cancelled) return;
      setActivity(a ?? null);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="page">
        <div className="loading-row">
          <span className="spinner" /> Loading activity...
        </div>
      </div>
    );
  }

  if (!activity) {
    return (
      <div className="page">
        <Link to="/activities" className="back-link">
          <ChevronLeft size={18} /> Activities
        </Link>
        <div className="empty-state">
          <div className="empty-icon">
            <RouteIcon size={22} />
          </div>
          <div className="empty-title">Activity not found</div>
          <p className="muted">This activity may have been deleted.</p>
          <Link to="/activities" className="btn btn-secondary">
            Back to Activities
          </Link>
        </div>
      </div>
    );
  }

  const hasRoute = activity.route.length >= 2;
  const pauseCount = activity.pauses?.length ?? 0;
  const startMarker = hasRoute ? { lat: activity.route[0].lat, lon: activity.route[0].lon } : null;
  const endMarker = hasRoute && activity.route.length > 1 ? { lat: activity.route[activity.route.length - 1].lat, lon: activity.route[activity.route.length - 1].lon } : null;

  return (
    <div className="page">
      <header className="detail-header">
        <Link to="/activities" className="back-link">
          <ChevronLeft size={18} /> Activities
        </Link>
        <h1 className="page-title">{activityTitle(activity.startTime)}</h1>
        <p className="muted">
          {formatDateLong(activity.startTime)} · {formatClock(activity.startTime)} · Run
        </p>
      </header>

      {hasRoute ? (
        <MapView points={activity.route} height={300} startMarker={startMarker} endMarker={endMarker} showStartEnd={true} />
      ) : (
        <div className="card">
          <div className="muted">No GPS route was recorded for this activity.</div>
        </div>
      )}

      <div className="detail-stats">
        <div className="detail-stat">
          <div className="detail-stat-value">{(activity.distanceMeters / 1000).toFixed(2)} km</div>
          <div className="detail-stat-label">Distance</div>
        </div>
        <div className="detail-stat">
          <div className="detail-stat-value">{formatDuration(activity.durationMs)}</div>
          <div className="detail-stat-label">Moving time</div>
        </div>
        <div className="detail-stat">
          <div className="detail-stat-value">{formatPace(activity.avgPaceMinPerKm)}</div>
          <div className="detail-stat-label">Avg pace /km</div>
        </div>
        <div className="detail-stat">
          <div className="detail-stat-value">{activity.maxSpeedKmh.toFixed(1)} km/h</div>
          <div className="detail-stat-label">Max speed</div>
        </div>
        <div className="detail-stat">
          <div className="detail-stat-value">{Math.round(activity.elevationGainM)} m</div>
          <div className="detail-stat-label">Elevation gain</div>
        </div>
        <div className="detail-stat">
          <div className="detail-stat-value">{activity.calories}</div>
          <div className="detail-stat-label">Calories</div>
        </div>
      </div>

      <Link to={`/replay/${activity.id}`} className="btn btn-primary">
        <Play size={18} /> View 3D Replay
      </Link>

      <section className="card info-card">
        <div className="section-title">Pace</div>
        <div className="info-row">
          <span className="info-key">Average pace</span>
          <span className="info-val">{formatPace(activity.avgPaceMinPerKm)} /km</span>
        </div>
        <div className="info-row">
          <span className="info-key">Best pace</span>
          <span className="info-val">{formatPace(activity.bestPaceMinPerKm)} /km</span>
        </div>
        <div className="info-row">
          <span className="info-key">Average speed</span>
          <span className="info-val">{activity.avgSpeedKmh.toFixed(1)} km/h</span>
        </div>
      </section>

      <section className="card info-card">
        <div className="section-title">Elevation</div>
        <div className="info-row">
          <span className="info-key">Elevation gain</span>
          <span className="info-val">{Math.round(activity.elevationGainM)} m</span>
        </div>
        <div className="info-row">
          <span className="info-key">Elevation loss</span>
          <span className="info-val">{Math.round(activity.elevationLossM)} m</span>
        </div>
      </section>

      <section className="card info-card">
        <div className="section-title">Route &amp; GPS</div>
        <div className="info-row">
          <span className="info-key">Route points</span>
          <span className="info-val">{activity.route.length}</span>
        </div>
        <div className="info-row">
          <span className="info-key">Pauses</span>
          <span className="info-val">{pauseCount}</span>
        </div>
        <div className="info-row">
          <span className="info-key">Elapsed time</span>
          <span className="info-val">{formatDuration(activity.elapsedMs)}</span>
        </div>
        <div className="info-row">
          <span className="info-key">Started</span>
          <span className="info-val">{formatClock(activity.startTime)}</span>
        </div>
        <div className="info-row">
          <span className="info-key">Ended</span>
          <span className="info-val">{formatClock(activity.endTime)}</span>
        </div>
      </section>
    </div>
  );
}

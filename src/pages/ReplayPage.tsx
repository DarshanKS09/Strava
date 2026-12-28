import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Pause, Play, RotateCcw, Gauge } from 'lucide-react';
import { getActivity } from '../db';
import type { Activity } from '../types';
import { formatDuration, formatPace, haversineMeters } from '../services/stats';
import MapView from '../components/MapView';
import { activityTitle, formatDateLong, paceAtElapsed } from '../utils/activity';

export default function ReplayPage() {
  const { id } = useParams();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [loading, setLoading] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [seekNonce, setSeekNonce] = useState(0);
  const animRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const elapsedRef = useRef(0);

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

  const totalMs = useMemo(
    () => (activity ? Math.max(0, activity.endTime - activity.startTime) : 0),
    [activity]
  );

  // Build route points with cumulative distance
  const routePoints = useMemo(() => {
    if (!activity) return [];
    return activity.route;
  }, [activity]);

  // Calculate current position along route based on elapsed time
  const currentPosition = useMemo(() => {
    if (!activity || routePoints.length < 2) return null;
    const target = activity.startTime + elapsedMs;
    // Find the segment we're on
    for (let i = 0; i < routePoints.length - 1; i++) {
      const a = routePoints[i];
      const b = routePoints[i + 1];
      if (target >= a.timestamp && target <= b.timestamp) {
        if (b.reanchor) return { lat: a.lat, lon: a.lon };
        const dt = b.timestamp - a.timestamp;
        if (dt <= 0) return { lat: a.lat, lon: a.lon };
        const k = (target - a.timestamp) / dt;
        return {
          lat: a.lat + (b.lat - a.lat) * k,
          lon: a.lon + (b.lon - a.lon) * k,
        };
      }
    }
    // Past the end
    if (routePoints.length > 0) {
      const last = routePoints[routePoints.length - 1];
      return { lat: last.lat, lon: last.lon };
    }
    return null;
  }, [activity, routePoints, elapsedMs]);

  // Calculate covered route points (up to current position)
  const coveredPoints = useMemo(() => {
    if (!activity || routePoints.length < 2) return [];
    const target = activity.startTime + elapsedMs;
    const result: typeof routePoints = [];
    for (let i = 0; i < routePoints.length; i++) {
      if (routePoints[i].timestamp <= target) {
        result.push(routePoints[i]);
      } else {
        // Add interpolated point
        if (i > 0) {
          const a = routePoints[i - 1];
          const b = routePoints[i];
          const dt = b.timestamp - a.timestamp;
          if (dt > 0) {
            const k = (target - a.timestamp) / dt;
            result.push({
              lat: a.lat + (b.lat - a.lat) * k,
              lon: a.lon + (b.lon - a.lon) * k,
              alt: a.alt !== null && b.alt !== null ? a.alt + (b.alt - a.alt) * k : a.alt,
              accuracy: a.accuracy,
              timestamp: target,
            });
          }
        }
        break;
      }
    }
    return result;
  }, [activity, routePoints, elapsedMs]);

  // Calculate distance covered
  const distanceCovered = useMemo(() => {
    if (coveredPoints.length < 2) return 0;
    let d = 0;
    for (let i = 1; i < coveredPoints.length; i++) {
      d += haversineMeters(coveredPoints[i - 1], coveredPoints[i]);
    }
    return d;
  }, [coveredPoints]);

  const currentPace = useMemo(
    () => (activity ? paceAtElapsed(activity, elapsedMs) : Infinity),
    [activity, elapsedMs]
  );

  // Animation loop
  useEffect(() => {
    if (!playing || !activity) return;
    lastFrameRef.current = performance.now();
    elapsedRef.current = elapsedMs;

    const tick = (now: number) => {
      const delta = (now - lastFrameRef.current) / 1000;
      lastFrameRef.current = now;
      elapsedRef.current = Math.min(elapsedRef.current + delta * 1000 * speed, totalMs);
      setElapsedMs(elapsedRef.current);

      if (elapsedRef.current >= totalMs) {
        setPlaying(false);
        return;
      }
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [playing, speed, totalMs, activity]);

  // Sync elapsedRef when seeking
  useEffect(() => {
    elapsedRef.current = elapsedMs;
  }, [seekNonce]);

  const handleTogglePlay = useCallback(() => {
    if (!playing && totalMs > 0 && elapsedMs >= totalMs) {
      setElapsedMs(0);
      elapsedRef.current = 0;
      setSeekNonce((n) => n + 1);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  }, [playing, totalMs, elapsedMs]);

  const handleRestart = useCallback(() => {
    setPlaying(false);
    setElapsedMs(0);
    elapsedRef.current = 0;
    setSeekNonce((n) => n + 1);
  }, []);

  const handleSeek = useCallback((timeMs: number) => {
    setElapsedMs(timeMs);
    elapsedRef.current = timeMs;
    setSeekNonce((n) => n + 1);
  }, []);

  if (loading) {
    return (
      <div className="page">
        <div className="loading-row">
          <span className="spinner" /> Loading replay...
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
          <div className="empty-title">Activity not found</div>
          <p className="muted">This activity may have been deleted.</p>
          <Link to="/activities" className="btn btn-secondary">
            Back to Activities
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page replay-page">
      <header className="detail-header">
        <Link to={`/activity/${activity.id}`} className="back-link">
          <ChevronLeft size={18} /> Activity
        </Link>
        <h1 className="page-title">Replay</h1>
        <p className="muted">
          {activityTitle(activity.startTime)} · {formatDateLong(activity.startTime)}
        </p>
      </header>

      {activity.route.length < 2 ? (
        <div className="empty-state">
          <div className="empty-title">No GPS points to replay</div>
          <p className="muted">This run did not record enough route points for a replay.</p>
          <Link to={`/activity/${activity.id}`} className="btn btn-secondary">
            Back to Activity
          </Link>
        </div>
      ) : (
        <>
          {(
            <>
              {/* Geographic map replay */}
              <div className="replay-map-wrap">
                <MapView
                  points={activity.route}
                  coveredPoints={coveredPoints}
                  height={400}
                  routeColor="#94a3b8"
                  fit={false}
                  showStartEnd={true}
                  marker={currentPosition}
                  className="replay-map"
                />
              </div>

              {/* Statistics */}
              <div className="replay-stats">
                <div>
                  <div className="replay-stat-value">{(distanceCovered / 1000).toFixed(2)} km</div>
                  <div className="replay-stat-label">Distance covered</div>
                </div>
                <div>
                  <div className="replay-stat-value">
                    {formatDuration(elapsedMs)} / {formatDuration(totalMs)}
                  </div>
                  <div className="replay-stat-label">Replay time</div>
                </div>
                <div>
                  <div className="replay-stat-value">{formatPace(currentPace)} /km</div>
                  <div className="replay-stat-label">Current pace</div>
                </div>
                <div>
                  <div className="replay-stat-value">{(activity.distanceMeters / 1000).toFixed(2)} km</div>
                  <div className="replay-stat-label">Total distance</div>
                </div>
              </div>

              {/* Playback controls */}
              <div className="replay-controls">
                <button
                  className="replay-play-btn"
                  onClick={handleTogglePlay}
                  aria-label={playing ? 'Pause replay' : 'Play replay'}
                >
                  {playing ? <Pause size={22} /> : <Play size={22} />}
                </button>
                <button className="icon-btn" onClick={handleRestart} aria-label="Restart replay" title="Restart">
                  <RotateCcw size={18} />
                </button>
                <label className="speed-label">
                  <Gauge size={14} />
                  Speed
                  <select
                    className="speed-select"
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                  >
                    {[0.5, 1, 2, 4].map((s) => (
                      <option key={s} value={s}>
                        {s}x
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Timeline */}
              <div className="timeline">
                <input
                  type="range"
                  min={0}
                  max={totalMs}
                  step={100}
                  value={Math.min(elapsedMs, totalMs)}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Replay timeline"
                />
                <div className="pause-bar">
                  {(activity.pauses ?? []).map((p, i) => {
                    const left = totalMs > 0 ? ((p.start - activity.startTime) / totalMs) * 100 : 0;
                    const width = totalMs > 0 ? Math.max(0.5, ((p.end - p.start) / totalMs) * 100) : 0;
                    return <span key={i} style={{ left: `${left}%`, width: `${width}%` }} />;
                  })}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

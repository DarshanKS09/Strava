import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Pause, Square, AlertTriangle, ChevronDown, ChevronUp, Check, RefreshCw, Navigation, Minimize2, Maximize2 } from 'lucide-react';
import { gps, GPSService, type GPSDiagnostics } from '../services/gps';
import { formatDuration, formatPace } from '../services/stats';
import MapView from '../components/MapView';
import { acquireWakeLock, releaseWakeLock } from '../services/wakelock';
import { useRunStore } from '../store/runStore';
import { useProfile } from '../hooks/useProfile';
import { useGeolocationPermission } from '../hooks/useGeolocationPermission';
import { activityTitle, formatDateLong, formatClock } from '../utils/activity';
import type { GPSPoint, RunStats, Activity } from '../types';

function gpsChip(state: string | undefined): { cls: string; label: string } {
  if (state === 'active') return { cls: 'active', label: 'GPS: Strong signal' };
  if (state === 'lost') return { cls: 'lost', label: 'GPS: Signal lost' };
  if (state === 'error') return { cls: 'error', label: 'GPS: Error' };
  if (state === 'WAITING_FOR_GPS') return { cls: 'waiting', label: 'GPS: Searching for signal...' };
  return { cls: '', label: 'GPS: Idle' };
}

export default function RunPage() {
  const { profile } = useProfile();
  const { permission: geoPermission, refresh: refreshPermission } = useGeolocationPermission();
  const setRunStatus = useRunStore((s) => s.setStatus);

  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'stopped'>('idle');
  const [points, setPoints] = useState<GPSPoint[]>([]);
  const [stats, setStats] = useState<RunStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signalLost, setSignalLost] = useState(false);
  const [diagnostics, setDiagnostics] = useState<GPSDiagnostics | null>(null);
  const [idlePoint, setIdlePoint] = useState<GPSPoint | null>(null);
  const [showDiag, setShowDiag] = useState(false);
  const [finished, setFinished] = useState<Activity | null>(null);
  const [statsExpanded, setStatsExpanded] = useState(false);
  const [followMode, setFollowMode] = useState(true);

  useEffect(() => {
    if (profile) gps.setWeight(profile.weightKg);
  }, [profile]);

  useEffect(() => {
    let cancelled = false;
    if (geoPermission !== 'granted') {
      setIdlePoint(null);
      return;
    }
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          setIdlePoint({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            alt: pos.coords.altitude ?? null,
            accuracy: pos.coords.accuracy ?? 0,
            timestamp: pos.timestamp || Date.now(),
          });
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
      );
    }
    return () => {
      cancelled = true;
    };
  }, [geoPermission]);

  useEffect(() => {
    const recovered = GPSService.recoverSession();
    if (recovered && recovered.status === 'running' && recovered.points.length > 0) {
      gps.restore(recovered);
      setPoints([...recovered.points]);
      setStatus('paused');
    }
    gps.setOnStatusChange(setStatus);
    gps.setOnPoint((p) => setPoints((prev) => [...prev, p]));
    gps.setOnStatsUpdate(setStats);
    gps.setOnSignalChange(setSignalLost);
    gps.setOnError((msg) => setError(msg));
    gps.setOnDiagnosticsChange(setDiagnostics);
    return () => {
      gps.setOnStatusChange(() => {});
      gps.setOnDiagnosticsChange(() => {});
      gps.setOnPoint(() => {});
      gps.setOnStatsUpdate(() => {});
      gps.setOnSignalChange(() => {});
      gps.setOnError(() => {});
    };
  }, []);

  useEffect(() => {
    setRunStatus(status);
  }, [status, setRunStatus]);

  useEffect(() => {
    if (status === 'running') {
      acquireWakeLock().catch(() => {});
    } else {
      releaseWakeLock();
    }
    const visChange = () => {
      if (status === 'running') acquireWakeLock().catch(() => {});
    };
    document.addEventListener('visibilitychange', visChange);
    return () => {
      releaseWakeLock();
      document.removeEventListener('visibilitychange', visChange);
    };
  }, [status]);

  const handleStart = async () => {
    setError(null);
    setPoints([]);
    setStats(null);
    setFinished(null);
    if (geoPermission === 'denied') {
      setError('Location permission is blocked. Allow location access for this site in Chrome settings, then try again.');
      return;
    }
    if (geoPermission === 'unsupported') {
      setError('This browser does not support location access.');
      return;
    }
    try {
      await gps.start();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start GPS');
    }
  };

  const handlePause = () => gps.pause();
  const handleResume = () => gps.resume();

  const handleStop = async () => {
    try {
      const activity = await gps.stop();
      GPSService.clearSession();
      releaseWakeLock();
      setPoints([]);
      setFinished(activity);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stop');
    }
  };

  const handleNewRun = () => {
    setFinished(null);
    setPoints([]);
    setStats(null);
    setError(null);
  };

  const isRunning = status === 'running';
  const isPaused = status === 'paused';

  if (finished) {
    return (
      <div className="page record-page">
        <header className="page-header">
          <h1 className="page-title">Run Saved</h1>
        </header>
        <div className="card finish-card">
          <div className="finish-check">
            <Check size={28} />
          </div>
          <div className="finish-head">
            <h2>{activityTitle(finished.startTime)}</h2>
            <p className="muted">
              {formatDateLong(finished.startTime)} · {formatClock(finished.startTime)}
            </p>
          </div>
          <div className="finish-grid">
            <div className="record-metric">
              <div className="record-metric-value">{(finished.distanceMeters / 1000).toFixed(2)}</div>
              <div className="record-metric-label">Distance (km)</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{formatDuration(finished.durationMs)}</div>
              <div className="record-metric-label">Moving time</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{formatDuration(finished.elapsedMs)}</div>
              <div className="record-metric-label">Elapsed time</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{formatPace(finished.avgPaceMinPerKm)}</div>
              <div className="record-metric-label">Avg pace /km</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{formatPace(finished.bestPaceMinPerKm)}</div>
              <div className="record-metric-label">Fastest pace /km</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{Math.round(finished.elevationGainM)}</div>
              <div className="record-metric-label">Elevation gain (m)</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{finished.calories}</div>
              <div className="record-metric-label">Calories</div>
            </div>
          </div>
          {finished.route.length >= 2 && (
            <div className="finish-map-preview">
              <MapView points={finished.route} height={180} fit={true} />
            </div>
          )}
          <div className="finish-actions">
            <Link className="btn btn-primary" to={`/activity/${finished.id}`}>
              View Activity
            </Link>
            <Link className="btn btn-secondary" to={`/replay/${finished.id}`}>
              <Play size={16} /> View Replay
            </Link>
            <button className="btn btn-ghost" onClick={handleNewRun}>
              New Run
            </button>
          </div>
        </div>
      </div>
    );
  }

  const chip = gpsChip(diagnostics?.gpsState);
  const distanceKm = (stats?.distanceMeters ?? 0) / 1000;
  const currentLocation = points.length > 0
    ? { lat: points[points.length - 1].lat, lon: points[points.length - 1].lon }
    : (idlePoint ? { lat: idlePoint.lat, lon: idlePoint.lon } : null);

  if (isRunning || isPaused) {
    return (
      <div className="page record-page record-page-live">
        <div className="record-live-header">
          <span className={`record-status-badge ${isPaused ? 'paused' : ''}`}>
            {isPaused ? 'PAUSED' : 'RECORDING'}
          </span>
          <span className={`gps-chip ${chip.cls}`}>
            <span className="dot" /> {chip.label}
          </span>
        </div>

        {error && (
          <div className="alert alert-error">
            <AlertTriangle size={16} /> {error}
          </div>
        )}
        {signalLost && !isPaused && (
          <div className="alert alert-error">
            <AlertTriangle size={16} /> GPS signal lost. Trying to recover...
          </div>
        )}
        {geoPermission === 'denied' && !error && (
          <div className="alert alert-error">
            <AlertTriangle size={16} /> Location permission was revoked. Allow location access in Chrome settings to continue tracking.
          </div>
        )}

        {/* Map-first layout: map occupies 60-70% of screen height */}
        <div className="record-map-wrap">
          <MapView
            points={points}
            height={statsExpanded ? 200 : 400}
            marker={currentLocation}
            routeColor="#FC4C02"
            fit={false}
            showStartEnd={true}
            follow={followMode}
            className="record-map"
          />
          {/* Recenter button overlay */}
          <button
            className="map-overlay-btn recenter-btn"
            onClick={() => {
              if (currentLocation) {
                setFollowMode(true);
              }
            }}
            aria-label="Recenter map"
            title="Recenter"
          >
            <Navigation size={18} />
          </button>
        </div>

        {/* Stats panel - expandable/collapsible */}
        <div className={`record-stats-panel ${statsExpanded ? 'expanded' : ''}`}>
          <button
            className="stats-toggle"
            onClick={() => setStatsExpanded(!statsExpanded)}
            aria-label={statsExpanded ? 'Minimize stats' : 'Expand stats'}
          >
            {statsExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            <span>{statsExpanded ? 'Minimize' : 'Expand'} stats</span>
          </button>

          <div className="record-metrics">
            <div className="record-metric record-metric-main">
              <div className="record-metric-value">{distanceKm.toFixed(2)}</div>
              <div className="record-metric-label">DISTANCE (km)</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{formatDuration(stats?.movingMs ?? 0)}</div>
              <div className="record-metric-label">DURATION</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{formatPace(stats?.avgPaceMinPerKm ?? Infinity)}</div>
              <div className="record-metric-label">AVERAGE PACE /km</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{formatPace(stats?.currentPaceMinPerKm ?? Infinity)}</div>
              <div className="record-metric-label">CURRENT PACE /km</div>
            </div>
            <div className="record-metric">
              <div className="record-metric-value">{Math.round(stats?.elevationGainM ?? 0)}</div>
              <div className="record-metric-label">ELEVATION GAIN (m)</div>
            </div>
          </div>
        </div>

        <div className="record-controls">
          {isRunning ? (
            <button className="ctrl-btn ctrl-pause" onClick={handlePause}>
              <Pause size={18} /> Pause
            </button>
          ) : (
            <button className="ctrl-btn ctrl-resume" onClick={handleResume}>
              <Play size={18} /> Resume
            </button>
          )}
          <button className="ctrl-btn ctrl-finish" onClick={handleStop}>
            <Square size={18} /> Finish
          </button>
        </div>

        {diagnostics && (
          <div>
            <button className="diag-toggle" onClick={() => setShowDiag((s) => !s)}>
              GPS details {showDiag ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showDiag && (
              <div className="diag-panel">
                <div className="diag-item">
                  <span className="diag-label">State</span>
                  <span className="diag-value">{diagnostics.gpsState}</span>
                </div>
                <div className="diag-item">
                  <span className="diag-label">Watcher</span>
                  <span className="diag-value">{diagnostics.watcherActive ? 'Active' : 'Inactive'}</span>
                </div>
                <div className="diag-item">
                  <span className="diag-label">Raw callbacks</span>
                  <span className="diag-value">{diagnostics.rawCallbackCount}</span>
                </div>
                <div className="diag-item">
                  <span className="diag-label">Accepted</span>
                  <span className="diag-value">{diagnostics.acceptedPointCount}</span>
                </div>
                <div className="diag-item">
                  <span className="diag-label">Rejected</span>
                  <span className="diag-value">{diagnostics.rejectedPointCount}</span>
                </div>
                <div className="diag-item">
                  <span className="diag-label">Accuracy</span>
                  <span className="diag-value">
                    {diagnostics.lastAccuracy !== null ? `±${Math.round(diagnostics.lastAccuracy)} m` : 'N/A'}
                  </span>
                </div>
                <div className="diag-item">
                  <span className="diag-label">Fix age</span>
                  <span className="diag-value">{Math.floor(diagnostics.lastRawFixAgeMs / 1000)}s</span>
                </div>
                <div className="diag-item">
                  <span className="diag-label">Last error</span>
                  <span className="diag-value">{diagnostics.lastError || 'None'}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page record-page">
      <header className="page-header">
        <h1 className="page-title">Record</h1>
      </header>
      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={16} /> {error}
        </div>
      )}
      {geoPermission === 'denied' && (
        <div className="card permission-help">
          <div className="alert alert-warn">
            <AlertTriangle size={16} /> Location permission is blocked
          </div>
          <p className="muted" style={{ marginTop: 10 }}>
            Stride needs location access to record your route, distance, pace and elevation.
          </p>
          <ol className="instruction-list">
            <li>Tap the lock or site controls icon next to the address bar.</li>
            <li>Open Site settings or Permissions.</li>
            <li>Set Location to Allow.</li>
            <li>Return to Stride and tap Check again.</li>
          </ol>
          <p className="muted" style={{ marginTop: 10 }}>
            On Android, also check that Location is turned on in your device settings.
          </p>
          <button className="btn btn-secondary btn-block" style={{ marginTop: 12 }} onClick={refreshPermission}>
            <RefreshCw size={16} /> Check again
          </button>
        </div>
      )}
      <div className="card record-shell">
        <MapView points={idlePoint ? [idlePoint] : []} showStartEnd={false} height={240} marker={idlePoint ? { lat: idlePoint.lat, lon: idlePoint.lon } : null} />
        <div className="record-status-row">
          <span className={`gps-chip ${idlePoint ? 'waiting' : ''}`}>
            <span className="dot" /> {idlePoint ? 'Location ready' : 'Waiting for location'}
          </span>
          <span className="muted">
            {idlePoint ? `Accuracy ±${Math.round(idlePoint.accuracy)} m` : 'Allow location access'}
          </span>
        </div>
        {geoPermission === 'granted' && (
          <span className="gps-chip active" style={{ alignSelf: 'flex-start' }}>
            <span className="dot" /> Location permission granted
          </span>
        )}
        <button
          className="start-btn"
          onClick={handleStart}
          disabled={geoPermission === 'denied' || geoPermission === 'unsupported'}
        >
          <Play size={20} /> START RUN
        </button>
        <p className="muted center">Track distance, pace and elevation. Your route is saved on this device.</p>
      </div>
      <div className="card">
        <div className="section-title">How It Works</div>
        <p className="muted" style={{ marginTop: 8 }}>
          GPS recording uses your phone&apos;s location. Keep the app open while you run. Pause to stop the moving clock.
        </p>
      </div>
    </div>
  );
}
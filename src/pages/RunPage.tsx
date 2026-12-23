import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { gps, GPSService, type GPSDiagnostics } from '../services/gps';
import { formatDuration, formatPace } from '../services/stats';
import MapView from '../components/MapView';
import { acquireWakeLock, releaseWakeLock } from '../services/wakelock';
import type { GPSPoint, RunStats } from '../types';

export default function RunPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'stopped'>('idle');
  const [points, setPoints] = useState<GPSPoint[]>([]);
  const [stats, setStats] = useState<RunStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signalLost, setSignalLost] = useState(false);
  const [gpsState, setGpsState] = useState<string>('idle');
  const [diagnostics, setDiagnostics] = useState<GPSDiagnostics | null>(null);

  useEffect(() => {
    const recovered = GPSService.recoverSession();
    if (recovered && recovered.status === 'running' && recovered.points.length > 0) {
      gps.restore(recovered);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPoints([...recovered.points]);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus('paused');
    }
    gps.setOnStatusChange(setStatus);
    gps.setOnPoint((p) => setPoints((prev) => [...prev, p]));
    gps.setOnStatsUpdate(setStats);
    gps.setOnSignalChange(setSignalLost);
    gps.setOnGpsStateChange(setGpsState);
    gps.setOnDiagnosticsChange(setDiagnostics);
    return () => {
      gps.setOnGpsStateChange(() => {});
      gps.setOnDiagnosticsChange(() => {});
      gps.setOnPoint(() => {});
      gps.setOnStatsUpdate(() => {});
      gps.setOnSignalChange(() => {});
    };
  }, []);

  useEffect(() => {
    if (status === 'running') {
      acquireWakeLock().then(() => {}).catch(() => {});
    } else {
      releaseWakeLock();
    }
    const visChange = () => {
      if (status === 'running') acquireWakeLock().then(() => {}).catch(() => {});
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
    try {
      await gps.start();
    } catch (e: any) {
      setError(e?.message || 'Failed to start GPS');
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
      navigate(`/replay/${activity.id}`);
    } catch (e: any) {
      setError(e?.message || 'Failed to stop');
    }
  };

  const isRunning = status === 'running';
  const isPaused = status === 'paused';

  return (
    <div style={{ padding: '1rem', maxWidth: 900, margin: '0 auto' }}>
      <h1>Run Tracker</h1>
      {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        {status === 'idle' && <button onClick={handleStart}>Start Run</button>}
        {isRunning && <button onClick={handlePause}>Pause</button>}
        {isPaused && <button onClick={handleResume}>Resume</button>}
        {(isRunning || isPaused) && <button onClick={handleStop}>Stop</button>}
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <strong>Status:</strong> {status}
      </div>

      {signalLost || diagnostics?.gpsState === 'lost' && (
        <div style={{ marginBottom: '1rem', color: '#dc2626', background: '#fee2e2', padding: '0.5rem 1rem', borderRadius: 6, fontSize: 14 }}>
          GPS signal lost. Trying to recover...
        </div>
      )}
      {diagnostics && (
        <div style={{ marginBottom: '1rem', background: '#e5e7eb', padding: '0.5rem 1rem', borderRadius: 6, fontSize: 12 }}>
          <div style={{ fontSize: 12, color: '#666' }}><strong>GPS State:</strong> {diagnostics.gpsState}</div>
          <div style={{ fontSize: 12, color: '#666' }}><strong>Watcher:</strong> {diagnostics.watcherActive ? 'Active' : 'Inactive'}</div>
          <div style={{ fontSize: 12, color: '#666' }}><strong>Raw callbacks:</strong> {diagnostics.rawCallbackCount}</div>
          <div style={{ fontSize: 12, color: '#666' }}><strong>Accepted:</strong> {diagnostics.acceptedPointCount}</div>
          <div style={{ fontSize: 12, color: '#666' }}><strong>Rejected:</strong> {diagnostics.rejectedPointCount}</div>
          <div style={{ fontSize: 12, color: '#666' }}><strong>Last accuracy:</strong> {diagnostics.lastAccuracy !== null ? diagnostics.lastAccuracy + ' m' : 'N/A'} meters</div>
          <div style={{ fontSize: 12, color: '#666' }}><strong>Fix age:</strong> {diagnostics.lastRawFixAgeMs > 0 ? Math.floor(diagnostics.lastRawFixAgeMs / 1000) + 's' : '0s'} since last raw update</div>
          <div style={{ fontSize: 12, color: '#666' }}><strong>Error:</strong> {diagnostics.lastError || 'None'}</div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', marginBottom: '1rem' }}>
        <Stat label="Distance" value={`${((stats?.distanceMeters ?? 0) / 1000).toFixed(2)} km`} />
        <Stat label="Elapsed" value={formatDuration(stats?.elapsedMs ?? 0)} />
        <Stat label="Moving" value={formatDuration(stats?.movingMs ?? 0)} />
        <Stat label="Speed" value={`${(stats?.currentSpeedKmh ?? 0).toFixed(1)} km/h`} />
        <Stat label="Avg Speed" value={`${(stats?.avgSpeedKmh ?? 0).toFixed(1)} km/h`} />
        <Stat label="Pace" value={`${formatPace(stats?.currentPaceMinPerKm ?? Infinity)} min/km`} />
        <Stat label="Avg Pace" value={`${formatPace(stats?.avgPaceMinPerKm ?? Infinity)} min/km`} />
        <Stat label="Best Pace" value={`${formatPace(stats?.fastestPaceMinPerKm ?? Infinity)} min/km`} />
        <Stat label="Elev Gain" value={`${(stats?.elevationGainM ?? 0).toFixed(0)} m`} />
        <Stat label="Elev Loss" value={`${(stats?.elevationLossM ?? 0).toFixed(0)} m`} />
        <Stat label="Calories" value={`${stats?.calories ?? 0}`} />
        <Stat label="Points" value={`${points.length}`} />
      </div>

      <MapView points={points} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ border: '1px solid #eee', padding: '0.5rem', borderRadius: 6 }}>
      <div style={{ fontSize: 12, color: '#666' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 600 }}>{value}</div>
    </div>
  );
}
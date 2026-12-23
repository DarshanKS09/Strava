import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getActivity, loadProfile } from '../db';
import type { Activity, Profile } from '../types';
import { CHARACTERS } from '../types';
import { formatDuration, formatPace } from '../services/stats';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import ReplayScene from '../components/ReplayScene';

export default function ReplayPage() {
  const { id } = useParams();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [seek, setSeek] = useState({ timeMs: 0, nonce: 0 });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!id) { setLoading(false); return; }
      const [a, p] = await Promise.all([getActivity(id), loadProfile()]);
      if (cancelled) return;
      setActivity(a ?? null);
      setProfile(p ?? null);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [id]);

  const totalMs = useMemo(() => (activity ? Math.max(0, activity.endTime - activity.startTime) : 0), [activity]);

  if (loading) return <div className="page">Loading...</div>;
  if (!activity) return <div className="page">Activity not found. <Link to="/history">Back to History</Link></div>;

  const char = CHARACTERS.find((c) => c.id === profile?.selectedCharacter) ?? CHARACTERS[0];

  const handleRestart = () => {
    setPlaying(false);
    setElapsedMs(0);
    setSeek((s) => ({ timeMs: 0, nonce: s.nonce + 1 }));
  };

  const handleSeek = (timeMs: number) => {
    setElapsedMs(timeMs);
    setSeek((s) => ({ timeMs, nonce: s.nonce + 1 }));
  };

  return (
    <div className="page">
      <h1>Run Replay</h1>
      <p className="muted">
        {new Date(activity.startTime).toLocaleString()} · {(activity.distanceMeters / 1000).toFixed(2)} km · {formatDuration(activity.durationMs)} moving · avg {formatPace(activity.avgPaceMinPerKm)} min/km
      </p>

      {activity.route.length < 2 ? (
        <p className="muted">This run has no GPS points to replay.</p>
      ) : (
        <div className="replay-canvas">
          <Canvas camera={{ position: [0, 70, 110], fov: 50, near: 0.1, far: 2000 }}>
            <ambientLight intensity={0.7} />
            <directionalLight position={[30, 60, 20]} intensity={1.1} />
            <Grid args={[240, 240]} cellSize={10} cellColor="#cbd5e1" sectionColor="#94a3b8" fadeDistance={400} />
            <ReplayScene
              activity={activity}
              character={char}
              speed={speed}
              playing={playing}
              seek={seek}
              onProgress={setElapsedMs}
              onEnded={() => setPlaying(false)}
            />
            <OrbitControls makeDefault target={[0, 0, 0]} />
          </Canvas>
        </div>
      )}

      <div className="replay-controls">
        <button className="btn" onClick={() => setPlaying((p) => !p)} disabled={activity.route.length < 2}>{playing ? 'Pause' : 'Play'}</button>
        <button className="btn" onClick={handleRestart} disabled={activity.route.length < 2}>Restart</button>
        <label>
          Speed{' '}
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 2, 4, 8].map((s) => <option key={s} value={s}>{s}x</option>)}
          </select>
        </label>
        <span>{formatDuration(elapsedMs)} / {formatDuration(totalMs)}</span>
      </div>

      <div className="timeline">
        <input
          type="range"
          min={0}
          max={totalMs}
          step={100}
          value={Math.min(elapsedMs, totalMs)}
          onChange={(e) => handleSeek(Number(e.target.value))}
          disabled={activity.route.length < 2}
        />
        <div className="pause-bar">
          {(activity.pauses ?? []).map((p, i) => {
            const left = ((p.start - activity.startTime) / totalMs) * 100;
            const width = Math.max(0.5, ((p.end - p.start) / totalMs) * 100);
            return <span key={i} style={{ left: `${left}%`, width: `${width}%` }} />;
          })}
        </div>
      </div>

      <div className="stats-grid">
        <Stat label="Distance" value={`${(activity.distanceMeters / 1000).toFixed(2)} km`} />
        <Stat label="Elapsed" value={formatDuration(activity.elapsedMs)} />
        <Stat label="Moving" value={formatDuration(activity.durationMs)} />
        <Stat label="Avg Speed" value={`${activity.avgSpeedKmh.toFixed(1)} km/h`} />
        <Stat label="Max Speed" value={`${activity.maxSpeedKmh.toFixed(1)} km/h`} />
        <Stat label="Avg Pace" value={`${formatPace(activity.avgPaceMinPerKm)} min/km`} />
        <Stat label="Best Pace" value={`${formatPace(activity.bestPaceMinPerKm)} min/km`} />
        <Stat label="Elev Gain" value={`${activity.elevationGainM.toFixed(0)} m`} />
        <Stat label="Elev Loss" value={`${activity.elevationLossM.toFixed(0)} m`} />
        <Stat label="Calories" value={`${activity.calories}`} />
      </div>

      <div style={{ marginTop: '1rem' }}>
        <Link to="/history">Back to History</Link>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}
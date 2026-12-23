import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Pause, Play, RotateCcw } from 'lucide-react';
import { getActivity, loadProfile } from '../db';
import type { Activity, Profile } from '../types';
import { CHARACTERS } from '../types';
import { formatDuration, formatPace } from '../services/stats';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import ReplayScene from '../components/ReplayScene';
import { activityTitle, formatDateLong, paceAtElapsed } from '../utils/activity';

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
      if (!id) {
        setLoading(false);
        return;
      }
      const [a, p] = await Promise.all([getActivity(id), loadProfile()]);
      if (cancelled) return;
      setActivity(a ?? null);
      setProfile(p ?? null);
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

  const currentPace = useMemo(
    () => (activity ? paceAtElapsed(activity, elapsedMs) : Infinity),
    [activity, elapsedMs]
  );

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

  const handleTogglePlay = () => {
    if (!playing && totalMs > 0 && elapsedMs >= totalMs) {
      setElapsedMs(0);
      setSeek((s) => ({ timeMs: 0, nonce: s.nonce + 1 }));
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  };

  return (
    <div className="page replay-page">
      <header className="detail-header">
        <Link to={`/activity/${activity.id}`} className="back-link">
          <ChevronLeft size={18} /> Activity
        </Link>
        <h1 className="page-title">3D Replay</h1>
        <p className="muted">
          {activityTitle(activity.startTime)} · {formatDateLong(activity.startTime)}
        </p>
      </header>

      {activity.route.length < 2 ? (
        <div className="empty-state">
          <div className="empty-title">No GPS points to replay</div>
          <p className="muted">This run did not record enough route points for a 3D replay.</p>
          <Link to={`/activity/${activity.id}`} className="btn btn-secondary">
            Back to Activity
          </Link>
        </div>
      ) : (
        <>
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

          <div className="replay-stats">
            <div>
              <div className="replay-stat-value">{(activity.distanceMeters / 1000).toFixed(2)} km</div>
              <div className="replay-stat-label">Distance</div>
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
          </div>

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
              Speed
              <select
                className="speed-select"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
              >
                {[0.5, 1, 2, 4, 8].map((s) => (
                  <option key={s} value={s}>
                    {s}x
                  </option>
                ))}
              </select>
            </label>
          </div>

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
    </div>
  );
}

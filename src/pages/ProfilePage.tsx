import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadProfile, saveProfile, getActivities } from '../db';
import type { Profile, Activity } from '../types';
import { CHARACTERS } from '../types';
import { formatDuration } from '../services/stats';

const DEFAULT_PROFILE: Profile = {
  id: 'default',
  name: 'Runner',
  weightKg: 70,
  selectedCharacter: 'runner-blue',
  totalDistanceMeters: 0,
  totalRunningMs: 0,
  totalActivities: 0,
};

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const p = (await loadProfile()) ?? { ...DEFAULT_PROFILE };
      const acts = await getActivities();
      const updated: Profile = {
        ...p,
        totalDistanceMeters: acts.reduce((s, a) => s + a.distanceMeters, 0),
        totalRunningMs: acts.reduce((s, a) => s + a.durationMs, 0),
        totalActivities: acts.length,
      };
      await saveProfile(updated);
      setProfile(updated);
      setActivities(acts);
    })();
  }, []);

  if (!profile) {
    return (
      <div className="page">
        <h1>Profile</h1>
        <p className="muted">Loading profile...</p>
      </div>
    );
  }

  const updateProfile = (patch: Partial<Profile>) => {
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const saveInfo = async () => {
    if (!profile) return;
    await saveProfile(profile);
    setSavedMsg('Profile saved.');
    setTimeout(() => setSavedMsg(null), 2000);
  };

  const selectCharacter = async (id: string) => {
    if (!profile) return;
    const updated = { ...profile, selectedCharacter: id };
    setProfile(updated);
    await saveProfile(updated);
  };

  return (
    <div className="page">
      <h1>Profile</h1>

      <div className="card">
        <h2>User Information</h2>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
          <label style={{ width: 80 }}>Name</label>
          <input type="text" value={profile.name} onChange={(e) => updateProfile({ name: e.target.value })} />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
          <label style={{ width: 80 }}>Weight (kg)</label>
          <input type="number" value={profile.weightKg} onChange={(e) => updateProfile({ weightKg: Number(e.target.value) || 70 })} />
        </div>
        <button className="btn" onClick={saveInfo}>Save Profile</button>
        {savedMsg && <span style={{ marginLeft: '0.5rem', color: '#16a34a' }}>{savedMsg}</span>}
      </div>

      <div className="card">
        <h2>Running Stats</h2>
        <div className="stats-grid">
          <Stat label="Total Distance" value={`${(profile.totalDistanceMeters / 1000).toFixed(1)} km`} />
          <Stat label="Total Time" value={formatDuration(profile.totalRunningMs)} />
          <Stat label="Activities" value={`${profile.totalActivities}`} />
        </div>
      </div>

      <div className="card">
        <h2>Running Character</h2>
        <p className="muted">Select the character used in run replays.</p>
        {CHARACTERS.map((c) => (
          <div
            key={c.id}
            className={`char-card ${c.id === profile.selectedCharacter ? 'selected' : ''}`}
            onClick={() => selectCharacter(c.id)}
          >
            <span style={{ width: 24, height: 24, background: c.color, borderRadius: 4, display: 'inline-block' }} />
            <span>{c.name}</span>
            {c.id === profile.selectedCharacter && <span className="badge">Selected</span>}
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Recent Activities</h2>
        {activities.length === 0 && <p className="muted">No activities yet.</p>}
        <ul className="activity-list">
          {activities.slice(0, 10).map((a) => (
            <li key={a.id} className="activity-item">
              <div>
                <div style={{ fontWeight: 600 }}>{new Date(a.startTime).toLocaleString()}</div>
                <div className="muted">
                  {(a.distanceMeters / 1000).toFixed(2)} km · {formatDuration(a.durationMs)}
                </div>
              </div>
              <Link to={`/replay/${a.id}`}>Replay</Link>
            </li>
          ))}
        </ul>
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
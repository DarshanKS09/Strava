import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Route, Trophy } from 'lucide-react';
import { getActivities, saveProfile } from '../db';
import type { Activity, Profile } from '../types';
import { CHARACTERS } from '../types';
import { useProfile } from '../hooks/useProfile';
import { formatDuration, formatPace } from '../services/stats';
import {
  activityTitle,
  aggregate,
  formatDateLong,
  monthlyActivities,
  personalRecords,
  weeklyActivities,
} from '../utils/activity';

export default function ProfilePage() {
  const { profile, setProfile, loading } = useProfile();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [actsLoading, setActsLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftWeight, setDraftWeight] = useState('70');
  const [draftBio, setDraftBio] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getActivities()
      .then((list) => {
        if (cancelled) return;
        setActivities(list);
        setActsLoading(false);
      })
      .catch(() => {
        if (!cancelled) setActsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading || !profile) {
    return (
      <div className="page">
        <div className="loading-row">
          <span className="spinner" /> Loading profile...
        </div>
      </div>
    );
  }

  const totals = aggregate(activities);
  const week = aggregate(weeklyActivities(activities));
  const month = aggregate(monthlyActivities(activities));
  const records = personalRecords(activities);
  const name = profile.name.trim() || 'Runner';
  const initial = name.charAt(0).toUpperCase();
  const recent = activities.slice(0, 5);

  const persist = async (next: Profile, message?: string) => {
    const withTotals: Profile = {
      ...next,
      totalDistanceMeters: totals.distanceMeters,
      totalRunningMs: totals.movingMs,
      totalActivities: totals.count,
    };
    await saveProfile(withTotals);
    setProfile(withTotals);
    if (message) {
      setSavedMsg(message);
      setTimeout(() => setSavedMsg(null), 2000);
    }
  };

  const openEdit = () => {
    setDraftName(profile.name);
    setDraftWeight(String(profile.weightKg));
    setDraftBio(profile.bio ?? '');
    setEditing(true);
  };

  const handleSave = async () => {
    const weight = Number(draftWeight);
    const next: Profile = {
      ...profile,
      name: draftName.trim() || 'Runner',
      weightKg: isFinite(weight) && weight > 0 ? weight : profile.weightKg,
      bio: draftBio.trim(),
    };
    await persist(next, 'Profile saved.');
    setEditing(false);
  };

  const selectCharacter = async (id: string) => {
    await persist({ ...profile, selectedCharacter: id });
  };

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Profile</h1>
      </header>

      <section className="card">
        <div className="profile-head">
          <div className="avatar avatar-lg">{initial}</div>
          <div className="profile-identity">
            <div className="profile-name">{name}</div>
            <div className="profile-bio">{profile.bio ? profile.bio : 'No bio yet.'}</div>
          </div>
          <button className="icon-btn" onClick={openEdit} aria-label="Edit profile" title="Edit profile">
            <Pencil size={18} />
          </button>
        </div>
        {savedMsg && (
          <div className="alert alert-success" style={{ marginTop: 12 }}>
            {savedMsg}
          </div>
        )}
      </section>

      {editing && (
        <section className="card">
          <div className="section-title">Edit Profile</div>
          <div style={{ marginTop: 12 }}>
            <div className="form-field">
              <label htmlFor="profile-name">Name</label>
              <input
                id="profile-name"
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="profile-weight">Weight (kg)</label>
              <input
                id="profile-weight"
                type="number"
                value={draftWeight}
                onChange={(e) => setDraftWeight(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="profile-bio">Bio</label>
              <textarea
                id="profile-bio"
                value={draftBio}
                onChange={(e) => setDraftBio(e.target.value)}
                placeholder="Tell people about your running."
              />
            </div>
            <div className="filter-row">
              <button className="btn btn-primary" onClick={handleSave}>
                Save
              </button>
              <button className="btn btn-ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="card">
        <div className="section-title">Lifetime Stats</div>
        <div className="profile-stats" style={{ marginTop: 12 }}>
          <div>
            <div className="summary-stat-value">{(totals.distanceMeters / 1000).toFixed(1)}</div>
            <div className="summary-stat-label">Total km</div>
          </div>
          <div>
            <div className="summary-stat-value">{totals.count}</div>
            <div className="summary-stat-label">Runs</div>
          </div>
          <div>
            <div className="summary-stat-value">{formatDuration(totals.movingMs)}</div>
            <div className="summary-stat-label">Moving time</div>
          </div>
          <div>
            <div className="summary-stat-value">{Math.round(totals.elevationGainM)}</div>
            <div className="summary-stat-label">Elevation (m)</div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-title">Weekly &amp; Monthly</div>
        <div className="profile-stats" style={{ marginTop: 12 }}>
          <div>
            <div className="summary-stat-value">{(week.distanceMeters / 1000).toFixed(1)}</div>
            <div className="summary-stat-label">This week km</div>
          </div>
          <div>
            <div className="summary-stat-value">{week.count}</div>
            <div className="summary-stat-label">This week runs</div>
          </div>
          <div>
            <div className="summary-stat-value">{(month.distanceMeters / 1000).toFixed(1)}</div>
            <div className="summary-stat-label">This month km</div>
          </div>
          <div>
            <div className="summary-stat-value">{month.count}</div>
            <div className="summary-stat-label">This month runs</div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-title">Personal Records</div>
        {records ? (
          <div className="profile-stats" style={{ marginTop: 12 }}>
            <div>
              <div className="summary-stat-value">{(records.longestDistanceMeters / 1000).toFixed(2)} km</div>
              <div className="summary-stat-label">Longest run</div>
            </div>
            <div>
              <div className="summary-stat-value">{formatDuration(records.longestDurationMs)}</div>
              <div className="summary-stat-label">Longest time</div>
            </div>
            <div>
              <div className="summary-stat-value">{formatPace(records.bestPaceMinPerKm)}</div>
              <div className="summary-stat-label">Best pace /km</div>
            </div>
            <div>
              <div className="summary-stat-value">{Math.round(records.biggestElevationM)} m</div>
              <div className="summary-stat-label">Biggest climb</div>
            </div>
          </div>
        ) : (
          <p className="muted" style={{ marginTop: 8 }}>
            Complete a run to set your first personal record.
          </p>
        )}
      </section>

      <section className="card">
        <div className="section-title">Achievements</div>
        <div className="empty-state" style={{ marginTop: 12, border: 'none', background: 'var(--bg-secondary)' }}>
          <div className="empty-icon">
            <Trophy size={22} />
          </div>
          <div className="empty-title">Coming soon</div>
          <p className="muted">Badges and milestones will appear here in a future update.</p>
        </div>
      </section>

      <section className="card">
        <div className="section-title">3D Replay Avatar</div>
        <p className="muted" style={{ marginTop: 8, marginBottom: 12 }}>
          Choose the character used in 3D replays.
        </p>
        <div className="char-grid">
          {CHARACTERS.map((c) => (
            <button
              key={c.id}
              className={`char-card ${c.id === profile.selectedCharacter ? 'selected' : ''}`}
              onClick={() => selectCharacter(c.id)}
            >
              <span className="char-swatch" style={{ background: c.color }} />
              <span>{c.name}</span>
              {c.id === profile.selectedCharacter && <span className="badge">Selected</span>}
            </button>
          ))}
        </div>
      </section>

      <section className="stack">
        <div className="section-title">Recent Activities</div>
        {actsLoading ? (
          <div className="loading-row">
            <span className="spinner" /> Loading...
          </div>
        ) : recent.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Route size={22} />
            </div>
            <div className="empty-title">No activities yet</div>
            <p className="muted">Your saved runs will appear here.</p>
          </div>
        ) : (
          recent.map((a) => (
            <Link key={a.id} to={`/activity/${a.id}`} className="activity-row">
              <div className="activity-row-main">
                <span className="activity-row-title">{activityTitle(a.startTime)}</span>
                <span className="activity-row-meta">{formatDateLong(a.startTime)}</span>
                <span className="activity-row-stats">
                  <span>{(a.distanceMeters / 1000).toFixed(2)} km</span>
                  <span>{formatDuration(a.durationMs)}</span>
                </span>
              </div>
            </Link>
          ))
        )}
      </section>
    </div>
  );
}

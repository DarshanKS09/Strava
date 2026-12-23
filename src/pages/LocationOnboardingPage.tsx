import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, LogOut, MapPin, RefreshCw } from 'lucide-react';
import { gps } from '../services/gps';
import { useAuth } from '../auth/AuthContext';
import { markLocationOnboardingComplete } from '../auth/onboarding';

type Phase = 'idle' | 'requesting' | 'waiting' | 'granted' | 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export default function LocationOnboardingPage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [phase, setPhase] = useState<Phase>('idle');
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const busy = phase === 'requesting' || phase === 'waiting';

  const handleEnable = async () => {
    setAccuracy(null);
    setPhase('requesting');
    try {
      const permission = await gps.getPermissionState();
      if (permission === 'denied') {
        setPhase('denied');
        return;
      }
      if (permission === 'granted') setPhase('waiting');
      else setPhase('requesting');

      const result = await gps.probeLocation(15000);
      if (result.ok) {
        setAccuracy(result.accuracy ?? null);
        setPhase('granted');
        if (user) markLocationOnboardingComplete(user.id);
        window.setTimeout(() => navigate('/', { replace: true }), 600);
        return;
      }
      if (result.code === 1) setPhase('denied');
      else if (result.code === 2) setPhase('unavailable');
      else if (result.code === 3) setPhase('timeout');
      else setPhase('unsupported');
    } catch {
      setPhase('unavailable');
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
      navigate('/login', { replace: true });
    }
  };

  return (
    <div className="onboarding-page">
      <div className="onboarding-card">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="onboarding-icon">
            <MapPin size={28} />
          </div>
          <h1 className="onboarding-title">Enable location access</h1>
          <p className="onboarding-desc">
            Your location allows us to accurately record your running route, distance, pace, speed and elevation.
          </p>

          {phase === 'requesting' && (
            <div className="onboarding-status">
              <span className="spinner" /> Waiting for location permission...
            </div>
          )}
          {phase === 'waiting' && (
            <div className="onboarding-status">
              <span className="spinner" /> Acquiring GPS signal... Keep the device in an open area.
            </div>
          )}
          {phase === 'timeout' && (
            <div className="onboarding-status">
              <span className="spinner" /> Still waiting for a GPS signal. Keep the device in an open area.
            </div>
          )}
          {phase === 'granted' && (
            <div className="alert alert-success">
              <Check size={16} /> Location access enabled
              {accuracy !== null ? ` (accuracy ±${Math.round(accuracy)} m)` : ''}. Opening your dashboard...
            </div>
          )}
          {phase === 'denied' && (
            <div className="alert alert-error" role="alert">
              <AlertTriangle size={16} /> Location permission was denied. Stride needs location access to record runs.
            </div>
          )}
          {phase === 'unavailable' && (
            <div className="alert alert-warn" role="alert">
              <AlertTriangle size={16} /> Location is not available right now. Check that location services are turned on and try again.
            </div>
          )}
          {phase === 'unsupported' && (
            <div className="alert alert-error" role="alert">
              <AlertTriangle size={16} /> This browser does not support location access.
            </div>
          )}

          {phase !== 'granted' && (
            <button className="start-btn" onClick={handleEnable} disabled={busy}>
              {busy ? (
                <>
                  <span className="spinner spinner-light" /> Waiting for location...
                </>
              ) : phase === 'idle' ? (
                'Enable location'
              ) : (
                <>
                  <RefreshCw size={18} /> Retry
                </>
              )}
            </button>
          )}

          {phase === 'denied' && (
            <div className="card" style={{ background: 'var(--bg-secondary)', boxShadow: 'none' }}>
              <div className="section-title">Enable location in Chrome</div>
              <ol className="instruction-list">
                <li>Tap the lock or site controls icon next to the address bar.</li>
                <li>Open Site settings or Permissions.</li>
                <li>Set Location to Allow.</li>
                <li>Return to Stride and tap Retry.</li>
              </ol>
              <p className="muted" style={{ marginTop: 10 }}>
                On Android, also check that Location is turned on in your device settings.
              </p>
            </div>
          )}

          {phase === 'timeout' && (
            <p className="muted">
              Permission is not marked as complete until a location fix is found. Move to an open area and tap Retry.
            </p>
          )}
        </div>

        <button className="btn btn-ghost" onClick={handleSignOut} disabled={signingOut}>
          <LogOut size={16} /> {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </div>
    </div>
  );
}

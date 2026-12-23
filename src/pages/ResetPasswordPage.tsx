import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, EyeOff, Lock } from 'lucide-react';
import AuthShell from '../components/AuthShell';
import { useAuth } from '../auth/AuthContext';

export default function ResetPasswordPage() {
  const { user, loading: authLoading, updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must include at least one letter and one number.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const result = await updatePassword(password);
      if (result.error) {
        setError(result.error);
        return;
      }
      setDone(true);
    } catch {
      setError('Could not update your password. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="app-loading">
        <span className="spinner" /> Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthShell title="Reset link is invalid" subtitle="This link may be expired or already used.">
        <div className="alert alert-warn">
          Request a new password reset email to continue.
        </div>
        <Link to="/forgot-password" className="btn btn-primary btn-block">
          Request a new link
        </Link>
        <div className="auth-links">
          <Link to="/login">Back to login</Link>
        </div>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell title="Password updated" subtitle="Your new password is ready to use.">
        <div className="finish-check">
          <Check size={26} />
        </div>
        <Link to="/" className="btn btn-primary btn-block">
          Continue to Stride
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Enter and confirm your new password.">
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="new-password">New password</label>
          <div className="input-wrap">
            <Lock size={17} />
            <input
              id="new-password"
              className="has-toggle"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="confirm-password">Confirm new password</label>
          <div className="input-wrap">
            <Lock size={17} />
            <input
              id="confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat your new password"
            />
          </div>
        </div>
        <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
          {loading ? (
            <>
              <span className="spinner spinner-light" /> Updating...
            </>
          ) : (
            'Update password'
          )}
        </button>
      </form>
    </AuthShell>
  );
}

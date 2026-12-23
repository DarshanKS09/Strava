import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Mail } from 'lucide-react';
import AuthShell from '../components/AuthShell';
import { useAuth } from '../auth/AuthContext';

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const result = await resetPassword(email);
      if (result.error) {
        setError(result.error);
        return;
      }
      setSentTo(email.trim());
    } catch {
      setError('Could not send the reset email. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset password" subtitle="We will email you a link to choose a new password.">
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {sentTo ? (
        <>
          <div className="alert alert-success">
            If an account exists for <strong>{sentTo}</strong>, a password reset link is on its way. Check your inbox and spam folder.
          </div>
          <div className="auth-links">
            <Link to="/login" className="btn btn-primary btn-block">
              Back to login
            </Link>
          </div>
        </>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="reset-email">Email</label>
            <div className="input-wrap">
              <Mail size={17} />
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
          </div>
          <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner spinner-light" /> Sending...
              </>
            ) : (
              'Send reset link'
            )}
          </button>
        </form>
      )}
      <div className="auth-links">
        <Link to="/login" className="back-link" style={{ margin: 0 }}>
          <ChevronLeft size={16} /> Back to login
        </Link>
      </div>
    </AuthShell>
  );
}

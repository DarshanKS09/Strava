import { Link } from 'react-router-dom';
import { Activity, MapPin, Play } from 'lucide-react';

export default function WelcomePage() {
  return (
    <div className="welcome-page">
      <div className="welcome-container">
        <div className="welcome-hero">
          <div className="welcome-logo">
            <Activity size={28} />
          </div>
          <h1>Run further with Stride.</h1>
          <p>Track your route, pace, distance and elevation. Replay any run in 3D.</p>
        </div>

        <div className="welcome-features">
          <div className="welcome-feature">
            <span className="welcome-feature-icon">
              <MapPin size={19} />
            </span>
            <div>
              <div className="welcome-feature-title">GPS route tracking</div>
              <div className="welcome-feature-desc">Distance, pace and elevation in real time.</div>
            </div>
          </div>
          <div className="welcome-feature">
            <span className="welcome-feature-icon">
              <Activity size={19} />
            </span>
            <div>
              <div className="welcome-feature-title">Your run history</div>
              <div className="welcome-feature-desc">Weekly totals, personal records and saved routes.</div>
            </div>
          </div>
          <div className="welcome-feature">
            <span className="welcome-feature-icon">
              <Play size={19} />
            </span>
            <div>
              <div className="welcome-feature-title">3D run replay</div>
              <div className="welcome-feature-desc">Watch your route come to life from any angle.</div>
            </div>
          </div>
        </div>

        <div className="welcome-actions">
          <Link to="/register" className="btn btn-primary btn-block">
            Create account
          </Link>
          <Link to="/login" className="btn btn-secondary btn-block">
            Log in
          </Link>
        </div>
      </div>
    </div>
  );
}

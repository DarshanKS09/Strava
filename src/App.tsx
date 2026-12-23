import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import './index.css';
import './App.css';
import BottomNav from './components/BottomNav';
import HomePage from './pages/HomePage';
import ExplorePage from './pages/ExplorePage';
import RunPage from './pages/RunPage';
import HistoryPage from './pages/HistoryPage';
import ProfilePage from './pages/ProfilePage';
import ActivityDetailPage from './pages/ActivityDetailPage';
import ReplayPage from './pages/ReplayPage';
import WelcomePage from './pages/WelcomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import LocationOnboardingPage from './pages/LocationOnboardingPage';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { isLocationOnboardingComplete } from './auth/onboarding';
import { supabaseConfig } from './lib/supabase';

function AppLoading() {
  return (
    <div className="app-loading">
      <span className="spinner" /> Loading Stride...
    </div>
  );
}

function ConfigMissingScreen() {
  return (
    <div className="config-page">
      <div className="config-card card">
        <div className="onboarding-icon">
          <AlertTriangle size={26} />
        </div>
        <h1 className="onboarding-title">Authentication is not configured</h1>
        <p className="muted">
          Stride uses Supabase Authentication. Create a Supabase project, then add these variables to{' '}
          <code>.env.local</code> in the project root and restart the dev server:
        </p>
        <ul className="code-list">
          {supabaseConfig.missingVars.map((name) => (
            <li key={name}>
              <code>{name}</code>
            </li>
          ))}
        </ul>
        <p className="muted">
          Find the values in Supabase under Project Settings, API: the Project URL and the anon public
          key. Enable the Email provider under Authentication, Providers. Never add a service-role key
          to frontend code.
        </p>
        <p className="muted">
          Copy <code>.env.example</code> to <code>.env.local</code> to start.
        </p>
      </div>
    </div>
  );
}

function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <main className="app-main">{children}</main>
      <BottomNav />
    </div>
  );
}

function RootRoute() {
  const { user } = useAuth();
  if (!user) return <WelcomePage />;
  if (!isLocationOnboardingComplete(user.id)) {
    return <Navigate to="/onboarding/location" replace />;
  }
  return (
    <AppLayout>
      <HomePage />
    </AppLayout>
  );
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RequireOnboarding({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!isLocationOnboardingComplete(user.id)) {
    return <Navigate to="/onboarding/location" replace />;
  }
  return <>{children}</>;
}

function OnboardingRoute() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (isLocationOnboardingComplete(user.id)) return <Navigate to="/" replace />;
  return <LocationOnboardingPage />;
}

function ProtectedPage({ children }: { children: ReactNode }) {
  return (
    <RequireOnboarding>
      <AppLayout>{children}</AppLayout>
    </RequireOnboarding>
  );
}

function AppRoutes() {
  const { configured, loading } = useAuth();
  if (!configured) return <ConfigMissingScreen />;
  if (loading) return <AppLoading />;

  return (
    <Routes>
      <Route path="/" element={<RootRoute />} />
      <Route path="/welcome" element={<PublicOnly><WelcomePage /></PublicOnly>} />
      <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><RegisterPage /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/onboarding/location" element={<OnboardingRoute />} />
      <Route path="/explore" element={<ProtectedPage><ExplorePage /></ProtectedPage>} />
      <Route path="/record" element={<ProtectedPage><RunPage /></ProtectedPage>} />
      <Route path="/activities" element={<ProtectedPage><HistoryPage /></ProtectedPage>} />
      <Route path="/history" element={<Navigate to="/activities" replace />} />
      <Route path="/profile" element={<ProtectedPage><ProfilePage /></ProtectedPage>} />
      <Route path="/activity/:id" element={<ProtectedPage><ActivityDetailPage /></ProtectedPage>} />
      <Route path="/replay/:id" element={<ProtectedPage><ReplayPage /></ProtectedPage>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

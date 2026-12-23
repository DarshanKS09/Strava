import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import './App.css';
import './index.css';
import RunPage from './pages/RunPage';
import HistoryPage from './pages/HistoryPage';
import ReplayPage from './pages/ReplayPage';
import ProfilePage from './pages/ProfilePage';

function Nav() {
  return (
    <nav className="nav">
      <Link to="/">Run</Link>
      <Link to="/history">History</Link>
      <Link to="/profile">Profile</Link>
    </nav>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Nav />
      <Routes>
        <Route path="/" element={<RunPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/replay/:id" element={<ReplayPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Routes>
    </BrowserRouter>
  );
}
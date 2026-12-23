import { useRef, useState, type FormEvent } from 'react';
import { LocateFixed, Search } from 'lucide-react';
import MapView, { type MapHandle } from '../components/MapView';

export default function ExplorePage() {
  const mapRef = useRef<MapHandle | null>(null);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [marker, setMarker] = useState<{ lat: number; lon: number } | null>(null);
  const [resultLabel, setResultLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    setError(null);
    if (!q) {
      setError('Enter a place or address to search.');
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) throw new Error('Search failed');
      const data: { lat: string; lon: string; display_name: string }[] = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        setError('No place found. Try another search.');
        setResultLabel(null);
        return;
      }
      const first = data[0];
      const lat = Number(first.lat);
      const lon = Number(first.lon);
      const position = { lat, lon };
      setMarker(position);
      setResultLabel(first.display_name);
      mapRef.current?.flyTo(lat, lon, 14);
    } catch {
      setError('Search is unavailable right now. Check your connection and try again.');
    } finally {
      setSearching(false);
    }
  };

  const handleLocate = () => {
    setError(null);
    if (!('geolocation' in navigator)) {
      setError('Location is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const position = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setMarker(position);
        setResultLabel('Your current location');
        mapRef.current?.flyTo(position.lat, position.lon, 15);
      },
      () => setError('Could not get your location. Allow location access and try again.'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
  };

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Explore</h1>
      </header>

      <form className="search-row" onSubmit={handleSearch}>
        <div className="search-input-wrap">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for a place"
            aria-label="Search for a place"
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={searching}>
          {searching ? '...' : 'Search'}
        </button>
      </form>

      {error && <div className="alert alert-warn">{error}</div>}
      {resultLabel && <p className="muted result-label">{resultLabel}</p>}

      <div className="explore-map-wrap">
        <MapView ref={mapRef} points={[]} marker={marker} height={380} />
        <button
          className="map-overlay-btn"
          onClick={handleLocate}
          aria-label="Show my current location"
          title="Show my current location"
        >
          <LocateFixed size={20} />
        </button>
      </div>

      <section className="card">
        <div className="section-title">Nearby Routes</div>
        <p className="muted" style={{ marginTop: 8 }}>
          Route discovery is not available yet. Community routes and nearby running spots will appear here in a future
          update.
        </p>
      </section>
    </div>
  );
}

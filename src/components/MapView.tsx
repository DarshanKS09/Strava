import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { GPSPoint } from '../types';

interface Props {
  points: GPSPoint[];
  height?: number;
}

export default function MapView({ points, height = 400 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const startRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true }).setView([0, 0], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      polylineRef.current = null;
      markerRef.current = null;
      startRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const latlngs = points.map((p) => [p.lat, p.lon] as [number, number]);
    if (polylineRef.current) polylineRef.current.setLatLngs(latlngs);
    else if (latlngs.length > 0) polylineRef.current = L.polyline(latlngs, { color: '#2563eb', weight: 4 }).addTo(map);

    if (latlngs.length > 0) {
      const first = latlngs[0];
      const last = latlngs[latlngs.length - 1];
      if (!startRef.current) startRef.current = L.circleMarker(first, { radius: 6, color: '#16a34a', fillColor: '#16a34a', fillOpacity: 1 }).addTo(map);
      if (markerRef.current) markerRef.current.setLatLng(last);
      else markerRef.current = L.circleMarker(last, { radius: 7, color: '#1d4ed8', fillColor: '#2563eb', fillOpacity: 1 }).addTo(map);

      const bounds = L.latLngBounds(latlngs);
      if (latlngs.length === 1 || !map.getBounds().contains(L.latLng(last[0], last[1]))) {
        map.fitBounds(bounds.pad(0.2), { maxZoom: 17 });
      }
    }
  }, [points]);

  return <div ref={containerRef} style={{ height, width: '100%', borderRadius: 8, border: '1px solid #ddd' }} />;
}
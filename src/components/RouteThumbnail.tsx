import type { GPSPoint } from '../types';

interface Props {
  points: GPSPoint[];
  height?: number;
  color?: string;
}

export default function RouteThumbnail({ points, height = 110, color = '#FC4C02' }: Props) {
  if (points.length < 2) {
    return <div className="route-thumb route-thumb-empty" style={{ height }} />;
  }

  const W = 200;
  const H = 120;
  const pad = 14;

  const step = Math.max(1, Math.ceil(points.length / 160));
  const sampled: GPSPoint[] = [];
  for (let i = 0; i < points.length; i += step) sampled.push(points[i]);
  if (sampled[sampled.length - 1] !== points[points.length - 1]) sampled.push(points[points.length - 1]);

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const p of sampled) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }

  const spanX = Math.max(maxLon - minLon, 1e-6);
  const spanY = Math.max(maxLat - minLat, 1e-6);
  const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const drawW = spanX * scale;
  const drawH = spanY * scale;
  const offX = (W - drawW) / 2;
  const offY = (H - drawH) / 2;

  const coords = sampled.map((p) => ({
    x: offX + (p.lon - minLon) * scale,
    y: offY + (maxLat - p.lat) * scale,
  }));
  const path = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const start = coords[0];
  const end = coords[coords.length - 1];

  return (
    <div className="route-thumb" style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Route map preview">
        <path d={path} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={start.x} cy={start.y} r={5} fill="#16834A" stroke="#fff" strokeWidth={2} />
        <circle cx={end.x} cy={end.y} r={6} fill={color} stroke="#fff" strokeWidth={2} />
      </svg>
    </div>
  );
}

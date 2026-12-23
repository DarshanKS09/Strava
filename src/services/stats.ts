// Stats and GPS helpers.

import type { GPSPoint, PauseInterval } from '../types';

const R = 6371000; // Earth radius in metres

// --- GPS point filtering ---

export interface FilterOptions {
  maxAccuracy?: number;
  maxSpeed?: number;
  maxGapSec?: number;
}

export interface FilterResult {
  point: GPSPoint;
  reanchor: boolean;
}

export function filterPoint(point: GPSPoint, lastAccepted: GPSPoint | null, opts: FilterOptions = {}): FilterResult | null {
  const { maxAccuracy = 40, maxSpeed = 15, maxGapSec = 15 } = opts;
  if (!isFinite(point.lat) || !isFinite(point.lon)) return null;
  if (!isFinite(point.accuracy) || point.accuracy < 0 || point.accuracy > maxAccuracy) return null;
  if (point.alt !== null && !isFinite(point.alt)) return null;

  if (lastAccepted) {
    const dt = (point.timestamp - lastAccepted.timestamp) / 1000;
    if (dt <= 0) return null;
    const dist = haversineMeters(lastAccepted, point);
    const speed = dist / dt;

    if (dt > maxGapSec && speed > maxSpeed) {
      // Long gap with an implausibly fast jump: re-anchor without counting distance.
      return { point: { ...point, reanchor: true }, reanchor: true };
    }
    if (speed > maxSpeed) return null;
    if (dist < 1 && dt < 2) return null; // jitter
  }
  return { point, reanchor: false };
}

// --- Haversine distance ---

export function haversineMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// --- Distance between two GPS points (reanchor-safe) ---

export function segmentDistance(a: GPSPoint, b: GPSPoint): number {
  if (b.reanchor) return 0;
  return haversineMeters(a, b);
}

export function totalDistanceMeters(route: GPSPoint[]): number {
  let d = 0;
  for (let i = 1; i < route.length; i++) d += segmentDistance(route[i - 1], route[i]);
  return d;
}

// --- Current speed (smoothed over last N seconds) ---

export function currentSpeedMps(points: GPSPoint[], nowMs: number, windowSec = 5, staleSec = 5): number {
  if (points.length < 2) return 0;
  const last = points[points.length - 1];
  if (nowMs - last.timestamp > staleSec * 1000) return 0;
  // Find the earliest point still within the window
  let i = points.length - 1;
  while (i > 0 && last.timestamp - points[i - 1].timestamp <= windowSec * 1000) i--;
  if (i === points.length - 1) return 0; // only one point in window
  const dt = (last.timestamp - points[i].timestamp) / 1000;
  if (dt <= 0) return 0;
  let d = 0;
  for (let k = i + 1; k < points.length; k++) d += segmentDistance(points[k - 1], points[k]);
  return d / dt;
}

// --- Best (maximum) speed over a sliding window ---

export function bestSpeedMps(points: GPSPoint[], windowSec = 10): number {
  if (points.length < 2) return 0;
  let best = 0;
  let j = 0;
  for (let i = 0; i < points.length - 1; i++) {
    if (j < i + 1) j = i + 1;
    while (j + 1 < points.length && points[j + 1].timestamp - points[i].timestamp <= windowSec * 1000) j++;
    const dt = (points[j].timestamp - points[i].timestamp) / 1000;
    if (dt <= 0) continue;
    let d = 0;
    for (let k = i + 1; k <= j; k++) d += segmentDistance(points[k - 1], points[k]);
    const s = d / dt;
    if (s > best) best = s;
  }
  return best;
}

// --- Pace ---

export function speedToPace(speedKmh: number): number {
  if (speedKmh <= 0) return Infinity;
  return 60 / speedKmh;
}

export function formatPace(minPerKm: number): string {
  if (!isFinite(minPerKm) || minPerKm <= 0) return '--:--';
  const m = Math.floor(minPerKm);
  const s = Math.round((minPerKm - m) * 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// --- Elevation gain/loss (smoothed, 2-metre threshold) ---

export function elevationChanges(route: GPSPoint[]): { gain: number; loss: number } {
  const alts: number[] = [];
  for (const p of route) if (p.alt !== null && isFinite(p.alt)) alts.push(p.alt);
  if (alts.length < 2) return { gain: 0, loss: 0 };

  // 3-point moving average
  const smoothed: number[] = [];
  for (let i = 0; i < alts.length; i++) {
    const a = alts[Math.max(0, i - 1)];
    const b = alts[i];
    const c = alts[Math.min(alts.length - 1, i + 1)];
    smoothed.push((a + b + c) / 3);
  }

  let gain = 0, loss = 0;
  let ref = smoothed[0];
  const threshold = 2; // metres

  for (let i = 1; i < smoothed.length; i++) {
    const d = smoothed[i] - ref;
    if (d >= threshold) { gain += d; ref = smoothed[i]; }
    else if (d <= -threshold) { loss += -d; ref = smoothed[i]; }
  }
  return { gain, loss };
}

// --- Calories estimate: MET-based ---

export function estimateCalories(distanceMeters: number, durationMs: number, weightKg: number): number {
  const hours = durationMs / (1000 * 60 * 60);
  if (hours <= 0) return 0;
  const speedKmh = (distanceMeters / 1000) / hours;
  let met = 9.8;
  if (speedKmh < 8) met = 8.3;
  else if (speedKmh > 12) met = 11.5;
  return Math.round(met * weightKg * hours);
}

// --- Formatting helpers ---

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

// --- Summarize a run from points + pauses ---

export interface RunSummary {
  distanceMeters: number;
  elapsedMs: number; // wall time including pauses
  movingMs: number; // time while moving
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  avgPaceMinPerKm: number;
  bestPaceMinPerKm: number;
  elevationGainM: number;
  elevationLossM: number;
  calories: number;
}

export function pausedMsBetween(pauses: PauseInterval[], startMs: number, endMs: number): number {
  let total = 0;
  for (const p of pauses) {
    const s = Math.max(p.start, startMs);
    const e = Math.min(p.end, endMs);
    if (e > s) total += e - s;
  }
  return total;
}

export function summarizeRun(points: GPSPoint[], pauses: PauseInterval[], startTime: number, endTime: number, weightKg: number): RunSummary {
  const elapsedMs = Math.max(0, endTime - startTime);
  const pausedMs = pausedMsBetween(pauses, startTime, endTime);
  const movingMs = Math.max(0, elapsedMs - pausedMs);
  const distanceMeters = totalDistanceMeters(points);
  const avgSpeedKmh = movingMs > 0 ? (distanceMeters / (movingMs / 1000)) * 3.6 : 0;
  const maxSpeedKmh = bestSpeedMps(points) * 3.6;
  const { gain, loss } = elevationChanges(points);
  return {
    distanceMeters,
    elapsedMs,
    movingMs,
    avgSpeedKmh,
    maxSpeedKmh,
    avgPaceMinPerKm: speedToPace(avgSpeedKmh),
    bestPaceMinPerKm: speedToPace(maxSpeedKmh),
    elevationGainM: gain,
    elevationLossM: loss,
    calories: estimateCalories(distanceMeters, movingMs, weightKg),
  };
}
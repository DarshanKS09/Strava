// Helpers for activity display, summaries, records and replay pace.

import type { Activity } from '../types';
import { haversineMeters } from '../services/stats';

export function activityTitle(startTime: number): string {
  const h = new Date(startTime).getHours();
  if (h < 5) return 'Night Run';
  if (h < 12) return 'Morning Run';
  if (h < 17) return 'Afternoon Run';
  if (h < 21) return 'Evening Run';
  return 'Night Run';
}

export function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function formatDateLong(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function dateGroupLabel(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, now)) return 'Today';
  if (isSameDay(d, yesterday)) return 'Yesterday';
  return formatDateLong(ts);
}

export function startOfWeekMs(date: Date): number {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day + 6) % 7; // week starts on Monday
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - diff);
  return d.getTime();
}

export function weeklyActivities(activities: Activity[]): Activity[] {
  const weekStart = startOfWeekMs(new Date());
  return activities.filter((a) => a.startTime >= weekStart);
}

export function monthlyActivities(activities: Activity[]): Activity[] {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return activities.filter((a) => a.startTime >= monthStart);
}

export interface AggregateStats {
  distanceMeters: number;
  movingMs: number;
  elevationGainM: number;
  count: number;
}

export function aggregate(activities: Activity[]): AggregateStats {
  return activities.reduce<AggregateStats>(
    (acc, a) => ({
      distanceMeters: acc.distanceMeters + a.distanceMeters,
      movingMs: acc.movingMs + a.durationMs,
      elevationGainM: acc.elevationGainM + a.elevationGainM,
      count: acc.count + 1,
    }),
    { distanceMeters: 0, movingMs: 0, elevationGainM: 0, count: 0 }
  );
}

export function groupActivitiesByDay(activities: Activity[]): { key: string; label: string; items: Activity[] }[] {
  const groups: { key: string; label: string; items: Activity[] }[] = [];
  const index = new Map<string, number>();
  for (const a of activities) {
    const d = new Date(a.startTime);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const existing = index.get(key);
    if (existing === undefined) {
      index.set(key, groups.length);
      groups.push({ key, label: dateGroupLabel(a.startTime), items: [a] });
    } else {
      groups[existing].items.push(a);
    }
  }
  return groups;
}

export interface PersonalRecords {
  longestDistanceMeters: number;
  longestDurationMs: number;
  bestPaceMinPerKm: number;
  biggestElevationM: number;
}

export function personalRecords(activities: Activity[]): PersonalRecords | null {
  if (activities.length === 0) return null;
  let longestDistanceMeters = 0;
  let longestDurationMs = 0;
  let biggestElevationM = 0;
  let bestPaceMinPerKm = Infinity;
  for (const a of activities) {
    if (a.distanceMeters > longestDistanceMeters) longestDistanceMeters = a.distanceMeters;
    if (a.durationMs > longestDurationMs) longestDurationMs = a.durationMs;
    if (a.elevationGainM > biggestElevationM) biggestElevationM = a.elevationGainM;
    if (isFinite(a.bestPaceMinPerKm) && a.bestPaceMinPerKm > 0 && a.bestPaceMinPerKm < bestPaceMinPerKm) {
      bestPaceMinPerKm = a.bestPaceMinPerKm;
    }
  }
  return { longestDistanceMeters, longestDurationMs, bestPaceMinPerKm, biggestElevationM };
}

export function paceAtElapsed(activity: Activity, elapsedMs: number): number {
  const route = activity.route;
  if (route.length < 2) return Infinity;
  const target = activity.startTime + elapsedMs;
  const pauses = activity.pauses ?? [];
  for (const p of pauses) {
    if (target >= p.start && target <= p.end) return Infinity;
  }
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i];
    const b = route[i + 1];
    if (target >= a.timestamp && target <= b.timestamp) {
      if (b.reanchor) return Infinity;
      const dt = (b.timestamp - a.timestamp) / 1000;
      if (dt <= 0) return Infinity;
      const dist = haversineMeters(a, b);
      if (dist < 0.5) return Infinity;
      const speedKmh = (dist / dt) * 3.6;
      return speedKmh > 0 ? 60 / speedKmh : Infinity;
    }
  }
  return Infinity;
}

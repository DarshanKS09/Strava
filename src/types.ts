// Shared types for the running platform.

export interface GPSPoint {
  lat: number;
  lon: number;
  alt: number | null;
  accuracy: number;
  timestamp: number; // epoch ms
  reanchor?: boolean; // set to true when a point replaces a large GPS gap
}

export interface PauseInterval {
  start: number; // epoch ms absolute
  end: number;   // epoch ms absolute
}

export interface RunStats {
  distanceMeters: number;
  elapsedMs: number; // wall time including pauses
  movingMs: number; // time while moving
  currentSpeedKmh: number; // smoothed
  avgSpeedKmh: number;
  currentPaceMinPerKm: number; // smoothed
  avgPaceMinPerKm: number;
  fastestPaceMinPerKm: number; // best (lowest) pace
  elevationGainM: number;
  elevationLossM: number;
  calories: number;
}

export type RunStatus = 'idle' | 'running' | 'paused' | 'stopped';

export interface Activity {
  id: string;
  // Owner ID is stamped by saveActivity; optional here because GPS creates the object before persistence.
  userId?: string;
  startTime: number;
  endTime: number;
  distanceMeters: number;
  durationMs: number; // moving time
  elapsedMs: number; // wall time
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  avgPaceMinPerKm: number;
  bestPaceMinPerKm: number;
  elevationGainM: number;
  elevationLossM: number;
  calories: number;
  route: GPSPoint[];
  pauses?: PauseInterval[];
}

export interface Profile {
  id: string;
  userId?: string;
  name: string;
  email?: string;
  weightKg: number;
  selectedCharacter: string;
  bio?: string;
  totalDistanceMeters: number;
  totalRunningMs: number;
  totalActivities: number;
}

export interface CharacterOption {
  id: string;
  name: string;
  color: string; // primary color
  accent: string;
}

export const CHARACTERS: CharacterOption[] = [
  { id: 'runner-blue', name: 'Blue Runner', color: '#2563eb', accent: '#93c5fd' },
  { id: 'runner-red', name: 'Red Runner', color: '#dc2626', accent: '#fca5a5' },
  { id: 'runner-green', name: 'Green Runner', color: '#16a34a', accent: '#86efac' },
  { id: 'runner-orange', name: 'Orange Runner', color: '#ea580c', accent: '#fdba74' },
];

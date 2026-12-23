// GPS tracking service for the running platform.

import type { GPSPoint, RunStatus, Activity, RunStats, PauseInterval } from '../types';
import { filterPoint, currentSpeedMps, speedToPace, summarizeRun } from './stats';
import { saveActivity } from '../db';

// Re-export a local session type instead of a separate file.
export interface GPSSession {
  startTime: number;
  points: GPSPoint[];
  pauses: PauseInterval[];
  pauseStart: number;
  status: RunStatus;
  weightKg: number;
}

const SESSION_KEY = 'activeRun';

export class GPSService {
  private watchId: number | null = null;
  private lastPoint: GPSPoint | null = null;
  private status: RunStatus = 'idle';
  private startTime: number = 0;
  private pauses: PauseInterval[] = [];
  private pauseStart: number = 0;
  private recordedPoints: GPSPoint[] = [];
  private weightKg: number = 70;
  private lastFixAt: number = 0;
  private signalLost: boolean = false;
  private tickTimer: number | null = null;
  private nextPointReanchor: boolean = false;

  private onPoint?: (point: GPSPoint) => void;
  private onStatusChange?: (status: RunStatus) => void;
  private onStatsUpdate?: (stats: RunStats) => void;
  private onSignalChange?: (lost: boolean) => void;
  private onError?: (message: string) => void;

  private readonly MAX_ACCURACY = 40;
  private readonly MAX_SPEED = 15;
  private readonly MAX_GAP_SEC = 15;
  private readonly SIGNAL_LOST_MS = 10000;

  setOnPoint(cb: (point: GPSPoint) => void) { this.onPoint = cb; }
  setOnStatusChange(cb: (status: RunStatus) => void) { this.onStatusChange = cb; }
  setOnStatsUpdate(cb: (stats: RunStats) => void) { this.onStatsUpdate = cb; }
  setOnSignalChange(cb: (lost: boolean) => void) { this.onSignalChange = cb; }
  setOnError(cb: (message: string) => void) { this.onError = cb; }

  getStatus(): RunStatus { return this.status; }
  getRecordedPoints(): GPSPoint[] { return [...this.recordedPoints]; }
  getStartTime(): number { return this.startTime; }
  getPauses(): PauseInterval[] { return [...this.pauses]; }
  isSignalLost(): boolean { return this.signalLost; }
  setWeight(kg: number) { if (isFinite(kg) && kg > 0) this.weightKg = kg; }

  async start(): Promise<void> {
    if (this.status !== 'idle') return;
    if (!('geolocation' in navigator)) {
      throw new Error('Geolocation is not supported by this browser.');
    }
    if (navigator.permissions) {
      try {
        const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        if (perm.state === 'denied') {
          throw new Error('Location permission is denied. Allow location access in your browser settings.');
        }
      } catch (e) {
        if (e instanceof Error && e.message.startsWith('Location permission')) throw e;
      }
    }

    this.reset();
    this.startTime = Date.now();
    this.lastFixAt = this.startTime;
    this.status = 'running';
    this.startWatch();
    this.startTick();
    this.onStatusChange?.(this.status);
    this.emitStats();
    this.persistSession();
  }

  pause(): void {
    if (this.status !== 'running') return;
    this.status = 'paused';
    this.pauseStart = Date.now();
    this.stopWatch();
    this.onStatusChange?.(this.status);
    this.emitStats();
    this.persistSession();
  }

  resume(): void {
    if (this.status !== 'paused') return;
    if (this.pauseStart > 0) {
      this.pauses.push({ start: this.pauseStart, end: Date.now() });
      this.pauseStart = 0;
    }
    this.status = 'running';
    this.lastPoint = null;
    this.nextPointReanchor = true;
    this.lastFixAt = Date.now();
    this.startWatch();
    this.onStatusChange?.(this.status);
    this.emitStats();
    this.persistSession();
  }

  async stop(): Promise<Activity> {
    if (this.status === 'idle') {
      throw new Error('No active run to stop.');
    }
    this.stopWatch();
    this.stopTick();

    const endTime = Date.now();
    if (this.pauseStart > 0) {
      this.pauses.push({ start: this.pauseStart, end: endTime });
      this.pauseStart = 0;
    }

    const summary = summarizeRun(this.recordedPoints, this.pauses, this.startTime, endTime, this.weightKg);
    const activity: Activity = {
      id: crypto.randomUUID(),
      startTime: this.startTime,
      endTime,
      distanceMeters: summary.distanceMeters,
      durationMs: summary.movingMs,
      elapsedMs: summary.elapsedMs,
      avgSpeedKmh: summary.avgSpeedKmh,
      maxSpeedKmh: summary.maxSpeedKmh,
      avgPaceMinPerKm: summary.avgPaceMinPerKm,
      bestPaceMinPerKm: summary.bestPaceMinPerKm,
      elevationGainM: summary.elevationGainM,
      elevationLossM: summary.elevationLossM,
      calories: summary.calories,
      route: [...this.recordedPoints],
      pauses: [...this.pauses],
    };

    await saveActivity(activity);

    this.reset();
    this.status = 'idle';
    this.onStatusChange?.(this.status);
    GPSService.clearSession();
    return activity;
  }

  private startWatch(): void {
    if (this.watchId !== null) return;
    try {
      this.watchId = navigator.geolocation.watchPosition(
        (pos) => this.handlePosition(pos),
        (err) => this.handleError(err),
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 }
      );
    } catch (e: any) {
      this.onError?.(e?.message || 'Failed to start GPS watch');
    }
  }

  private stopWatch(): void {
    if (this.watchId !== null) {
      try { navigator.geolocation.clearWatch(this.watchId); } catch {}
      this.watchId = null;
    }
  }

  private startTick(): void {
    this.stopTick();
    this.tickTimer = window.setInterval(() => {
      if (this.status === 'running') {
        const lost = this.lastFixAt > 0 && (Date.now() - this.lastFixAt) > this.SIGNAL_LOST_MS;
        if (lost !== this.signalLost) {
          this.signalLost = lost;
          this.onSignalChange?.(lost);
        }
      }
      this.emitStats();
    }, 1000);
  }

  private stopTick(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private handlePosition(pos: GeolocationPosition): void {
    if (this.status !== 'running') return;
    const { latitude, longitude, altitude, accuracy } = pos.coords;
    const raw: GPSPoint = {
      lat: latitude,
      lon: longitude,
      alt: altitude ?? null,
      accuracy: accuracy ?? 999,
      timestamp: pos.timestamp || Date.now(),
    };
    const result = filterPoint(raw, this.lastPoint, {
      maxAccuracy: this.MAX_ACCURACY,
      maxSpeed: this.MAX_SPEED,
      maxGapSec: this.MAX_GAP_SEC,
    });
    if (!result) return;

    let point = result.point;
    if (this.nextPointReanchor || result.reanchor) {
      point = { ...point, reanchor: true };
      this.nextPointReanchor = false;
    }

    this.recordedPoints.push(point);
    this.lastPoint = point;
    this.lastFixAt = Date.now();
    if (this.signalLost) {
      this.signalLost = false;
      this.onSignalChange?.(false);
    }
    this.onPoint?.(point);
    this.persistSession();
    this.emitStats();
  }

  private handleError(err: any): void {
    console.error('GPS error:', err);
    const code = err?.code;
    if (code === 1) {
      this.onError?.('Location permission denied during tracking.');
    } else if (code === 2) {
      this.onError?.('GPS signal unavailable. Trying to recover...');
    } else if (code === 3) {
      this.onError?.('GPS request timed out.');
    }
  }

  private emitStats(): void {
    if (!this.onStatsUpdate) return;
    const now = Date.now();
    const endTime = this.status === 'paused' ? this.pauseStart : now;
    const pauses = [...this.pauses];
    if (this.status === 'paused' && this.pauseStart > 0) {
      pauses.push({ start: this.pauseStart, end: endTime });
    }
    const summary = summarizeRun(this.recordedPoints, pauses, this.startTime, endTime, this.weightKg);
    const currentSpeedKmh = this.status === 'running' ? currentSpeedMps(this.recordedPoints, now) * 3.6 : 0;
    this.onStatsUpdate({
      distanceMeters: summary.distanceMeters,
      elapsedMs: summary.elapsedMs,
      movingMs: summary.movingMs,
      currentSpeedKmh,
      avgSpeedKmh: summary.avgSpeedKmh,
      currentPaceMinPerKm: speedToPace(currentSpeedKmh),
      avgPaceMinPerKm: summary.avgPaceMinPerKm,
      fastestPaceMinPerKm: summary.bestPaceMinPerKm,
      elevationGainM: summary.elevationGainM,
      elevationLossM: summary.elevationLossM,
      calories: summary.calories,
    });
  }

  private reset(): void {
    this.stopWatch();
    this.stopTick();
    this.lastPoint = null;
    this.recordedPoints = [];
    this.pauses = [];
    this.pauseStart = 0;
    this.lastFixAt = 0;
    this.signalLost = false;
    this.nextPointReanchor = false;
  }

  private persistSession(): void {
    try {
      const session: GPSSession = {
        startTime: this.startTime,
        points: this.recordedPoints,
        pauses: this.pauses,
        pauseStart: this.pauseStart,
        status: this.status,
        weightKg: this.weightKg,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore storage failures
    }
  }

  // --- Crash recovery ---

  static recoverSession(): GPSSession | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.points)) return null;
      return parsed as GPSSession;
    } catch {
      return null;
    }
  }

  static clearSession(): void {
    try { localStorage.removeItem(SESSION_KEY); } catch {}
  }

  // Restore a recovered session into this service instance (as paused).
  restore(session: GPSSession): void {
    if (this.status !== 'idle') return;
    this.reset();
    this.startTime = session.startTime;
    this.recordedPoints = session.points ?? [];
    this.pauses = session.pauses ?? [];
    this.weightKg = session.weightKg ?? this.weightKg;
    this.lastPoint = null;
    this.nextPointReanchor = true;
    const lastTs = this.recordedPoints.length
      ? this.recordedPoints[this.recordedPoints.length - 1].timestamp
      : session.startTime;
    this.pauseStart = (session.status === 'paused' && session.pauseStart > 0) ? session.pauseStart : lastTs;
    this.status = 'paused';
    this.onStatusChange?.(this.status);
    this.emitStats();
    this.persistSession();
  }
}

export const gps = new GPSService();

// filterPoint is re-exported from stats; keep the import path stable.
export { filterPoint } from './stats';
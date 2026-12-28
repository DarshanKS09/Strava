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

export interface GPSDiagnostics {
  gpsState: string;
  permissionStatus: string;
  watcherActive: boolean;
  rawCallbackCount: number;
  acceptedPointCount: number;
  rejectedPointCount: number;
  lastAccuracy: number | null;
  lastRawFixAgeMs: number;
  lastError: string | null;
}

export interface LocationProbe {
  ok: boolean;
  code?: number;
  message?: string;
  accuracy?: number;
  permission?: string;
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
  private signalLost: boolean = false;
  private tickTimer: number | null = null;
  private nextPointReanchor: boolean = false;

  // GPS acquisition diagnostics
  private gpsState: string = 'idle';
  private rawCallbackCount: number = 0;
  private acceptedPointCount: number = 0;
  private rejectedPointCount: number = 0;
  private lastRawFixAt: number = 0;
  private lastError: string | null = null;
  private lastAccuracy: number | null = null;
  private permissionStatus: string = 'unknown';
  private watcherActive: boolean = false;

  private onPoint?: (point: GPSPoint) => void;
  private onStatusChange?: (status: RunStatus) => void;
  private onStatsUpdate?: (stats: RunStats) => void;
  private onSignalChange?: (lost: boolean) => void;
  private onError?: (message: string) => void;
  private onGpsStateChange?: (state: string) => void;
  private onDiagnosticsChange?: (diag: GPSDiagnostics) => void;

  private readonly MAX_ACCURACY = 40;
  private readonly MAX_SPEED = 15;
  private readonly MAX_GAP_SEC = 15;
  private readonly SIGNAL_LOST_MS = 30000; // 30s without raw GPS update = lost

  setOnPoint(cb: (point: GPSPoint) => void) { this.onPoint = cb; }
  setOnStatusChange(cb: (status: RunStatus) => void) { this.onStatusChange = cb; }
  setOnStatsUpdate(cb: (stats: RunStats) => void) { this.onStatsUpdate = cb; }
  setOnSignalChange(cb: (lost: boolean) => void) { this.onSignalChange = cb; }
  setOnError(cb: (message: string) => void) { this.onError = cb; }
  setOnGpsStateChange(cb: (state: string) => void) { this.onGpsStateChange = cb; }
  setOnDiagnosticsChange(cb: (diag: GPSDiagnostics) => void) { this.onDiagnosticsChange = cb; }

  getStatus(): RunStatus { return this.status; }
  getRecordedPoints(): GPSPoint[] { return [...this.recordedPoints]; }
  getStartTime(): number { return this.startTime; }
  getPauses(): PauseInterval[] { return [...this.pauses]; }
  isSignalLost(): boolean { return this.signalLost; }
  setWeight(kg: number) { if (isFinite(kg) && kg > 0) this.weightKg = kg; }

  // Diagnostic getters
  getGpsState(): string { return this.gpsState; }
  getPermissionStatus(): string { return this.permissionStatus; }
  isWatcherActive(): boolean { return this.watcherActive; }
  getRawCallbackCount(): number { return this.rawCallbackCount; }
  getAcceptedPointCount(): number { return this.acceptedPointCount; }
  getRejectedPointCount(): number { return this.rejectedPointCount; }
  getLastAccuracy(): number | null { return this.lastAccuracy; }
  getLastError(): string | null { return this.lastError; }
  getLastRawFixAt(): number { return this.lastRawFixAt; }
  getDiagnostics(): GPSDiagnostics {
    return {
      gpsState: this.gpsState,
      permissionStatus: this.permissionStatus,
      watcherActive: this.watcherActive,
      rawCallbackCount: this.rawCallbackCount,
      acceptedPointCount: this.acceptedPointCount,
      rejectedPointCount: this.rejectedPointCount,
      lastAccuracy: this.lastAccuracy,
      lastRawFixAgeMs: this.lastRawFixAt > 0 ? Date.now() - this.lastRawFixAt : 0,
      lastError: this.lastError,
    };
  }

  // Read the current browser permission without prompting the user.
  async getPermissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
    if (!('geolocation' in navigator)) return 'unknown';
    if (!navigator.permissions) return 'unknown';
    try {
      const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      this.permissionStatus = perm.state;
      this.emitDiagnostics();
      return perm.state as 'granted' | 'denied' | 'prompt';
    } catch {
      return 'unknown';
    }
  }

  // One-off permission and location probe for onboarding. Does not start a run.
  probeLocation(timeoutMs = 15000): Promise<LocationProbe> {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        this.lastError = 'Geolocation is not supported by this browser.';
        this.gpsState = 'error';
        this.emitDiagnostics();
        resolve({ ok: false, code: 2, message: this.lastError });
        return;
      }
      this.gpsState = 'WAITING_FOR_GPS';
      this.lastError = null;
      this.lastAccuracy = null;
      this.emitDiagnostics();
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const accuracy = pos.coords.accuracy ?? 0;
          this.permissionStatus = 'granted';
          this.lastAccuracy = accuracy;
          this.lastRawFixAt = Date.now();
          this.gpsState = 'active';
          this.emitDiagnostics();
          resolve({ ok: true, permission: 'granted', accuracy, message: 'Location ready.' });
        },
        (err) => {
          let message = 'Could not get your location.';
          if (err.code === 1) {
            this.permissionStatus = 'denied';
            this.gpsState = 'error';
            message = 'Location permission was denied.';
          } else if (err.code === 2) {
            this.gpsState = 'error';
            message = 'Location is unavailable right now.';
          } else if (err.code === 3) {
            this.gpsState = 'WAITING_FOR_GPS';
            message = 'GPS signal timed out.';
          }
          this.lastError = message;
          this.emitDiagnostics();
          resolve({ ok: false, code: err.code, message });
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs }
      );
    });
  }

  async start(): Promise<void> {
    if (this.status !== 'idle') return;
    if (!('geolocation' in navigator)) {
      throw new Error('Geolocation is not supported by this browser.');
    }

    // Reset and set initial state IMMEDIATELY so the UI updates without delay.
    this.reset();
    this.startTime = Date.now();
    this.lastRawFixAt = 0; // No raw fix yet
    this.gpsState = 'WAITING_FOR_GPS';
    this.rawCallbackCount = 0;
    this.acceptedPointCount = 0;
    this.rejectedPointCount = 0;
    this.lastError = null;
    this.lastAccuracy = null;
    this.watcherActive = false;
    this.status = 'running';
    this.startTick();
    this.onStatusChange?.(this.status);
    this.onGpsStateChange?.(this.gpsState);
    this.emitStats();
    this.emitDiagnostics();

    // Query permission status (after state is already set so UI shows RECORDING immediately)
    if (navigator.permissions) {
      try {
        const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        this.permissionStatus = perm.state;
        if (perm.state === 'denied') {
          // Revert state and throw
          this.stopTick();
          this.reset();
          this.status = 'idle';
          this.gpsState = 'idle';
          this.onStatusChange?.(this.status);
          this.onGpsStateChange?.(this.gpsState);
          this.emitDiagnostics();
          throw new Error('Location permission is denied. Allow location access in your browser settings.');
        }
        perm.addEventListener('change', () => {
          this.permissionStatus = perm.state;
          this.emitDiagnostics();
        });
      } catch (e) {
        if (e instanceof Error && e.message.startsWith('Location permission')) throw e;
        this.permissionStatus = 'unknown';
      }
    }

    // Start the GPS watcher now
    this.startWatch();
    this.persistSession();
  }

  pause(): void {
    if (this.status !== 'running') return;
    this.status = 'paused';
    this.pauseStart = Date.now();
    this.stopWatch();
    this.onStatusChange?.(this.status);
    this.emitStats();
    this.emitDiagnostics();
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
    this.lastRawFixAt = 0; // Reset - need new raw fix
    this.gpsState = 'WAITING_FOR_GPS';
    this.startWatch();
    this.onStatusChange?.(this.status);
    this.onGpsStateChange?.(this.gpsState);
    this.emitStats();
    this.emitDiagnostics();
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
    this.gpsState = 'idle';
    this.onStatusChange?.(this.status);
    this.onGpsStateChange?.(this.gpsState);
    GPSService.clearSession();
    return activity;
  }

  private startWatch(): void {
    if (this.watchId !== null) return;
    try {
      this.watchId = navigator.geolocation.watchPosition(
        (pos) => this.handlePosition(pos),
        (err) => this.handleError(err),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }
      );
      this.watcherActive = true;
      this.emitDiagnostics();
    } catch (e: any) {
      this.watcherActive = false;
      const message = e?.message || 'Failed to start GPS watch';
      this.lastError = message;
      this.gpsState = 'error';
      this.onError?.(message);
      this.onGpsStateChange?.(this.gpsState);
      this.emitDiagnostics();
    }
  }

  private stopWatch(): void {
    if (this.watchId !== null) {
      try { navigator.geolocation.clearWatch(this.watchId); } catch {}
      this.watchId = null;
    }
    this.watcherActive = false;
    this.emitDiagnostics();
  }

  private startTick(): void {
    this.stopTick();
    this.tickTimer = window.setInterval(() => {
      if (this.status === 'running') {
        // Only check for signal loss if we've had at least one raw GPS fix
        if (this.lastRawFixAt > 0) {
          const lost = (Date.now() - this.lastRawFixAt) > this.SIGNAL_LOST_MS;
          if (lost !== this.signalLost) {
            this.signalLost = lost;
            if (lost) {
              this.gpsState = 'lost';
            } else if (this.gpsState === 'lost') {
              this.gpsState = 'active';
            }
            this.onSignalChange?.(lost);
            this.onGpsStateChange?.(this.gpsState);
          }
        }
      }
      this.emitStats();
      this.emitDiagnostics();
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

    // Track raw GPS callback regardless of filter result
    this.rawCallbackCount++;
    this.lastRawFixAt = Date.now();
    const { latitude, longitude, altitude, accuracy } = pos.coords;
    const raw: GPSPoint = {
      lat: latitude,
      lon: longitude,
      alt: altitude ?? null,
      accuracy: accuracy ?? 999,
      timestamp: pos.timestamp || Date.now(),
    };
    this.lastAccuracy = (accuracy !== undefined && accuracy !== null) ? accuracy : null;

    const result = filterPoint(raw, this.lastPoint, {
      maxAccuracy: this.MAX_ACCURACY,
      maxSpeed: this.MAX_SPEED,
      maxGapSec: this.MAX_GAP_SEC,
    });

    if (!result) {
      this.rejectedPointCount++;
      // Raw fix arrived but point rejected - GPS is still communicating
      if (this.gpsState === 'WAITING_FOR_GPS') {
        // Still waiting for first valid point
      }
      this.onGpsStateChange?.(this.gpsState);
      this.emitDiagnostics();
      return;
    }

    // Point accepted
    this.acceptedPointCount++;
    let point = result.point;
    if (this.nextPointReanchor || result.reanchor) {
      point = { ...point, reanchor: true };
      this.nextPointReanchor = false;
    }

    this.recordedPoints.push(point);
    this.lastPoint = point;
    this.lastRawFixAt = Date.now();

    // Transition from waiting to active
    if (this.gpsState === 'WAITING_FOR_GPS') {
      this.gpsState = 'active';
      this.onGpsStateChange?.(this.gpsState);
    }
    if (this.signalLost) {
      this.signalLost = false;
      this.onSignalChange?.(false);
    }
    this.onPoint?.(point);
    this.persistSession();
    this.emitStats();
    this.emitDiagnostics();
  }

  private handleError(err: any): void {
    console.error('GPS error:', err);
    const code = err?.code;
    let message = 'Unknown GPS error';
    if (code === 1) {
      message = 'Location permission denied during tracking.';
      this.gpsState = 'error';
      this.permissionStatus = 'denied';
    } else if (code === 2) {
      message = 'GPS signal unavailable. Trying to recover...';
      // Keep current state - GPS may recover
    } else if (code === 3) {
      message = 'GPS request timed out. Retrying...';
      // Keep current state - timeout is not permanent
    }
    this.lastError = message;
    this.onError?.(message);
    this.onGpsStateChange?.(this.gpsState);
    this.emitDiagnostics();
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

  private emitDiagnostics(): void {
    if (!this.onDiagnosticsChange) return;
    this.onDiagnosticsChange(this.getDiagnostics());
  }

  private reset(): void {
    this.stopWatch();
    this.stopTick();
    this.lastPoint = null;
    this.recordedPoints = [];
    this.pauses = [];
    this.pauseStart = 0;
    this.lastRawFixAt = 0;
    this.signalLost = false;
    this.nextPointReanchor = false;
    this.gpsState = 'idle';
    this.rawCallbackCount = 0;
    this.acceptedPointCount = 0;
    this.rejectedPointCount = 0;
    this.lastRawFixAt = 0;
    this.lastError = null;
    this.lastAccuracy = null;
    this.watcherActive = false;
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
    this.gpsState = 'idle';
    this.onStatusChange?.(this.status);
    this.emitStats();
    this.emitDiagnostics();
    this.persistSession();
  }
}

export const gps = new GPSService();

// filterPoint is re-exported from stats; keep the import path stable.
export { filterPoint } from './stats';

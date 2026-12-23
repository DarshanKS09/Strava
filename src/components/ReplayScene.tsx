import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Activity, CharacterOption } from '../types';

interface Props {
  activity: Activity;
  character: CharacterOption;
  speed: number;
  playing: boolean;
  seek: { timeMs: number; nonce: number };
  onProgress: (elapsedMs: number) => void;
  onEnded: () => void;
}

interface ReplaySegment {
  startMs: number;
  endMs: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  kind: 'move' | 'hold' | 'snap';
}

interface ReplayData {
  segments: ReplaySegment[];
  totalMs: number;
  routePoints: THREE.Vector3[];
}

function buildReplay(activity: Activity): ReplayData {
  const route = activity.route;
  if (route.length === 0) return { segments: [], totalMs: 0, routePoints: [] };

  const first = route[0];
  const mPerDegLat = 111139;
  const mPerDegLon = 111139 * Math.cos((first.lat * Math.PI) / 180) || 1;
  const raw = route.map((p) => new THREE.Vector3(
    (p.lon - first.lon) * mPerDegLon,
    (p.alt ?? 0) - (first.alt ?? 0),
    (p.lat - first.lat) * mPerDegLat
  ));
  // Normalize to a ~100 unit square so the route fits on screen while the character stays visible.
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const v of raw) { minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minZ = Math.min(minZ, v.z); maxZ = Math.max(maxZ, v.z); }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const extent = Math.max(maxX - minX, maxZ - minZ, 1);
  const scale = 100 / extent;
  const points = raw.map((v) => new THREE.Vector3((v.x - cx) * scale, v.y * scale, (v.z - cz) * scale));

  const startMs = activity.startTime;
  const totalMs = Math.max(0, activity.endTime - startMs);
  const pauses = activity.pauses ?? [];
  const segments: ReplaySegment[] = [];

  for (let i = 0; i < route.length - 1; i++) {
    const t0 = route[i].timestamp - startMs;
    const t1 = route[i + 1].timestamp - startMs;
    if (t1 <= t0) continue;
    const from = points[i];
    const to = points[i + 1];

    if (route[i + 1].reanchor) {
      segments.push({ startMs: t0, endMs: t1, from, to: from, kind: 'hold' });
      segments.push({ startMs: t1, endMs: t1, from, to, kind: 'snap' });
      continue;
    }

    const pause = pauses.find((p) => p.end > route[i].timestamp && p.start < route[i + 1].timestamp);
    if (pause) {
      const ps = Math.max(pause.start, route[i].timestamp) - startMs;
      const pe = Math.min(pause.end, route[i + 1].timestamp) - startMs;
      if (ps > t0) segments.push({ startMs: t0, endMs: ps, from, to: from, kind: 'hold' });
      segments.push({ startMs: Math.max(t0, ps), endMs: Math.max(ps, pe), from, to: from, kind: 'hold' });
      if (t1 > pe) segments.push({ startMs: pe, endMs: t1, from, to, kind: 'move' });
      continue;
    }

    segments.push({ startMs: t0, endMs: t1, from, to, kind: 'move' });
  }

  segments.sort((a, b) => a.startMs - b.startMs);
  return { segments, totalMs, routePoints: points };
}

function positionAt(data: ReplayData, t: number): { pos: THREE.Vector3; dir: THREE.Vector3; speedMps: number } {
  const segs = data.segments;
  if (segs.length === 0) return { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), speedMps: 0 };

  // Binary search for the last segment whose startMs <= t
  let lo = 0, hi = segs.length - 1, idx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segs[mid].startMs <= t) { idx = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  const seg = segs[idx];

  if (seg.kind === 'snap') return { pos: seg.to.clone(), dir: new THREE.Vector3(0, 0, 1), speedMps: 0 };
  const dur = seg.endMs - seg.startMs;
  const k = dur > 0 ? Math.max(0, Math.min(1, (t - seg.startMs) / dur)) : 1;

  if (seg.kind === 'hold') {
    return { pos: seg.from.clone(), dir: new THREE.Vector3(0, 0, 1), speedMps: 0 };
  }
  const pos = seg.from.clone().lerp(seg.to, k);
  const dir = seg.to.clone().sub(seg.from);
  const dist = dir.length();
  const speedMps = dur > 0 ? dist / (dur / 1000) : 0;
  return { pos, dir, speedMps };
}

export default function ReplayScene({ activity, character, speed, playing, seek, onProgress, onEnded }: Props) {
  const groupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);

  const data = useMemo(() => buildReplay(activity), [activity]);

  const elapsedRef = useRef(0);
  const phaseRef = useRef(0);
  const lastDirRef = useRef(new THREE.Vector3(0, 0, 1));
  const lastReportRef = useRef(0);
  const endedRef = useRef(false);
  const playingRef = useRef(playing);
  const speedRef = useRef(speed);

  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => { speedRef.current = speed; }, [speed]);

  useEffect(() => {
    elapsedRef.current = Math.max(0, Math.min(seek.timeMs, data.totalMs));
    endedRef.current = false;
  }, [seek.nonce, seek.timeMs, data.totalMs]);

  useEffect(() => {
    elapsedRef.current = 0;
    endedRef.current = false;
  }, [activity.id]);

  useFrame((_state, delta) => {
    const group = groupRef.current;
    if (!group || data.segments.length === 0) return;
    const d = Math.min(delta, 0.1);
    if (playingRef.current) {
      elapsedRef.current = Math.min(elapsedRef.current + d * 1000 * speedRef.current, data.totalMs);
      if (elapsedRef.current >= data.totalMs && !endedRef.current) {
        endedRef.current = true;
        onEnded();
      }
    }
    const t = elapsedRef.current;
    const { pos, dir, speedMps } = positionAt(data, t);
    group.position.copy(pos);
    if (dir.lengthSq() > 0.0001) {
      lastDirRef.current.copy(dir).normalize();
      group.rotation.y = Math.atan2(dir.x, dir.z);
    }

    const moving = speedMps > 0.3;
    if (moving) {
      phaseRef.current += d * speedRef.current * (3 + speedMps * 1.5);
    } else {
      phaseRef.current += d * speedRef.current * 0.5;
    }
    const swing = moving ? Math.sin(phaseRef.current) * Math.min(0.9, 0.35 + speedMps * 0.12) : 0;
    if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
    if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
    if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.5;
    if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.5;

    const now = performance.now();
    if (now - lastReportRef.current > 100) {
      lastReportRef.current = now;
      onProgress(t);
    }
  });

  const color = character.color;
  const accent = character.accent;

  return (
    <>
      <RouteLine points={data.routePoints} />
      <Markers points={data.routePoints} />
      <group ref={groupRef}>
        {/* Torso */}
        <mesh position={[0, 1.25, 0]} castShadow>
          <boxGeometry args={[0.5, 0.75, 0.28]} />
          <meshStandardMaterial color={color} />
        </mesh>
        {/* Head */}
        <mesh position={[0, 1.85, 0]} castShadow>
          <sphereGeometry args={[0.22, 16, 16]} />
          <meshStandardMaterial color={accent} />
        </mesh>
        {/* Face marker on +Z */}
        <mesh position={[0, 1.85, 0.22]}>
          <boxGeometry args={[0.08, 0.08, 0.08]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        {/* Left leg (pivots at hip) */}
        <group ref={leftLegRef} position={[-0.14, 0.9, 0]}>
          <mesh position={[0, -0.45, 0]} castShadow>
            <boxGeometry args={[0.16, 0.9, 0.16]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        </group>
        {/* Right leg */}
        <group ref={rightLegRef} position={[0.14, 0.9, 0]}>
          <mesh position={[0, -0.45, 0]} castShadow>
            <boxGeometry args={[0.16, 0.9, 0.16]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        </group>
        {/* Left arm */}
        <group ref={leftArmRef} position={[-0.34, 1.55, 0]}>
          <mesh position={[0, -0.32, 0]} castShadow>
            <boxGeometry args={[0.12, 0.64, 0.12]} />
            <meshStandardMaterial color={accent} />
          </mesh>
        </group>
        {/* Right arm */}
        <group ref={rightArmRef} position={[0.34, 1.55, 0]}>
          <mesh position={[0, -0.32, 0]} castShadow>
            <boxGeometry args={[0.12, 0.64, 0.12]} />
            <meshStandardMaterial color={accent} />
          </mesh>
        </group>
      </group>
    </>
  );
}

function RouteLine({ points }: { points: THREE.Vector3[] }) {
  const line = useMemo(() => {
    if (points.length < 2) return null;
    const geom = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: '#94a3b8' });
    return new THREE.Line(geom, mat);
  }, [points]);
  useEffect(() => () => {
    if (line) {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
  }, [line]);
  if (!line) return null;
  return <primitive object={line} />;
}

function Markers({ points }: { points: THREE.Vector3[] }) {
  if (points.length === 0) return null;
  const start = points[0];
  const end = points[points.length - 1];
  return (
    <>
      <mesh position={[start.x, start.y + 0.6, start.z]}>
        <cylinderGeometry args={[0.35, 0.35, 1.2, 12]} />
        <meshStandardMaterial color="#16a34a" />
      </mesh>
      <mesh position={[end.x, end.y + 0.6, end.z]}>
        <cylinderGeometry args={[0.35, 0.35, 1.2, 12]} />
        <meshStandardMaterial color="#dc2626" />
      </mesh>
    </>
  );
}
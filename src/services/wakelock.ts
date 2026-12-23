// Simple Wake Lock helper for keeping the screen on during a run.
// Works on browsers that support the Wake Lock API (Chrome/Edge desktop and mobile).

let sentinel: WakeLockSentinel | null = null;

export async function acquireWakeLock(): Promise<void> {
  try {
    if (!('wakeLock' in navigator)) return;
    if (sentinel && !sentinel.released) return;
    sentinel = await navigator.wakeLock.request('screen');
    sentinel.addEventListener('release', () => { sentinel = null; });
  } catch (e) {
    // Wake lock not supported or already held; ignore
  }
}

export function releaseWakeLock(): void {
  if (sentinel && !sentinel.released) sentinel.release().catch(() => {});
  sentinel = null;
}
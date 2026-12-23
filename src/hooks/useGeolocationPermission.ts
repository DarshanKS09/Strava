// Tracks the browser's location permission state without prompting the user.

import { useCallback, useEffect, useState } from 'react';

export type GeoPermission = 'granted' | 'denied' | 'prompt' | 'unsupported' | 'unknown';

export function useGeolocationPermission() {
  const [permission, setPermission] = useState<GeoPermission>('unknown');

  const refresh = useCallback(async () => {
    if (!('geolocation' in navigator)) {
      setPermission('unsupported');
      return;
    }
    if (!navigator.permissions) {
      setPermission('unknown');
      return;
    }
    try {
      const status = await navigator.permissions.query({
        name: 'geolocation' as PermissionName,
      });
      setPermission(status.state as GeoPermission);
    } catch {
      setPermission('unknown');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let status: PermissionStatus | null = null;
    const onChange = () => {
      if (!cancelled && status) setPermission(status.state as GeoPermission);
    };

    if (!('geolocation' in navigator)) {
      setPermission('unsupported');
      return;
    }
    if (!navigator.permissions) {
      setPermission('unknown');
      return;
    }

    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((result) => {
        if (cancelled) return;
        status = result;
        setPermission(result.state as GeoPermission);
        result.addEventListener('change', onChange);
      })
      .catch(() => {
        if (!cancelled) setPermission('unknown');
      });

    return () => {
      cancelled = true;
      status?.removeEventListener('change', onChange);
    };
  }, []);

  return { permission, refresh };
}

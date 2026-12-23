// Loads the saved profile and provides a default.

import { useEffect, useState } from 'react';
import { loadProfile } from '../db';
import type { Profile } from '../types';

export const DEFAULT_PROFILE: Profile = {
  id: 'default',
  name: 'Runner',
  weightKg: 70,
  selectedCharacter: 'runner-blue',
  totalDistanceMeters: 0,
  totalRunningMs: 0,
  totalActivities: 0,
  bio: '',
};

export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    loadProfile()
      .then((p) => {
        if (cancelled) return;
        setProfile(p ?? { ...DEFAULT_PROFILE });
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setProfile({ ...DEFAULT_PROFILE });
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { profile, setProfile, loading };
}

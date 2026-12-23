// Loads the signed-in user's saved profile and provides a default.

import { useEffect, useState } from 'react';
import { loadProfileForUser, saveProfileForUser } from '../db';
import type { Profile } from '../types';
import { useAuth } from '../auth/AuthContext';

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
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const userId = user?.id ?? null;
  const fallbackName =
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    user?.email?.split('@')[0] ||
    'Runner';
  const email = user?.email ?? undefined;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const existing = await loadProfileForUser(userId);
        if (cancelled) return;
        if (existing) {
          setProfile({ ...existing, email: existing.email ?? email });
        } else {
          const created: Profile = {
            ...DEFAULT_PROFILE,
            id: userId,
            userId,
            name: fallbackName,
            email,
          };
          await saveProfileForUser(created, userId);
          if (cancelled) return;
          setProfile(created);
        }
      } catch {
        if (cancelled) return;
        setProfile({
          ...DEFAULT_PROFILE,
          id: userId,
          userId,
          name: fallbackName,
          email,
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, fallbackName, email]);

  return { profile, setProfile, loading };
}

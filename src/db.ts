// Database module using Dexie for IndexedDB persistence.
// Every activity and profile is scoped to the signed-in user ID.

import Dexie from 'dexie';
import type { Activity, Profile } from './types';

class RunningDB extends Dexie {
  activities!: Dexie.Table<Activity, string>;
  profile!: Dexie.Table<Profile, string>;

  constructor() {
    super('RunningDB');
    this.version(1).stores({
      activities: 'id',
      profile: 'id',
    });
    this.version(2).stores({
      activities: 'id, startTime',
      profile: 'id',
    });
    this.version(3).stores({
      activities: 'id, startTime, userId',
      profile: 'id, userId',
    });
  }
}

export const db = new RunningDB();

let currentUserId: string | null = null;

export function setCurrentUserId(userId: string | null): void {
  currentUserId = userId;
}

export function getCurrentUserId(): string | null {
  return currentUserId;
}

function requireUserId(): string {
  if (!currentUserId) {
    throw new Error('You must be signed in to access this data.');
  }
  return currentUserId;
}

export async function initDB(): Promise<void> {
  await db.open();
}

// One-time migration: rows created before authentication existed have no owner.
// The first authenticated user on this device claims them so no data is lost.
async function claimLegacyData(userId: string): Promise<void> {
  const allActivities = await db.activities.toArray();
  const legacyActivities = allActivities.filter((a) => !a.userId);
  if (legacyActivities.length > 0) {
    await db.activities.bulkPut(
      legacyActivities.map((a) => ({ ...a, userId }))
    );
  }

  const profiles = await db.profile.toArray();
  const hasOwnProfile = profiles.some((p) => p.id === userId || p.userId === userId);
  const legacyProfile = profiles.find((p) => !p.userId || p.id === 'default');
  if (!hasOwnProfile && legacyProfile) {
    await db.profile.delete(legacyProfile.id);
    await db.profile.put({ ...legacyProfile, id: userId, userId });
  }
}

export async function saveActivity(activity: Activity): Promise<string> {
  const userId = requireUserId();
  await db.activities.put({ ...activity, userId });
  return activity.id;
}

export async function getActivities(): Promise<Activity[]> {
  const userId = requireUserId();
  await claimLegacyData(userId);
  const all = await db.activities.orderBy('startTime').reverse().toArray();
  return all.filter((a) => a.userId === userId);
}

export async function getActivity(id: string): Promise<Activity | undefined> {
  const userId = requireUserId();
  await claimLegacyData(userId);
  const activity = await db.activities.get(id);
  if (!activity || activity.userId !== userId) return undefined;
  return activity;
}

export async function saveProfileForUser(profile: Profile, userId: string): Promise<void> {
  await db.profile.put({ ...profile, id: userId, userId });
}

export async function saveProfile(profile: Profile): Promise<void> {
  const userId = requireUserId();
  await saveProfileForUser(profile, userId);
}

export async function loadProfileForUser(userId: string): Promise<Profile | undefined> {
  await claimLegacyData(userId);
  return db.profile.get(userId);
}

export async function loadProfile(): Promise<Profile | undefined> {
  const userId = currentUserId;
  if (!userId) return undefined;
  return loadProfileForUser(userId);
}

export async function removeActivity(id: string): Promise<void> {
  const userId = requireUserId();
  const activity = await db.activities.get(id);
  if (!activity || activity.userId !== userId) return;
  await db.activities.delete(id);
}

// Database module using Dexie for IndexedDB persistence.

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
  }
}

export const db = new RunningDB();

export async function initDB(): Promise<void> {
  await db.open();
}

export async function saveActivity(activity: Activity): Promise<string> {
  await db.activities.put(activity);
  return activity.id;
}

export async function getActivities(): Promise<Activity[]> {
  return db.activities.orderBy('startTime').reverse().toArray();
}

export async function getActivity(id: string): Promise<Activity | undefined> {
  return db.activities.get(id);
}

export async function saveProfile(profile: Profile): Promise<void> {
  await db.profile.put(profile);
}

export async function loadProfile(): Promise<Profile | undefined> {
  const profiles = await db.profile.toArray();
  return profiles.length > 0 ? profiles[0] : undefined;
}

export async function removeActivity(id: string): Promise<void> {
  await db.activities.delete(id);
}
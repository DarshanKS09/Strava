// Per-user onboarding status. Stored on this device so it survives refresh and reopen.

const LOCATION_ONBOARDING_PREFIX = 'stride:location-onboarding:';

export function isLocationOnboardingComplete(userId: string): boolean {
  try {
    return localStorage.getItem(LOCATION_ONBOARDING_PREFIX + userId) === 'complete';
  } catch {
    return false;
  }
}

export function markLocationOnboardingComplete(userId: string): void {
  try {
    localStorage.setItem(LOCATION_ONBOARDING_PREFIX + userId, 'complete');
  } catch {
    // ignore storage failures
  }
}

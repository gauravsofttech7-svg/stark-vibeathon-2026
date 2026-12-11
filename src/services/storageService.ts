import { createSeedState } from '../data/seedData';
import type { RestaurantState } from '../types';

const STORAGE_KEY = 'tableflow_state_v1';

function isValidState(value: unknown): value is RestaurantState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<RestaurantState>;
  return (
    typeof candidate.restaurantName === 'string' &&
    typeof candidate.shiftTime === 'string' &&
    Array.isArray(candidate.tables) &&
    candidate.tables.length > 0 &&
    Array.isArray(candidate.reservations) &&
    Array.isArray(candidate.waitlist) &&
    typeof candidate.coversServedToday === 'number' &&
    typeof candidate.totalNoShowsToday === 'number'
  );
}

export const storageService = {
  loadState(): RestaurantState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedState();
        this.saveState(seed);
        return seed;
      }
      const parsed: unknown = JSON.parse(raw);
      if (isValidState(parsed)) {
        return parsed;
      }
    } catch {
      // Fallback to fresh seed if localStorage is unavailable or corrupted
    }
    const seed = createSeedState();
    this.saveState(seed);
    return seed;
  },

  saveState(state: RestaurantState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or private-mode errors gracefully
    }
  },

  resetState(): RestaurantState {
    const fresh = createSeedState();
    this.saveState(fresh);
    return fresh;
  },
};

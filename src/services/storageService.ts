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

function normalizeState(state: RestaurantState): RestaurantState {
  let nextNum = 101;
  for (const entry of state.waitlist) {
    const match = typeof entry.token === 'string' ? /^Q-(\d+)$/i.exec(entry.token.trim()) : null;
    if (match) {
      nextNum = Math.max(nextNum, Number(match[1]) + 1);
    }
  }

  let needsBackfill = false;
  const normalizedWaitlist = state.waitlist.map((entry) => {
    if (typeof entry.token === 'string' && entry.token.trim().length > 0) {
      return entry;
    }
    needsBackfill = true;
    const token = `Q-${nextNum++}`;
    return { ...entry, token };
  });

  return needsBackfill ? { ...state, waitlist: normalizedWaitlist } : state;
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
        const normalized = normalizeState(parsed);
        if (normalized !== parsed) {
          this.saveState(normalized);
        }
        return normalized;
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

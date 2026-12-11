import type {
  DiningStage,
  Reservation,
  RestaurantState,
  RestaurantTable,
  TableMatchSuggestion,
  WaitlistEntry,
  ZoneId,
} from '../types';

export const DINING_DURATION_MIN = 90;
export const NO_SHOW_GRACE_MIN = 15;
export const CLEANING_TURNOVER_MIN = 8;
export const RESERVATION_HOLD_LEAD_MIN = 30;
export const WAITLIST_HOLD_MIN = 5;

export const STAGE_REMAINING_MIN: Record<DiningStage, number> = {
  just_seated: 68,
  mains: 38,
  check_dropped: 14,
};

export const STAGE_LABELS: Record<DiningStage, string> = {
  just_seated: 'Just Seated',
  mains: 'Mains Served',
  check_dropped: 'Check Dropped',
};

export const ZONE_LABELS: Record<ZoneId | 'any', string> = {
  any: 'Any Seating Area',
  main: 'Main Dining',
  patio: 'Garden Patio',
  booth: 'Quiet Booths',
};

export const SERVICE_SLOTS = [
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
  '20:00',
  '20:30',
  '21:00',
  '21:30',
  '22:00',
] as const;

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToTime(hhmm: string, deltaMin: number): string {
  return minutesToTime(timeToMinutes(hhmm) + deltaMin);
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function generateBookingCode(existingCodes: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const candidate = `TF-${suffix}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return `TF-${String(Date.now()).slice(-4)}`;
}

/**
 * Generates the next sequential queue token (e.g. Q-101, Q-104) based on existing waitlist entries.
 */
export function generateQueueToken(existingWaitlist: Pick<WaitlistEntry, 'token'>[]): string {
  let maxNum = 100;
  for (const entry of existingWaitlist) {
    const match = /^Q-(\d+)$/i.exec((entry.token ?? '').trim());
    if (match) {
      const parsed = Number(match[1]);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `Q-${maxNum + 1}`;
}

/**
 * Masks a guest's full name for public entrance displays (e.g., "Priya Mehta" -> "Priya M.").
 */
export function maskGuestName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Guest';
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  const initial = last.charAt(0).toUpperCase();
  const leading = parts.slice(0, -1).join(' ');
  return `${leading} ${initial}.`;
}

/**
 * Returns true if the requested date + timeSlot is strictly before the current shift date/time.
 */
export function isSlotInPast(
  date: string,
  timeSlot: string,
  shiftDate: string,
  shiftTime: string
): boolean {
  if (date < shiftDate) return true;
  if (date === shiftDate && timeToMinutes(timeSlot) < timeToMinutes(shiftTime)) {
    return true;
  }
  return false;
}

/**
 * Returns the earliest confirmed reservation on `tableId` for today that conflicts with
 * seating a new party right now (within the 90-minute dining window or 15-minute grace window).
 */
export function getImminentConflictReservation(
  tableId: string,
  reservations: Reservation[],
  shiftDate: string,
  shiftTime: string,
  excludeReservationId?: string
): Reservation | null {
  const nowMin = timeToMinutes(shiftTime);
  const conflicts = reservations
    .filter((res) => {
      if (res.id === excludeReservationId) return false;
      if (res.date !== shiftDate) return false;
      if (res.status !== 'confirmed') return false;
      if (!res.assignedTableIds.includes(tableId)) return false;

      const resMin = timeToMinutes(res.timeSlot);
      return resMin >= nowMin - NO_SHOW_GRACE_MIN && resMin < nowMin + DINING_DURATION_MIN;
    })
    .sort((a, b) => timeToMinutes(a.timeSlot) - timeToMinutes(b.timeSlot));

  return conflicts[0] ?? null;
}

/**
 * Two reservations overlap if they start within the 90-minute dining window of each other.
 */
export function timesOverlap(
  slotA: string,
  slotB: string,
  durationMin: number = DINING_DURATION_MIN
): boolean {
  return Math.abs(timeToMinutes(slotA) - timeToMinutes(slotB)) < durationMin;
}

/**
 * Returns minutes until a table is expected to be clean and available for seating.
 */
export function getTableTurnaroundMinutes(table: RestaurantTable): number {
  if (table.status === 'available') return 0;
  if (table.status === 'cleaning') return CLEANING_TURNOVER_MIN;
  if (table.status === 'seated') {
    const stage: DiningStage = table.diningStage ?? 'mains';
    return STAGE_REMAINING_MIN[stage] + CLEANING_TURNOVER_MIN;
  }
  // Reserved table: assume full dining duration once seated
  return DINING_DURATION_MIN;
}

/**
 * Checks if a reservation is past the 15-minute no-show grace window.
 */
export function isReservationOverdue(
  reservation: Reservation,
  shiftDate: string,
  shiftTime: string
): boolean {
  if (reservation.status !== 'confirmed') return false;
  if (reservation.date !== shiftDate) return false;
  return timeToMinutes(shiftTime) - timeToMinutes(reservation.timeSlot) >= NO_SHOW_GRACE_MIN;
}

/**
 * Checks whether a table is blocked for a requested date + timeSlot by:
 * 1) Any confirmed/seated reservation within the 90-minute conflict window, OR
 * 2) Current live floor state (seated/cleaning) if the requested slot is today before the table turns over.
 */
export function isTableBlockedAtSlot(
  table: RestaurantTable,
  date: string,
  timeSlot: string,
  reservations: Reservation[],
  shiftDate: string,
  shiftTime: string,
  excludeReservationId?: string
): boolean {
  // 1. Check 90-min reservation conflict window
  for (const res of reservations) {
    if (res.id === excludeReservationId) continue;
    if (res.date !== date) continue;
    if (res.status !== 'confirmed' && res.status !== 'seated') continue;
    if (!res.assignedTableIds.includes(table.id)) continue;

    if (timesOverlap(res.timeSlot, timeSlot, DINING_DURATION_MIN)) {
      return true;
    }
  }

  // 2. If booking for today's active shift, check live seated/cleaning turnaround
  if (date === shiftDate) {
    const reqMin = timeToMinutes(timeSlot);
    const nowMin = timeToMinutes(shiftTime);

    if (table.status === 'seated') {
      const freeAtMin = nowMin + getTableTurnaroundMinutes(table);
      if (reqMin < freeAtMin) return true;
    } else if (table.status === 'cleaning') {
      const freeAtMin = nowMin + CLEANING_TURNOVER_MIN;
      if (reqMin < freeAtMin) return true;
    } else if (
      table.status === 'reserved' &&
      table.currentWaitlistId
    ) {
      // Table currently held for a notified walk-in party (5-min hold before seating)
      if (reqMin < nowMin + DINING_DURATION_MIN) {
        return true;
      }
    } else if (
      table.status === 'reserved' &&
      table.currentReservationId &&
      table.currentReservationId !== excludeReservationId
    ) {
      // Reserved table without a matching reservation entry fallback
      const linked = reservations.find((r) => r.id === table.currentReservationId);
      if (!linked && reqMin < nowMin + DINING_DURATION_MIN) {
        return true;
      }
    }
  }

  return false;
}

interface CandidateOption {
  tableIds: string[];
  labels: string[];
  totalCapacity: number;
  wastedSeats: number;
  isCombined: boolean;
  zone: ZoneId;
  zoneMatched: boolean;
}

function buildCandidates(
  eligibleTables: RestaurantTable[],
  partySize: number,
  zonePreference: ZoneId | 'any',
  strictZone: boolean
): CandidateOption[] {
  const pool =
    strictZone && zonePreference !== 'any'
      ? eligibleTables.filter((t) => t.zone === zonePreference)
      : eligibleTables;

  const byId = new Map(pool.map((t) => [t.id, t]));
  const candidates: CandidateOption[] = [];

  // Single-table candidates
  for (const table of pool) {
    if (table.capacity >= partySize) {
      candidates.push({
        tableIds: [table.id],
        labels: [table.label],
        totalCapacity: table.capacity,
        wastedSeats: table.capacity - partySize,
        isCombined: false,
        zone: table.zone,
        zoneMatched: zonePreference === 'any' || table.zone === zonePreference,
      });
    }
  }

  // Combined adjacent-table pair candidates (same zone, deduplicated)
  const seenPairs = new Set<string>();
  for (const tableA of pool) {
    for (const adjId of tableA.adjacentTo) {
      const tableB = byId.get(adjId);
      if (!tableB || tableB.zone !== tableA.zone) continue;

      const pairKey = [tableA.id, tableB.id].sort().join('|');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const combinedCap = tableA.capacity + tableB.capacity;
      if (combinedCap >= partySize) {
        // Order labels naturally
        const ordered = [tableA, tableB].sort((a, b) => a.label.localeCompare(b.label));
        candidates.push({
          tableIds: ordered.map((t) => t.id),
          labels: ordered.map((t) => t.label),
          totalCapacity: combinedCap,
          wastedSeats: combinedCap - partySize,
          isCombined: true,
          zone: tableA.zone,
          zoneMatched: zonePreference === 'any' || tableA.zone === zonePreference,
        });
      }
    }
  }

  return candidates;
}

function sortCandidates(candidates: CandidateOption[]): CandidateOption[] {
  return [...candidates].sort((a, b) => {
    // 1. Prefer matching requested zone
    if (a.zoneMatched !== b.zoneMatched) return a.zoneMatched ? -1 : 1;
    // 2. Prefer single table over combining two tables
    if (a.isCombined !== b.isCombined) return a.isCombined ? 1 : -1;
    // 3. Minimize wasted seats (best fit)
    if (a.wastedSeats !== b.wastedSeats) return a.wastedSeats - b.wastedSeats;
    // 4. Tie-break deterministically by label
    return a.labels.join('+').localeCompare(b.labels.join('+'));
  });
}

function toSuggestion(
  candidate: CandidateOption,
  zonePreference: ZoneId | 'any'
): TableMatchSuggestion {
  const zoneName = ZONE_LABELS[candidate.zone];
  const fitText =
    candidate.wastedSeats === 0
      ? 'exact seat match'
      : `${candidate.wastedSeats} open ${candidate.wastedSeats === 1 ? 'seat' : 'seats'}`;

  let reason: string;
  if (candidate.isCombined) {
    reason = `Combined adjacent tables in ${zoneName} (${candidate.totalCapacity} seats, ${fitText})`;
  } else if (zonePreference !== 'any' && !candidate.zoneMatched) {
    reason = `Best available in ${zoneName} (${ZONE_LABELS[zonePreference]} full, ${fitText})`;
  } else {
    reason = `Best fit in ${zoneName} (${fitText})`;
  }

  return {
    tableIds: candidate.tableIds,
    labels: candidate.labels,
    totalCapacity: candidate.totalCapacity,
    wastedSeats: candidate.wastedSeats,
    isCombined: candidate.isCombined,
    zone: candidate.zone,
    reason,
  };
}

/**
 * Finds the best-fit table (or combined adjacent pair) for a reservation at a specific date & timeSlot.
 * Enforces the 90-minute conflict guard and live floor turnaround.
 */
export function findBestFitForSlot(
  tables: RestaurantTable[],
  reservations: Reservation[],
  partySize: number,
  zonePreference: ZoneId | 'any',
  date: string,
  timeSlot: string,
  shiftDate: string,
  shiftTime: string,
  options?: { strictZone?: boolean; excludeReservationId?: string }
): TableMatchSuggestion | null {
  if (partySize < 1 || partySize > 10) return null;
  if (isSlotInPast(date, timeSlot, shiftDate, shiftTime)) return null;

  const freeTables = tables.filter(
    (table) =>
      !isTableBlockedAtSlot(
        table,
        date,
        timeSlot,
        reservations,
        shiftDate,
        shiftTime,
        options?.excludeReservationId
      )
  );

  const candidates = sortCandidates(
    buildCandidates(freeTables, partySize, zonePreference, options?.strictZone ?? false)
  );

  if (candidates.length === 0) return null;
  return toSuggestion(candidates[0], zonePreference);
}

/**
 * Finds the best-fit table (or combined adjacent pair) available for immediate seating right now.
 * Prevents seating walk-ins at tables with an imminent confirmed reservation (< 90 min away).
 * When `preferredTableIds` is provided (e.g., an existing reservation's pre-assigned table(s)),
 * honors those table(s) first whenever all of them are ready.
 */
export function findBestFitNow(
  tables: RestaurantTable[],
  reservations: Reservation[],
  partySize: number,
  zonePreference: ZoneId | 'any',
  shiftDate: string,
  shiftTime: string,
  options?: {
    strictZone?: boolean;
    excludeReservationId?: string;
    preferredTableIds?: string[];
  }
): TableMatchSuggestion | null {
  if (partySize < 1 || partySize > 10) return null;

  const readyTables = tables.filter((table) => {
    const isReservedForThisParty =
      Boolean(options?.excludeReservationId) &&
      table.status === 'reserved' &&
      table.currentReservationId === options?.excludeReservationId;

    if (table.status !== 'available' && !isReservedForThisParty) {
      return false;
    }

    // Ensure seating right now will not collide with another confirmed reservation within 90 min
    const imminentConflict = getImminentConflictReservation(
      table.id,
      reservations,
      shiftDate,
      shiftTime,
      options?.excludeReservationId
    );

    return !imminentConflict;
  });

  // Honor pre-assigned table(s) first when all of them are ready and fit the party
  if (options?.preferredTableIds && options.preferredTableIds.length > 0) {
    const readyById = new Map(readyTables.map((t) => [t.id, t]));
    const preferredTables = options.preferredTableIds
      .map((id) => readyById.get(id))
      .filter((t): t is RestaurantTable => Boolean(t));

    if (preferredTables.length === options.preferredTableIds.length) {
      const totalCapacity = preferredTables.reduce((sum, t) => sum + t.capacity, 0);
      if (totalCapacity >= partySize) {
        const ordered = [...preferredTables].sort((a, b) =>
          a.label.localeCompare(b.label)
        );
        const zone = ordered[0].zone;
        const wastedSeats = totalCapacity - partySize;
        const isCombined = ordered.length > 1;
        return {
          tableIds: ordered.map((t) => t.id),
          labels: ordered.map((t) => t.label),
          totalCapacity,
          wastedSeats,
          isCombined,
          zone,
          reason: isCombined
            ? `Assigned combined tables in ${ZONE_LABELS[zone]} (${totalCapacity} seats)`
            : `Assigned table in ${ZONE_LABELS[zone]}`,
        };
      }
    }
  }

  const candidates = sortCandidates(
    buildCandidates(readyTables, partySize, zonePreference, options?.strictZone ?? false)
  );

  if (candidates.length === 0) return null;
  return toSuggestion(candidates[0], zonePreference);
}

export interface SlotAvailability {
  timeSlot: string;
  status: 'past' | 'full' | 'few' | 'available';
  remainingOptions: number;
  bestMatch: TableMatchSuggestion | null;
}

/**
 * Computes live, floor-capacity-aware slot availability across all service slots.
 */
export function getSlotAvailability(
  tables: RestaurantTable[],
  reservations: Reservation[],
  partySize: number,
  zonePreference: ZoneId | 'any',
  date: string,
  shiftDate: string,
  shiftTime: string
): SlotAvailability[] {
  return SERVICE_SLOTS.map((timeSlot) => {
    if (isSlotInPast(date, timeSlot, shiftDate, shiftTime)) {
      return {
        timeSlot,
        status: 'past',
        remainingOptions: 0,
        bestMatch: null,
      };
    }

    const freeTables = tables.filter(
      (t) => !isTableBlockedAtSlot(t, date, timeSlot, reservations, shiftDate, shiftTime)
    );

    const strictZone = zonePreference !== 'any';
    const candidates = sortCandidates(
      buildCandidates(freeTables, partySize, zonePreference, strictZone)
    );

    if (candidates.length === 0) {
      return {
        timeSlot,
        status: 'full',
        remainingOptions: 0,
        bestMatch: null,
      };
    }

    // Count disjoint placements greedily so overlapping pairs don't inflate availability
    const usedIds = new Set<string>();
    let disjointCount = 0;
    for (const c of candidates) {
      if (c.tableIds.every((id) => !usedIds.has(id))) {
        disjointCount++;
        c.tableIds.forEach((id) => usedIds.add(id));
      }
    }

    return {
      timeSlot,
      status: disjointCount === 1 ? 'few' : 'available',
      remainingOptions: disjointCount,
      bestMatch: toSuggestion(candidates[0], zonePreference),
    };
  });
}

/**
 * Counts how many waiting parties earlier in the queue realistically compete
 * for the same table size bracket and zone as the target party.
 */
export function countCompetingWaitlistAhead(
  activeWaitlist: WaitlistEntry[],
  targetPartySize: number,
  targetZone: ZoneId | 'any',
  beforeIndex: number = activeWaitlist.length
): number {
  return activeWaitlist.slice(0, beforeIndex).filter((prev) => {
    if (Math.abs(prev.partySize - targetPartySize) > 2) return false;
    if (
      prev.zonePreference !== 'any' &&
      targetZone !== 'any' &&
      prev.zonePreference !== targetZone
    ) {
      return false;
    }
    return true;
  }).length;
}

export interface WaitEstimateResult {
  minutes: number;
  reason: string;
  immediateMatch: TableMatchSuggestion | null;
}

/**
 * Dynamically estimates walk-in wait time from live floor dining stages,
 * cleaning turnarounds, imminent confirmed reservations, and queue position.
 */
export function estimateWalkInWait(
  tables: RestaurantTable[],
  reservations: Reservation[],
  partySize: number,
  zonePreference: ZoneId | 'any',
  shiftDate: string,
  shiftTime: string,
  queueAheadCount: number = 0
): WaitEstimateResult {
  const nowMin = timeToMinutes(shiftTime);

  // Check strict zone match first if guest requested a specific zone
  const strictMatch = findBestFitNow(
    tables,
    reservations,
    partySize,
    zonePreference,
    shiftDate,
    shiftTime,
    { strictZone: zonePreference !== 'any' }
  );

  if (strictMatch && queueAheadCount === 0) {
    return {
      minutes: 0,
      reason: `Ready now (${strictMatch.labels.join(' + ')})`,
      immediateMatch: strictMatch,
    };
  }

  // Compute realistic turnaround for a single table including imminent reservation conflicts
  const getEffectiveTurnaround = (t: RestaurantTable): { minutes: number; desc: string } => {
    if (t.status === 'available') {
      const conflict = getImminentConflictReservation(
        t.id,
        reservations,
        shiftDate,
        shiftTime
      );
      if (conflict) {
        const untilRes = Math.max(0, timeToMinutes(conflict.timeSlot) - nowMin);
        return {
          minutes: untilRes + DINING_DURATION_MIN + CLEANING_TURNOVER_MIN,
          desc: `${t.label} held for ${formatTime12h(conflict.timeSlot)} reservation`,
        };
      }
      return { minutes: 0, desc: `${t.label} open` };
    }

    if (t.status === 'cleaning') {
      return { minutes: CLEANING_TURNOVER_MIN, desc: `${t.label} finishing cleaning` };
    }

    if (t.status === 'seated') {
      const stage: DiningStage = t.diningStage ?? 'mains';
      return {
        minutes: STAGE_REMAINING_MIN[stage] + CLEANING_TURNOVER_MIN,
        desc: `${t.label} at ${STAGE_LABELS[stage].toLowerCase()}`,
      };
    }

    // Reserved table
    const linked = t.currentReservationId
      ? reservations.find((r) => r.id === t.currentReservationId)
      : undefined;
    if (linked && linked.date === shiftDate && linked.status === 'confirmed') {
      const untilRes = Math.max(0, timeToMinutes(linked.timeSlot) - nowMin);
      return {
        minutes: untilRes + DINING_DURATION_MIN + CLEANING_TURNOVER_MIN,
        desc: `${t.label} reserved (${formatTime12h(linked.timeSlot)})`,
      };
    }
    return { minutes: DINING_DURATION_MIN, desc: `${t.label} reserved` };
  };

  // Gather turnaround times of all fitting tables (or combined pairs) in preferred zone (or fallback)
  let pool =
    zonePreference === 'any' ? tables : tables.filter((t) => t.zone === zonePreference);

  const collectTurnarounds = (targetPool: RestaurantTable[]) => {
    const options: { minutes: number; desc: string }[] = [];
    const byId = new Map(targetPool.map((t) => [t.id, t]));

    for (const t of targetPool) {
      if (t.capacity >= partySize) {
        options.push(getEffectiveTurnaround(t));
      }
    }

    // Also evaluate adjacent pairs (essential for parties 7-10 or tight zones)
    const seen = new Set<string>();
    for (const tA of targetPool) {
      for (const adjId of tA.adjacentTo) {
        const tB = byId.get(adjId);
        if (!tB || tB.zone !== tA.zone) continue;
        const key = [tA.id, tB.id].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);

        if (tA.capacity + tB.capacity >= partySize) {
          const turnA = getEffectiveTurnaround(tA);
          const turnB = getEffectiveTurnaround(tB);
          const mins = Math.max(turnA.minutes, turnB.minutes);
          const labels = [tA.label, tB.label].sort().join('+');
          const bottleneck = turnA.minutes >= turnB.minutes ? turnA.desc : turnB.desc;
          options.push({
            minutes: mins,
            desc:
              mins === 0
                ? `${labels} ready to combine`
                : `${labels} combined (${bottleneck})`,
          });
        }
      }
    }

    return options.sort((a, b) => a.minutes - b.minutes);
  };

  let turnarounds = collectTurnarounds(pool);
  if (turnarounds.length === 0 && zonePreference !== 'any') {
    // Preferred zone physically cannot fit this party size; check all zones
    pool = tables;
    turnarounds = collectTurnarounds(pool);
  }

  // Also check if another zone is immediately available when preferred zone is busy
  const anyZoneMatch =
    zonePreference !== 'any'
      ? findBestFitNow(tables, reservations, partySize, zonePreference, shiftDate, shiftTime, {
          strictZone: false,
        })
      : strictMatch;

  if (turnarounds.length === 0) {
    return {
      minutes: 45 + queueAheadCount * 15,
      reason: 'No matching table size currently turning',
      immediateMatch: anyZoneMatch,
    };
  }

  const pickIndex = Math.min(queueAheadCount, turnarounds.length - 1);
  const extraQueueCycles = Math.max(0, queueAheadCount - (turnarounds.length - 1));
  const rawMinutes = turnarounds[pickIndex].minutes + extraQueueCycles * 30;

  // If enough open tables exist right now for both parties ahead and this party, wait is 0!
  if (rawMinutes === 0 && strictMatch) {
    return {
      minutes: 0,
      reason: `Ready now (${strictMatch.labels.join(' + ')})`,
      immediateMatch: strictMatch,
    };
  }

  // Otherwise round to nearest 5 min (minimum 5m when waiting for turnover/zone)
  const rounded = Math.max(5, Math.min(120, Math.round(rawMinutes / 5) * 5));
  const altNote =
    anyZoneMatch && zonePreference !== 'any'
      ? ` · or seat now at ${anyZoneMatch.labels.join('+')} (${ZONE_LABELS[anyZoneMatch.zone]})`
      : '';

  return {
    minutes: rounded,
    reason: `${turnarounds[pickIndex].desc}${altNote}`,
    immediateMatch: strictMatch ?? anyZoneMatch,
  };
}

export interface LiveWaitBracket {
  id: '1-2' | '3-4' | '5-6' | '7-8';
  label: string;
  shortLabel: string;
  samplePartySize: number;
  minutes: number;
  partiesWaiting: number;
  reason: string;
}

const WAIT_BRACKETS: ReadonlyArray<{
  id: LiveWaitBracket['id'];
  label: string;
  shortLabel: string;
  samplePartySize: number;
  minSize: number;
  maxSize: number;
}> = [
  { id: '1-2', label: '1–2 Guests', shortLabel: '1–2', samplePartySize: 2, minSize: 1, maxSize: 2 },
  { id: '3-4', label: '3–4 Guests', shortLabel: '3–4', samplePartySize: 4, minSize: 3, maxSize: 4 },
  { id: '5-6', label: '5–6 Guests', shortLabel: '5–6', samplePartySize: 6, minSize: 5, maxSize: 6 },
  { id: '7-8', label: '7–8 Guests', shortLabel: '7+', samplePartySize: 8, minSize: 7, maxSize: 10 },
];

/**
 * Computes live walk-in wait time estimates across standard party size brackets
 * for both Guest Portal ("Join Live Queue") and Lobby Entrance Display.
 */
export function getLiveWaitTimesByBracket(
  tables: RestaurantTable[],
  reservations: Reservation[],
  waitlist: WaitlistEntry[],
  shiftDate: string,
  shiftTime: string
): LiveWaitBracket[] {
  const waitingOnly = waitlist.filter((w) => w.status === 'waiting');

  return WAIT_BRACKETS.map((bracket) => {
    const ahead = countCompetingWaitlistAhead(
      waitingOnly,
      bracket.samplePartySize,
      'any',
      waitingOnly.length
    );
    const est = estimateWalkInWait(
      tables,
      reservations,
      bracket.samplePartySize,
      'any',
      shiftDate,
      shiftTime,
      ahead
    );
    const partiesWaiting = waitingOnly.filter(
      (w) => w.partySize >= bracket.minSize && w.partySize <= bracket.maxSize
    ).length;

    return {
      id: bracket.id,
      label: bracket.label,
      shortLabel: bracket.shortLabel,
      samplePartySize: bracket.samplePartySize,
      minutes: est.minutes,
      partiesWaiting,
      reason: est.reason,
    };
  });
}

export interface ShiftKpis {
  totalSeats: number;
  occupiedSeats: number;
  occupancyPct: number;
  seatedTablesCount: number;
  totalTablesCount: number;
  coversServedToday: number;
  avgWaitMin: number;
  activeWaitlistCount: number;
  waitingGuestsCount: number;
  noShowRatePct: number;
  totalNoShowsToday: number;
  overdueCount: number;
}

export function computeShiftKpis(state: RestaurantState, shiftDate: string): ShiftKpis {
  const totalSeats = state.tables.reduce((sum, t) => sum + t.capacity, 0);

  // Deduplicate combined tables when counting seated guest covers
  const countedTableIds = new Set<string>();
  let occupiedSeats = 0;
  let seatedTablesCount = 0;

  for (const table of state.tables) {
    if (table.status === 'seated') {
      seatedTablesCount++;
      if (!countedTableIds.has(table.id)) {
        countedTableIds.add(table.id);
        table.combinedWith?.forEach((id) => countedTableIds.add(id));
        occupiedSeats += table.currentPartySize ?? table.capacity;
      }
    }
  }

  const occupancyPct = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

  const activeWaitlist = state.waitlist.filter(
    (w) => w.status === 'waiting' || w.status === 'notified'
  );
  const waitingOnly = state.waitlist.filter((w) => w.status === 'waiting');
  const waitingGuestsCount = activeWaitlist.reduce((sum, w) => sum + w.partySize, 0);

  let avgWaitMin = 0;
  if (waitingOnly.length > 0) {
    const totalWait = waitingOnly.reduce((sum, entry, idx) => {
      const ahead = countCompetingWaitlistAhead(
        waitingOnly,
        entry.partySize,
        entry.zonePreference,
        idx
      );
      const est = estimateWalkInWait(
        state.tables,
        state.reservations,
        entry.partySize,
        entry.zonePreference,
        shiftDate,
        state.shiftTime,
        ahead
      );
      return sum + est.minutes;
    }, 0);
    avgWaitMin = Math.round(totalWait / waitingOnly.length);
  }

  const nonCancelledReservations = state.reservations.filter(
    (r) => r.status !== 'cancelled'
  ).length;
  const noShowDenominator = Math.max(nonCancelledReservations, state.totalNoShowsToday);
  const noShowRatePct =
    noShowDenominator > 0
      ? Math.round((state.totalNoShowsToday / noShowDenominator) * 100)
      : 0;

  const overdueCount = state.reservations.filter((r) =>
    isReservationOverdue(r, shiftDate, state.shiftTime)
  ).length;

  return {
    totalSeats,
    occupiedSeats,
    occupancyPct,
    seatedTablesCount,
    totalTablesCount: state.tables.length,
    coversServedToday: state.coversServedToday,
    avgWaitMin,
    activeWaitlistCount: activeWaitlist.length,
    waitingGuestsCount,
    noShowRatePct,
    totalNoShowsToday: state.totalNoShowsToday,
    overdueCount,
  };
}

/**
 * Holds available tables for confirmed reservations arriving within RESERVATION_HOLD_LEAD_MIN (30m),
 * processing reservations chronologically and linking `combinedWith` on multi-table holds.
 */
export function applyReservationHolds(
  tables: RestaurantTable[],
  reservations: Reservation[],
  shiftDate: string,
  shiftTime: string
): { tables: RestaurantTable[]; newlyHeldByTableId: Map<string, Reservation> } {
  const shiftMin = timeToMinutes(shiftTime);
  const nextTables = tables.map((t) => ({ ...t }));
  const newlyHeldByTableId = new Map<string, Reservation>();

  const imminentReservations = reservations
    .filter((res) => {
      if (res.status !== 'confirmed' || res.date !== shiftDate) return false;
      const resMin = timeToMinutes(res.timeSlot);
      return resMin <= shiftMin + RESERVATION_HOLD_LEAD_MIN && resMin >= shiftMin - 60;
    })
    .sort((a, b) => timeToMinutes(a.timeSlot) - timeToMinutes(b.timeSlot));

  for (const res of imminentReservations) {
    const partnersById = new Map<string, string[]>();
    if (res.assignedTableIds.length > 1) {
      for (const id of res.assignedTableIds) {
        partnersById.set(
          id,
          res.assignedTableIds.filter((other) => other !== id)
        );
      }
    }

    for (const tableId of res.assignedTableIds) {
      const idx = nextTables.findIndex((t) => t.id === tableId);
      if (idx !== -1 && nextTables[idx].status === 'available') {
        const partners = partnersById.get(tableId);
        nextTables[idx] = {
          ...nextTables[idx],
          status: 'reserved',
          currentReservationId: res.id,
          currentGuestName: res.guestName,
          currentPartySize: res.partySize,
          combinedWith: partners && partners.length > 0 ? partners : undefined,
        };
        newlyHeldByTableId.set(tableId, res);
      }
    }
  }

  return { tables: nextTables, newlyHeldByTableId };
}

/**
 * Advances simulated shift clock by deltaMin (default 15m), progressing dining stages,
 * finishing cleaning buffers, flagging late reservations, and holding tables for imminent bookings.
 */
export function advanceShiftClock(
  state: RestaurantState,
  shiftDate: string,
  deltaMin: number = 15
): RestaurantState {
  const nextShiftTime = addMinutesToTime(state.shiftTime, deltaMin);
  const nextShiftMin = timeToMinutes(nextShiftTime);

  const nextReservations = state.reservations.map((res) => {
    if (res.status === 'confirmed' && res.date === shiftDate) {
      const isLate = nextShiftMin - timeToMinutes(res.timeSlot) >= NO_SHOW_GRACE_MIN;
      return { ...res, isLate };
    }
    return res;
  });

  // Track which tables finished cleaning or progressed dining stages
  const progressedTables = state.tables.map((table) => {
    if (table.status === 'cleaning') {
      return {
        ...table,
        status: 'available' as const,
        combinedWith: undefined,
        diningStage: undefined,
        seatedAt: undefined,
        currentGuestName: undefined,
        currentPartySize: undefined,
        currentReservationId: undefined,
        currentWaitlistId: undefined,
      };
    }

    if (table.status === 'seated') {
      const shiftedSeatedAt = (table.seatedAt ?? Date.now()) - deltaMin * 60_000;
      const elapsedMin = Math.round((Date.now() - shiftedSeatedAt) / 60_000);
      let nextStage: DiningStage = table.diningStage ?? 'just_seated';

      if (elapsedMin >= 60) {
        nextStage = 'check_dropped';
      } else if (elapsedMin >= 25 && nextStage === 'just_seated') {
        nextStage = 'mains';
      }

      return {
        ...table,
        seatedAt: shiftedSeatedAt,
        diningStage: nextStage,
      };
    }

    return table;
  });

  // Hold available tables for upcoming reservations within 30 minutes (chronological order)
  const { tables: nextTables } = applyReservationHolds(
    progressedTables,
    nextReservations,
    shiftDate,
    nextShiftTime
  );

  return {
    ...state,
    shiftTime: nextShiftTime,
    tables: nextTables,
    reservations: nextReservations,
  };
}

export function getNextDiningStage(current?: DiningStage): DiningStage | 'cleaning' {
  if (!current || current === 'just_seated') return 'mains';
  if (current === 'mains') return 'check_dropped';
  return 'cleaning';
}

export function formatSeatedDuration(seatedAt?: number): string {
  if (!seatedAt) return 'Just now';
  const mins = Math.max(1, Math.round((Date.now() - seatedAt) / 60_000));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`;
}

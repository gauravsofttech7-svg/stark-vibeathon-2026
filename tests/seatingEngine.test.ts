import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedState } from '../src/data/seedData';
import {
  advanceShiftClock,
  applyReservationHolds,
  computeShiftKpis,
  countCompetingWaitlistAhead,
  estimateWalkInWait,
  findBestFitForSlot,
  findBestFitNow,
  generateBookingCode,
  generateQueueToken,
  getImminentConflictReservation,
  getLiveWaitTimesByBracket,
  getSlotAvailability,
  getTodayDateString,
  isReservationOverdue,
  isTableBlockedAtSlot,
  maskGuestName,
  timesOverlap,
} from '../src/engine/seatingEngine';

test('Best-Fit Now picks smallest fitting table (0 wasted seats) before larger tables', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  // Party of 2 in 'any' at 19:45 should pick M2 (2-top), NOT M4/M5/B2 (4-tops)
  const match2 = findBestFitNow(
    state.tables,
    state.reservations,
    2,
    'any',
    today,
    state.shiftTime
  );
  assert.ok(match2, 'Expected a match for party of 2');
  assert.deepEqual(match2.labels, ['M2']);
  assert.equal(match2.wastedSeats, 0);
  assert.equal(match2.isCombined, false);

  // Party of 4 in 'booth' picks B2 (4-top)
  const match4Booth = findBestFitNow(
    state.tables,
    state.reservations,
    4,
    'booth',
    today,
    state.shiftTime
  );
  assert.ok(match4Booth);
  assert.deepEqual(match4Booth.labels, ['B2']);
  assert.equal(match4Booth.wastedSeats, 0);
});

test('Best-Fit automatically combines adjacent tables for large parties (7-10)', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  // Party of 7 in Main Dining at 19:45 -> combines M4 (4) + M5 (4) = 8 seats
  const match7 = findBestFitNow(
    state.tables,
    state.reservations,
    7,
    'main',
    today,
    state.shiftTime
  );
  assert.ok(match7, 'Expected combined table match for party of 7');
  assert.equal(match7.isCombined, true);
  assert.deepEqual(match7.labels, ['M4', 'M5']);
  assert.equal(match7.totalCapacity, 8);
  assert.equal(match7.wastedSeats, 1);

  // Party of 10 at 21:30 tonight -> B3 (4) + B4 (8) = 12 seats in Quiet Booths
  const match10Late = findBestFitForSlot(
    state.tables,
    state.reservations,
    10,
    'any',
    today,
    '21:30',
    today,
    state.shiftTime
  );
  assert.ok(match10Late, 'Expected combined match for party of 10 at 21:30');
  assert.equal(match10Late.isCombined, true);
  assert.equal(match10Late.totalCapacity >= 10, true);

  // Boundary values: party size 0 or 11 returns null
  assert.equal(
    findBestFitNow(state.tables, state.reservations, 0, 'any', today, state.shiftTime),
    null
  );
  assert.equal(
    findBestFitNow(state.tables, state.reservations, 11, 'any', today, state.shiftTime),
    null
  );
});

test('90-minute conflict guard blocks overlapping bookings and allows exact 90m boundaries', () => {
  assert.equal(timesOverlap('19:30', '20:30', 90), true);
  assert.equal(timesOverlap('19:30', '20:59', 90), true);
  assert.equal(timesOverlap('19:30', '21:00', 90), false);
  assert.equal(timesOverlap('20:00', '21:30', 90), false);

  const state = createSeedState();
  const today = getTodayDateString();

  // M4 + M5 are booked by Dr. Okafor at 21:30.
  // A party of 8 in Main Dining at 21:00 (30m gap) must be blocked!
  const conflictMatch = findBestFitForSlot(
    state.tables,
    state.reservations,
    8,
    'main',
    today,
    '21:00',
    today,
    state.shiftTime,
    { strictZone: true }
  );
  assert.equal(
    conflictMatch,
    null,
    'Expected Main Dining 8-top at 21:00 to be blocked by 21:30 reservation on M4+M5'
  );

  // Same party of 8 in Main Dining at 20:00 (90m before 21:30) IS allowed!
  const allowedMatch = findBestFitForSlot(
    state.tables,
    state.reservations,
    8,
    'main',
    today,
    '20:00',
    today,
    state.shiftTime,
    { strictZone: true }
  );
  assert.ok(allowedMatch, 'Expected Main Dining 8-top at 20:00 to fit cleanly before 21:30');
  assert.deepEqual(allowedMatch.labels, ['M4', 'M5']);
});

test('Slot availability marks past slots as past and reflects real floor capacity', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  const slots = getSlotAvailability(
    state.tables,
    state.reservations,
    4,
    'patio',
    today,
    today,
    '19:45'
  );

  const slot1930 = slots.find((s) => s.timeSlot === '19:30');
  assert.equal(slot1930?.status, 'past');

  // At 20:00 on Patio: P2 is just_seated (free ~21:01), P3 is reserved at 20:00, P4 is mains (free ~20:31), P1 is 2-top.
  // So Patio 4-top at 20:00 MUST be 'full'!
  const slot2000 = slots.find((s) => s.timeSlot === '20:00');
  assert.equal(slot2000?.status, 'full');

  // By 21:30 on Patio: P2 (free 21:01), P3 (20:00 + 90m = 21:30), P4 (free 20:31) are all open!
  const slot2130 = slots.find((s) => s.timeSlot === '21:30');
  assert.equal(slot2130?.status, 'available');
  assert.ok((slot2130?.remainingOptions ?? 0) >= 2);
});

test('Dynamic Walk-In Wait Estimator responds to cleaning and dining stages', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  // Liam (Party of 2, Patio): P1 is currently cleaning (~8 min -> rounds to 10 min)
  const patioWait = estimateWalkInWait(
    state.tables,
    state.reservations,
    2,
    'patio',
    today,
    state.shiftTime,
    0
  );
  assert.equal(patioWait.minutes, 10);
  assert.match(patioWait.reason, /P1 finishing cleaning/);

  // Once P1 is marked available, wait drops to 0 min immediately!
  const updatedTables = state.tables.map((t) =>
    t.id === 't-p1' ? { ...t, status: 'available' as const } : t
  );
  const patioReady = estimateWalkInWait(
    updatedTables,
    state.reservations,
    2,
    'patio',
    today,
    state.shiftTime,
    0
  );
  assert.equal(patioReady.minutes, 0);
  assert.deepEqual(patioReady.immediateMatch?.labels, ['P1']);
});

test('15-min grace period detection and +15m shift clock simulation', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  const marcus = state.reservations.find((r) => r.code === 'TF-4821')!;
  const elena = state.reservations.find((r) => r.code === 'TF-7392')!;

  assert.equal(isReservationOverdue(marcus, today, '19:45'), true);
  assert.equal(isReservationOverdue(elena, today, '19:45'), false);

  // Advance +15m -> 20:00: P1 (cleaning) becomes available
  const after15 = advanceShiftClock(state, today, 15);
  assert.equal(after15.shiftTime, '20:00');
  assert.equal(after15.tables.find((t) => t.id === 't-p1')?.status, 'available');

  // Advance another +15m -> 20:15: Elena (20:00) hits 15m overdue grace threshold
  const after30 = advanceShiftClock(after15, today, 15);
  assert.equal(after30.shiftTime, '20:15');
  const elenaLater = after30.reservations.find((r) => r.code === 'TF-7392')!;
  assert.equal(isReservationOverdue(elenaLater, today, '20:15'), true);
  assert.equal(elenaLater.isLate, true);
});

test('Shift KPIs compute occupancy without double-counting combined tables & generate unique codes', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  const kpis = computeShiftKpis(state, today);
  assert.equal(kpis.totalTablesCount, 14);
  assert.equal(kpis.totalSeats, 54); // Main 22 + Patio 14 + Booths 18 = 54
  assert.equal(kpis.occupiedSeats, 26); // 2+4+3+4+2+4+7 = 26
  assert.equal(kpis.overdueCount, 1);
  assert.equal(kpis.activeWaitlistCount, 3);

  // Simulate seating a combined party of 7 across M4 + M5
  const withCombined = {
    ...state,
    tables: state.tables.map((t) =>
      t.id === 't-m4' || t.id === 't-m5'
        ? {
            ...t,
            status: 'seated' as const,
            currentPartySize: 7,
            combinedWith: [t.id === 't-m4' ? 't-m5' : 't-m4'],
          }
        : t
    ),
  };
  const kpisCombined = computeShiftKpis(withCombined, today);
  assert.equal(
    kpisCombined.occupiedSeats,
    33,
    'Combined party of 7 should add 7 seats once, not 14'
  );

  // Code generator produces TF-XXXX format and avoids duplicates
  const existing = new Set(state.reservations.map((r) => r.code));
  const code = generateBookingCode(existing);
  assert.match(code, /^TF-[A-Z0-9]{4}$/);
  assert.equal(existing.has(code), false);
});

test('Rejects past time slots today and past calendar dates in slot matcher & availability', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  // 17:30 is strictly before shiftTime 19:45 -> must return null
  const pastToday = findBestFitForSlot(
    state.tables,
    state.reservations,
    4,
    'any',
    today,
    '17:30',
    today,
    '19:45'
  );
  assert.equal(pastToday, null, 'Expected past slot today to be rejected');

  // Past calendar date -> all slots marked past and findBestFitForSlot returns null
  const pastDateSlots = getSlotAvailability(
    state.tables,
    state.reservations,
    2,
    'any',
    '2020-01-01',
    today,
    '19:45'
  );
  assert.equal(
    pastDateSlots.every((s) => s.status === 'past'),
    true,
    'Expected all slots on a past date to be marked past'
  );
  assert.equal(
    findBestFitForSlot(state.tables, state.reservations, 2, 'any', '2020-01-01', '20:00', today, '19:45'),
    null
  );
});

test('findBestFitNow honors pre-assigned preferredTableIds instead of abandoning held table alphabetically', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  const m5Res = {
    id: 'res-m5',
    code: 'TF-9999',
    guestName: 'Test Guest',
    phone: '(555) 123-4567',
    partySize: 4,
    date: today,
    timeSlot: '19:45',
    zonePreference: 'main' as const,
    assignedTableIds: ['t-m5'],
    status: 'confirmed' as const,
    tags: [],
    createdAt: Date.now(),
  };

  const tablesWithM5Held = state.tables.map((t) =>
    t.id === 't-m5' ? { ...t, status: 'reserved' as const, currentReservationId: 'res-m5' } : t
  );

  // Even though M4 is available and sorts before M5 alphabetically, preferredTableIds=['t-m5'] must win
  const match = findBestFitNow(
    tablesWithM5Held,
    [...state.reservations, m5Res],
    4,
    'main',
    today,
    '19:45',
    { excludeReservationId: 'res-m5', preferredTableIds: ['t-m5'] }
  );
  assert.ok(match);
  assert.deepEqual(match.labels, ['M5']);
});

test('Walk-in wait estimator returns 0m when open tables exist with queue ahead, and respects imminent reservations', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  // At 19:45, B2, M4, M5 are all open 4-tops -> Rachel (party 4, any) with ahead=1 must be Ready Now (0m), NOT 5m!
  const rachelWait = estimateWalkInWait(
    state.tables,
    state.reservations,
    4,
    'any',
    today,
    '19:45',
    1
  );
  assert.equal(rachelWait.minutes, 0, 'Multiple open 4-tops should yield 0m wait even with 1 ahead');
  assert.ok(rachelWait.immediateMatch);

  // At 20:15, M4+M5 are blocked by Dr. Okafor's 21:30 reservation (75m away < 90m)
  // Nadia (party 7, main) must NOT be quoted 5m!
  const nadiaAt2015 = estimateWalkInWait(
    state.tables,
    state.reservations,
    7,
    'main',
    today,
    '20:15',
    0
  );
  assert.equal(nadiaAt2015.immediateMatch, null);
  assert.ok(
    nadiaAt2015.minutes >= 45,
    `Expected realistic wait >= 45m when M4+M5 are held for 21:30 res, got ${nadiaAt2015.minutes}m`
  );

  // Zone competition helper: strict patio party doesn't compete with strict main party
  const activeWl = state.waitlist.filter((w) => w.status === 'waiting');
  assert.equal(countCompetingWaitlistAhead(activeWl, 2, 'main', activeWl.length), 1); // only Rachel (any)
});

test('getImminentConflictReservation and applyReservationHolds enforce 90m guard & link combined holds', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  // At 20:00, Dr. Okafor at 21:30 is exactly 90m away -> allowed
  assert.equal(getImminentConflictReservation('t-m4', state.reservations, today, '20:00'), null);

  // At 20:15, Dr. Okafor at 21:30 is 75m away (< 90m) -> blocked!
  const conflict = getImminentConflictReservation('t-m4', state.reservations, today, '20:15');
  assert.ok(conflict);
  assert.equal(conflict.code, 'TF-6104');

  // At 21:00 (30m before 21:30), applyReservationHolds marks M4 and M5 reserved AND links combinedWith
  const { tables: heldTables } = applyReservationHolds(
    state.tables,
    state.reservations,
    today,
    '21:00'
  );
  const m4 = heldTables.find((t) => t.id === 't-m4')!;
  const m5 = heldTables.find((t) => t.id === 't-m5')!;
  assert.equal(m4.status, 'reserved');
  assert.equal(m5.status, 'reserved');
  assert.deepEqual(m4.combinedWith, ['t-m5']);
  assert.deepEqual(m5.combinedWith, ['t-m4']);
});

test('generateQueueToken issues sequential Q-XXX tokens and handles empty or gapped queues', () => {
  const state = createSeedState();
  // Seed has Q-101, Q-102, Q-103 -> next must be Q-104
  assert.deepEqual(
    state.waitlist.map((w) => w.token),
    ['Q-101', 'Q-102', 'Q-103']
  );
  assert.equal(generateQueueToken(state.waitlist), 'Q-104');

  // Empty queue starts at Q-101
  assert.equal(generateQueueToken([]), 'Q-101');

  // Non-contiguous tokens pick max + 1
  assert.equal(
    generateQueueToken([{ token: 'Q-101' }, { token: 'Q-112' }, { token: 'Q-105' }]),
    'Q-113'
  );
});

test('maskGuestName formats privacy-safe names for Lobby Display', () => {
  assert.equal(maskGuestName('Priya Mehta'), 'Priya M.');
  assert.equal(maskGuestName("Liam O'Connor"), 'Liam O.');
  assert.equal(maskGuestName('Rachel & Noah Park'), 'Rachel & Noah P.');
  assert.equal(maskGuestName('Alex'), 'Alex');
  assert.equal(maskGuestName('   '), 'Guest');
});

test('getLiveWaitTimesByBracket computes all 4 party-size brackets and reflects floor/queue state', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  const brackets = getLiveWaitTimesByBracket(
    state.tables,
    state.reservations,
    state.waitlist,
    today,
    state.shiftTime
  );
  assert.equal(brackets.length, 4);
  assert.deepEqual(
    brackets.map((b) => b.id),
    ['1-2', '3-4', '5-6', '7-8']
  );

  // At 19:45, 3-4 guests have B2, M4, M5 open -> Ready Now (0m)
  const b34 = brackets.find((b) => b.id === '3-4')!;
  assert.equal(b34.minutes, 0);
  assert.equal(b34.partiesWaiting, 1); // Rachel & Noah Park (party of 4)

  // 7-8 guests have 1 party ahead (Nadia, party 7) competing for M4+M5 -> positive wait
  const b78 = brackets.find((b) => b.id === '7-8')!;
  assert.ok(b78.minutes > 0, `Expected positive wait for 7-8 guests with Nadia ahead, got ${b78.minutes}`);
  assert.equal(b78.partiesWaiting, 1);
});

test('Tables held for notified waitlist guests block overlapping immediate slots & count in active KPIs', () => {
  const state = createSeedState();
  const today = getTodayDateString();

  // Simulate notifying Q-101 (Nadia, party 7) and holding M4 + M5
  const heldTables = state.tables.map((t) =>
    t.id === 't-m4' || t.id === 't-m5'
      ? {
          ...t,
          status: 'reserved' as const,
          currentWaitlistId: 'wl-1',
          currentGuestName: 'Nadia Kapoor',
          currentPartySize: 7,
          combinedWith: [t.id === 't-m4' ? 't-m5' : 't-m4'],
        }
      : t
  );
  const notifiedWaitlist = state.waitlist.map((w) =>
    w.id === 'wl-1'
      ? {
          ...w,
          status: 'notified' as const,
          notifiedAt: Date.now(),
          notifiedTableIds: ['t-m4', 't-m5'],
        }
      : w
  );

  // M4 must be blocked at 20:00 (within 90m of 19:45) so online booking doesn't collide with notified hold
  const m4 = heldTables.find((t) => t.id === 't-m4')!;
  assert.equal(
    isTableBlockedAtSlot(m4, today, '20:00', state.reservations, today, '19:45'),
    true
  );

  // Another walk-in party of 4 should match B2 instead of colliding with M4/M5
  const match4 = findBestFitNow(heldTables, state.reservations, 4, 'any', today, '19:45');
  assert.ok(match4);
  assert.deepEqual(match4.labels, ['B2']);

  // KPIs still count all 3 active parties (1 notified + 2 waiting)
  const kpis = computeShiftKpis(
    { ...state, tables: heldTables, waitlist: notifiedWaitlist },
    today
  );
  assert.equal(kpis.activeWaitlistCount, 3);
  assert.equal(kpis.waitingGuestsCount, 13); // 7 + 2 + 4
});

import {
  findDuplicateActiveQueueEntry,
  findDuplicateReservation,
  sanitizeNotes,
  validateGuestName,
  validatePhoneNumber,
} from '../src/utils/validation';

test('validateGuestName rejects short names and HTML/XSS angle brackets', () => {
  assert.equal(validateGuestName('A').valid, false);
  assert.equal(validateGuestName('<script>alert(1)</script>').valid, false);
  const ok = validateGuestName('  Gaurav   Deshmukh  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.value, 'Gaurav Deshmukh');
});

test('validatePhoneNumber rejects letters/short inputs and accepts valid phones', () => {
  assert.equal(validatePhoneNumber('abc-1234567').valid, false);
  assert.equal(validatePhoneNumber('12345').valid, false);
  assert.equal(validatePhoneNumber('+91 98230 11223').valid, true);
  assert.equal(validatePhoneNumber('555-0199').valid, true);
});

test('sanitizeNotes strips angle brackets and caps at 160 chars', () => {
  const cleaned = sanitizeNotes('<b>Allergy</b> ' + 'x'.repeat(200));
  assert.ok(cleaned);
  assert.equal(cleaned!.includes('<'), false);
  assert.equal(cleaned!.length, 160);
});

test('anti-spam duplicate guards catch active queue and duplicate reservation phones', () => {
  const state = createSeedState();
  const today = getTodayDateString();
  const existingWl = state.waitlist[0];
  assert.ok(findDuplicateActiveQueueEntry(state.waitlist, existingWl.phone));
  assert.equal(findDuplicateActiveQueueEntry(state.waitlist, '999-888-7777'), null);

  const existingRes = state.reservations.find((r) => r.status === 'confirmed')!;
  assert.ok(
    findDuplicateReservation(
      state.reservations,
      existingRes.phone,
      existingRes.date,
      existingRes.timeSlot
    )
  );
  assert.equal(
    findDuplicateReservation(state.reservations, '999-888-7777', today, existingRes.timeSlot),
    null
  );
});

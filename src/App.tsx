import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  LayoutGrid,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { STAFF_KIOSK_PIN } from './utils/validation';
import { FloorPlan } from './components/FloorPlan';
import { GuestBookingView, type GuestSubTab } from './components/GuestBookingView';
import { Header, type ActiveView } from './components/Header';
import { KpiStrip } from './components/KpiStrip';
import { LobbyBoard } from './components/LobbyBoard';
import {
  OperationsPanel,
  type NewReservationInput,
  type NewWaitlistInput,
  type OperationsTab,
} from './components/OperationsPanel';
import { TableInspector } from './components/TableInspector';
import {
  RESERVATION_HOLD_LEAD_MIN,
  advanceShiftClock,
  applyReservationHolds,
  computeShiftKpis,
  countCompetingWaitlistAhead,
  estimateWalkInWait,
  findBestFitForSlot,
  findBestFitNow,
  formatTime12h,
  generateBookingCode,
  generateQueueToken,
  getImminentConflictReservation,
  getTodayDateString,
  timeToMinutes,
} from './engine/seatingEngine';
import { storageService } from './services/storageService';
import type {
  DiningStage,
  Reservation,
  RestaurantState,
  WaitlistEntry,
  ZoneId,
} from './types';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info';
}

type HostMobileSection = 'floor' | 'reservations' | 'waitlist';

export default function App() {
  const [state, setState] = useState<RestaurantState>(() =>
    storageService.loadState()
  );
  const [activeView, setActiveView] = useState<ActiveView>('host');
  const [guestSubTab, setGuestSubTab] = useState<GuestSubTab>('queue');
  const [activeQueuePassId, setActiveQueuePassId] = useState<string | null>(null);
  const [hostMobileSection, setHostMobileSection] =
    useState<HostMobileSection>('floor');
  const [operationsTab, setOperationsTab] =
    useState<OperationsTab>('reservations');

  const [selectedZone, setSelectedZone] = useState<ZoneId | 'all'>('all');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [highlightedTableIds, setHighlightedTableIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [kioskLocked, setKioskLocked] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const shiftDate = useMemo(() => getTodayDateString(), []);

  useEffect(() => {
    storageService.saveState(state);
  }, [state]);

  const showToast = useCallback((text: string, tone: 'success' | 'info' = 'success') => {
    const id = Date.now();
    setToast({ id, text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const kpis = useMemo(
    () => computeShiftKpis(state, shiftDate),
    [state, shiftDate]
  );

  const notifiedCount = useMemo(
    () => state.waitlist.filter((w) => w.status === 'notified').length,
    [state.waitlist]
  );

  const upcomingReservationsCount = useMemo(
    () => state.reservations.filter((r) => r.status === 'confirmed').length,
    [state.reservations]
  );

  const selectedTable = useMemo(
    () => state.tables.find((t) => t.id === selectedTableId) ?? null,
    [state.tables, selectedTableId]
  );

  const getLabels = useCallback(
    (tableIds: string[], tables = state.tables) =>
      tableIds
        .map((id) => tables.find((t) => t.id === id)?.label)
        .filter(Boolean)
        .join(' + '),
    [state.tables]
  );

  const handleSelectHostMobileSection = useCallback(
    (section: HostMobileSection) => {
      setHostMobileSection(section);
      if (section === 'reservations' || section === 'waitlist') {
        setOperationsTab(section);
      }
    },
    []
  );

  // Seat a walk-in party directly at specified table(s) with 90-min conflict guard
  const handleSeatWalkInAtTable = useCallback(
    (tableIds: string[], guestName: string, partySize: number): { ok: boolean; error?: string } => {
      for (const id of tableIds) {
        const conflict = getImminentConflictReservation(
          id,
          state.reservations,
          shiftDate,
          state.shiftTime
        );
        if (conflict) {
          const tableLabel = state.tables.find((t) => t.id === id)?.label ?? 'Table';
          const err = `90-min conflict guard: ${tableLabel} is reserved for ${conflict.guestName} (${conflict.code}) at ${formatTime12h(conflict.timeSlot)}.`;
          showToast(err, 'info');
          return { ok: false, error: err };
        }
      }

      const now = Date.now();
      const labels = getLabels(tableIds);
      setState((prev) => {
        const affectedWaitlistIds = new Set(
          prev.tables
            .filter((t) => tableIds.includes(t.id) && t.currentWaitlistId)
            .map((t) => t.currentWaitlistId!)
        );

        const nextTables = prev.tables.map((t) => {
          if (tableIds.includes(t.id)) {
            const partners = tableIds.filter((id) => id !== t.id);
            return {
              ...t,
              status: 'seated' as const,
              diningStage: 'just_seated' as const,
              seatedAt: now,
              currentGuestName: guestName,
              currentPartySize: partySize,
              currentReservationId: undefined,
              currentWaitlistId: undefined,
              combinedWith: partners.length > 0 ? partners : undefined,
            };
          }
          if (
            t.status === 'reserved' &&
            t.currentWaitlistId &&
            affectedWaitlistIds.has(t.currentWaitlistId)
          ) {
            return {
              ...t,
              status: 'available' as const,
              currentWaitlistId: undefined,
              currentGuestName: undefined,
              currentPartySize: undefined,
              combinedWith: undefined,
            };
          }
          return t;
        });

        const nextWaitlist =
          affectedWaitlistIds.size > 0
            ? prev.waitlist.map((w) =>
                affectedWaitlistIds.has(w.id) && w.status === 'notified'
                  ? {
                      ...w,
                      status: 'waiting' as const,
                      notifiedAt: undefined,
                      notifiedTableIds: undefined,
                    }
                  : w
              )
            : prev.waitlist;

        return {
          ...prev,
          tables: nextTables,
          waitlist: nextWaitlist,
          coversServedToday: prev.coversServedToday + partySize,
        };
      });
      showToast(`Seated ${guestName} (${partySize}) at ${labels}.`);
      return { ok: true };
    },
    [state.reservations, state.tables, state.shiftTime, shiftDate, getLabels, showToast]
  );

  // Update dining stage across a table and any combined partner tables
  const handleSetDiningStage = useCallback(
    (tableId: string, stage: DiningStage) => {
      setState((prev) => {
        const target = prev.tables.find((t) => t.id === tableId);
        if (!target) return prev;
        const groupIds = new Set([tableId, ...(target.combinedWith ?? [])]);
        return {
          ...prev,
          tables: prev.tables.map((t) =>
            groupIds.has(t.id) ? { ...t, diningStage: stage } : t
          ),
        };
      });
    },
    []
  );

  // Move seated table (and combined partners) into Needs Cleaning; complete any linked reservation
  const handleMarkCleaning = useCallback(
    (tableId: string) => {
      const targetNow = state.tables.find((t) => t.id === tableId);
      if (!targetNow) return;
      const groupIdsNow = new Set([tableId, ...(targetNow.combinedWith ?? [])]);
      const labelSummary = state.tables
        .filter((t) => groupIdsNow.has(t.id))
        .map((t) => t.label)
        .join(' + ');

      setState((prev) => {
        const target = prev.tables.find((t) => t.id === tableId);
        if (!target) return prev;
        const groupIds = new Set([tableId, ...(target.combinedWith ?? [])]);
        const linkedResId = target.currentReservationId;

        return {
          ...prev,
          tables: prev.tables.map((t) =>
            groupIds.has(t.id)
              ? {
                  ...t,
                  status: 'cleaning' as const,
                  diningStage: undefined,
                  seatedAt: undefined,
                  currentGuestName: undefined,
                  currentPartySize: undefined,
                  currentReservationId: undefined,
                  currentWaitlistId: undefined,
                  combinedWith: undefined,
                }
              : t
          ),
          reservations: linkedResId
            ? prev.reservations.map((r) =>
                r.id === linkedResId ? { ...r, status: 'completed' as const } : r
              )
            : prev.reservations,
        };
      });
      showToast(
        `${labelSummary || 'Table'} marked Needs Cleaning — busing buffer active.`,
        'info'
      );
    },
    [state.tables, showToast]
  );

  // Clear cleaning status (or release hold) so table returns to Available,
  // keeping Floor Plan, Waitlist holds, and imminent Reservations 100% consistent.
  const handleMarkReady = useCallback(
    (tableId: string) => {
      const target = state.tables.find((t) => t.id === tableId);
      const label = target?.label ?? 'Table';
      const linkedWaitlistId = target?.currentWaitlistId;

      const idsToRelease = new Set<string>([tableId]);
      if (linkedWaitlistId) {
        state.tables.forEach((t) => {
          if (t.currentWaitlistId === linkedWaitlistId) {
            idsToRelease.add(t.id);
          }
        });
      }

      const cleanedTables = state.tables.map((t) =>
        idsToRelease.has(t.id)
          ? {
              ...t,
              status: 'available' as const,
              diningStage: undefined,
              seatedAt: undefined,
              currentGuestName: undefined,
              currentPartySize: undefined,
              currentReservationId: undefined,
              currentWaitlistId: undefined,
              combinedWith: undefined,
            }
          : t
      );
      const { tables: nextTables, newlyHeldByTableId } = applyReservationHolds(
        cleanedTables,
        state.reservations,
        shiftDate,
        state.shiftTime
      );
      const heldRes = newlyHeldByTableId.get(tableId);

      setState((prev) => ({
        ...prev,
        tables: nextTables,
        waitlist: linkedWaitlistId
          ? prev.waitlist.map((w) =>
              w.id === linkedWaitlistId && w.status === 'notified'
                ? {
                    ...w,
                    status: 'waiting' as const,
                    notifiedAt: undefined,
                    notifiedTableIds: undefined,
                  }
                : w
            )
          : prev.waitlist,
      }));

      if (heldRes) {
        showToast(
          `Table ${label} is clean and now held for ${heldRes.guestName} (${formatTime12h(heldRes.timeSlot)}).`,
          'info'
        );
      } else {
        showToast(`Table ${label} is clean and available for seating.`);
      }
    },
    [state.tables, state.reservations, state.shiftTime, shiftDate, showToast]
  );

  // Create reservation (used by both Host Stand and Guest Portal) with 90-min conflict guard
  const handleCreateReservation = useCallback(
    (
      input: NewReservationInput
    ): { ok: boolean; reservation?: Reservation; error?: string } => {
      const suggestion = findBestFitForSlot(
        state.tables,
        state.reservations,
        input.partySize,
        input.zonePreference,
        input.date,
        input.timeSlot,
        shiftDate,
        state.shiftTime,
        { strictZone: input.zonePreference !== 'any' }
      );

      if (!suggestion) {
        return {
          ok: false,
          error:
            'No available table or combinable pair fits this party within the 90-minute window.',
        };
      }

      const existingCodes = new Set(state.reservations.map((r) => r.code));
      const newRes: Reservation = {
        id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: generateBookingCode(existingCodes),
        guestName: input.guestName,
        phone: input.phone,
        partySize: input.partySize,
        date: input.date,
        timeSlot: input.timeSlot,
        zonePreference:
          input.zonePreference === 'any' ? suggestion.zone : input.zonePreference,
        assignedTableIds: suggestion.tableIds,
        status: 'confirmed',
        tags: input.tags,
        notes: input.notes,
        createdAt: Date.now(),
      };

      const shouldHoldNow =
        input.date === shiftDate &&
        timeToMinutes(input.timeSlot) <=
          timeToMinutes(state.shiftTime) + RESERVATION_HOLD_LEAD_MIN;

      setState((prev) => ({
        ...prev,
        reservations: [newRes, ...prev.reservations],
        tables: shouldHoldNow
          ? prev.tables.map((t) => {
              if (!suggestion.tableIds.includes(t.id) || t.status !== 'available') {
                return t;
              }
              const partners = suggestion.tableIds.filter((id) => id !== t.id);
              return {
                ...t,
                status: 'reserved' as const,
                currentReservationId: newRes.id,
                currentWaitlistId: undefined,
                currentGuestName: newRes.guestName,
                currentPartySize: newRes.partySize,
                combinedWith: partners.length > 0 ? partners : undefined,
              };
            })
          : prev.tables,
      }));

      showToast(
        `Confirmed ${newRes.code} for ${newRes.guestName} (${suggestion.labels.join(' + ')}) at ${formatTime12h(newRes.timeSlot)}.`
      );
      return { ok: true, reservation: newRes };
    },
    [state.tables, state.reservations, state.shiftTime, shiftDate, showToast]
  );

  // Seat a confirmed reservation using its held/assigned table(s) first, or current best-fit match
  const handleSeatReservation = useCallback(
    (reservationId: string) => {
      const res = state.reservations.find((r) => r.id === reservationId);
      if (!res || res.status !== 'confirmed') return;

      if (res.date !== shiftDate) {
        showToast(
          `${res.guestName} is scheduled for ${res.date} — cannot seat during tonight's shift.`,
          'info'
        );
        return;
      }

      const match = findBestFitNow(
        state.tables,
        state.reservations,
        res.partySize,
        res.zonePreference,
        shiftDate,
        state.shiftTime,
        {
          excludeReservationId: res.id,
          preferredTableIds: res.assignedTableIds,
        }
      );

      if (!match) {
        showToast(
          `No open table ready yet for ${res.guestName}. Clear a cleaning table or wait for turnover.`,
          'info'
        );
        return;
      }

      const now = Date.now();
      setState((prev) => {
        const nextTables = prev.tables.map((t) => {
          // Release any old table that was held for this reservation if reassigned
          if (
            t.status === 'reserved' &&
            t.currentReservationId === res.id &&
            !match.tableIds.includes(t.id)
          ) {
            return {
              ...t,
              status: 'available' as const,
              currentReservationId: undefined,
              currentWaitlistId: undefined,
              currentGuestName: undefined,
              currentPartySize: undefined,
              combinedWith: undefined,
            };
          }

          if (match.tableIds.includes(t.id)) {
            const partners = match.tableIds.filter((id) => id !== t.id);
            return {
              ...t,
              status: 'seated' as const,
              diningStage: 'just_seated' as const,
              seatedAt: now,
              currentReservationId: res.id,
              currentWaitlistId: undefined,
              currentGuestName: res.guestName,
              currentPartySize: res.partySize,
              combinedWith: partners.length > 0 ? partners : undefined,
            };
          }
          return t;
        });

        return {
          ...prev,
          tables: nextTables,
          reservations: prev.reservations.map((r) =>
            r.id === res.id
              ? {
                  ...r,
                  status: 'seated' as const,
                  assignedTableIds: match.tableIds,
                  isLate: false,
                }
              : r
          ),
          coversServedToday: prev.coversServedToday + res.partySize,
        };
      });

      showToast(
        `Seated ${res.guestName} (${res.partySize}) at ${match.labels.join(' + ')}.`
      );
    },
    [state.reservations, state.tables, state.shiftTime, shiftDate, showToast]
  );

  // Mark overdue/confirmed reservation as No-Show and release held table(s)
  const handleMarkNoShow = useCallback(
    (reservationId: string) => {
      const res = state.reservations.find((r) => r.id === reservationId);
      if (!res || res.status !== 'confirmed') return;
      const releasedLabels = getLabels(res.assignedTableIds);

      setState((prev) => ({
        ...prev,
        totalNoShowsToday: prev.totalNoShowsToday + 1,
        reservations: prev.reservations.map((r) =>
          r.id === reservationId
            ? { ...r, status: 'no_show' as const, isLate: false }
            : r
        ),
        tables: prev.tables.map((t) =>
          t.status === 'reserved' && t.currentReservationId === reservationId
            ? {
                ...t,
                status: 'available' as const,
                currentReservationId: undefined,
                currentWaitlistId: undefined,
                currentGuestName: undefined,
                currentPartySize: undefined,
                combinedWith: undefined,
              }
            : t
        ),
      }));

      showToast(
        `Marked ${res.guestName} no-show — released ${releasedLabels || 'table'} back to Available.`,
        'info'
      );
    },
    [state.reservations, getLabels, showToast]
  );

  // Cancel reservation (Host or Guest self-service) and release held table(s)
  const handleCancelReservation = useCallback(
    (reservationId: string) => {
      const res = state.reservations.find((r) => r.id === reservationId);
      if (!res || res.status !== 'confirmed') return;

      setState((prev) => ({
        ...prev,
        reservations: prev.reservations.map((r) =>
          r.id === reservationId
            ? { ...r, status: 'cancelled' as const, isLate: false }
            : r
        ),
        tables: prev.tables.map((t) =>
          t.status === 'reserved' && t.currentReservationId === reservationId
            ? {
                ...t,
                status: 'available' as const,
                currentReservationId: undefined,
                currentWaitlistId: undefined,
                currentGuestName: undefined,
                currentPartySize: undefined,
                combinedWith: undefined,
              }
            : t
        ),
      }));

      showToast(`Cancelled reservation ${res.code} (${res.guestName}).`, 'info');
    },
    [state.reservations, showToast]
  );

  // Waitlist actions (shared by Host Stand & Guest Self-Join Live Queue)
  const handleAddWaitlist = useCallback(
    (input: NewWaitlistInput): WaitlistEntry => {
      const waitingOnly = state.waitlist.filter((w) => w.status === 'waiting');
      const ahead = countCompetingWaitlistAhead(
        waitingOnly,
        input.partySize,
        input.zonePreference
      );
      const est = estimateWalkInWait(
        state.tables,
        state.reservations,
        input.partySize,
        input.zonePreference,
        shiftDate,
        state.shiftTime,
        ahead
      );

      const newEntry: WaitlistEntry = {
        id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        token: generateQueueToken(state.waitlist),
        guestName: input.guestName,
        phone: input.phone,
        partySize: input.partySize,
        zonePreference: input.zonePreference,
        quotedWaitMin: est.minutes,
        joinedAt: Date.now(),
        status: 'waiting',
        notes: input.notes,
      };

      setState((prev) => ({
        ...prev,
        waitlist: [...prev.waitlist, newEntry],
      }));

      showToast(
        `Issued ${newEntry.token} for ${input.guestName} (${input.partySize}) — ${
          est.minutes === 0 ? 'ready now' : `~${est.minutes}m wait`
        }.`
      );

      return newEntry;
    },
    [state.waitlist, state.tables, state.reservations, state.shiftTime, shiftDate, showToast]
  );

  // Host Stand "Call / Notify Guest" — holds Best-Fit table(s) for 5-min hold
  const handleNotifyWaitlist = useCallback(
    (waitlistId: string, tableIds: string[]) => {
      const entry = state.waitlist.find((w) => w.id === waitlistId);
      if (!entry || entry.status !== 'waiting' || tableIds.length === 0) return;

      // Verify tables are still available and conflict-free
      for (const id of tableIds) {
        const table = state.tables.find((t) => t.id === id);
        if (!table || table.status !== 'available') {
          showToast(
            `Table ${table?.label ?? ''} is no longer open. Pick another available match.`,
            'info'
          );
          return;
        }
        const conflict = getImminentConflictReservation(
          id,
          state.reservations,
          shiftDate,
          state.shiftTime
        );
        if (conflict) {
          showToast(
            `90-min conflict guard: ${table.label} is needed for ${conflict.guestName} at ${formatTime12h(conflict.timeSlot)}.`,
            'info'
          );
          return;
        }
      }

      const now = Date.now();
      const labels = getLabels(tableIds);

      setState((prev) => ({
        ...prev,
        waitlist: prev.waitlist.map((w) =>
          w.id === waitlistId
            ? {
                ...w,
                status: 'notified' as const,
                notifiedAt: now,
                notifiedTableIds: tableIds,
              }
            : w
        ),
        tables: prev.tables.map((t) => {
          if (!tableIds.includes(t.id)) return t;
          const partners = tableIds.filter((id) => id !== t.id);
          return {
            ...t,
            status: 'reserved' as const,
            currentReservationId: undefined,
            currentWaitlistId: entry.id,
            currentGuestName: entry.guestName,
            currentPartySize: entry.partySize,
            combinedWith: partners.length > 0 ? partners : undefined,
          };
        }),
      }));

      showToast(
        `Notified ${entry.guestName} (${entry.token}) — Table ${labels} ready (5-min hold).`
      );
    },
    [state.waitlist, state.tables, state.reservations, state.shiftTime, shiftDate, getLabels, showToast]
  );

  // Release a notified waitlist guest (No-Show / Release) and free held tables cleanly
  const handleReleaseNotifiedWaitlist = useCallback(
    (waitlistId: string) => {
      const entry = state.waitlist.find((w) => w.id === waitlistId);
      if (!entry) return;
      const heldIds = entry.notifiedTableIds ?? [];
      const releasedLabels = getLabels(heldIds);

      const freedTables = state.tables.map((t) =>
        t.status === 'reserved' && t.currentWaitlistId === waitlistId
          ? {
              ...t,
              status: 'available' as const,
              currentReservationId: undefined,
              currentWaitlistId: undefined,
              currentGuestName: undefined,
              currentPartySize: undefined,
              combinedWith: undefined,
            }
          : t
      );

      const { tables: syncedTables } = applyReservationHolds(
        freedTables,
        state.reservations,
        shiftDate,
        state.shiftTime
      );

      setState((prev) => ({
        ...prev,
        tables: syncedTables,
        waitlist: prev.waitlist.map((w) =>
          w.id === waitlistId
            ? {
                ...w,
                status: 'left' as const,
                notifiedAt: undefined,
                notifiedTableIds: undefined,
              }
            : w
        ),
      }));

      showToast(
        `Released ${entry.token} (${entry.guestName}) — ${
          releasedLabels ? `Table ${releasedLabels}` : 'table'
        } back to Available.`,
        'info'
      );
    },
    [state.waitlist, state.tables, state.reservations, state.shiftTime, shiftDate, getLabels, showToast]
  );

  // Seat a waiting OR notified waitlist party
  const handleSeatWaitlist = useCallback(
    (waitlistId: string, requestedTableIds: string[]) => {
      const entry = state.waitlist.find((w) => w.id === waitlistId);
      if (!entry || (entry.status !== 'waiting' && entry.status !== 'notified')) return;

      let targetIds = requestedTableIds;
      const allValid =
        targetIds.length > 0 &&
        targetIds.every((id) => {
          const t = state.tables.find((tbl) => tbl.id === id);
          if (!t) return false;
          return (
            t.status === 'available' ||
            (t.status === 'reserved' && t.currentWaitlistId === waitlistId)
          );
        });

      if (!allValid) {
        const fallback = findBestFitNow(
          state.tables,
          state.reservations,
          entry.partySize,
          entry.zonePreference,
          shiftDate,
          state.shiftTime
        );
        if (!fallback) {
          showToast(
            `No open table currently ready for ${entry.guestName} (${entry.token}).`,
            'info'
          );
          return;
        }
        targetIds = fallback.tableIds;
      }

      const now = Date.now();
      const labels = getLabels(targetIds);

      setState((prev) => ({
        ...prev,
        waitlist: prev.waitlist.map((w) =>
          w.id === waitlistId
            ? { ...w, status: 'seated' as const, notifiedTableIds: targetIds }
            : w
        ),
        tables: prev.tables.map((t) => {
          // Release any old table held for this waitlist entry if reassigned
          if (
            t.status === 'reserved' &&
            t.currentWaitlistId === waitlistId &&
            !targetIds.includes(t.id)
          ) {
            return {
              ...t,
              status: 'available' as const,
              currentWaitlistId: undefined,
              currentGuestName: undefined,
              currentPartySize: undefined,
              combinedWith: undefined,
            };
          }
          if (!targetIds.includes(t.id)) return t;
          const partners = targetIds.filter((id) => id !== t.id);
          return {
            ...t,
            status: 'seated' as const,
            diningStage: 'just_seated' as const,
            seatedAt: now,
            currentGuestName: entry.guestName,
            currentPartySize: entry.partySize,
            currentReservationId: undefined,
            currentWaitlistId: undefined,
            combinedWith: partners.length > 0 ? partners : undefined,
          };
        }),
        coversServedToday: prev.coversServedToday + entry.partySize,
      }));

      showToast(
        `Seated ${entry.token} · ${entry.guestName} (${entry.partySize}) at ${labels}.`
      );
    },
    [state.waitlist, state.tables, state.reservations, state.shiftTime, shiftDate, getLabels, showToast]
  );

  // Guest self-service Leave Queue or Host Stand Remove (also frees any held table cleanly)
  const handleRemoveWaitlist = useCallback(
    (waitlistId: string) => {
      const entry = state.waitlist.find((w) => w.id === waitlistId);
      if (!entry) return;

      const hadHold = state.tables.some(
        (t) => t.status === 'reserved' && t.currentWaitlistId === waitlistId
      );

      let nextTables = state.tables;
      if (hadHold) {
        const freed = state.tables.map((t) =>
          t.status === 'reserved' && t.currentWaitlistId === waitlistId
            ? {
                ...t,
                status: 'available' as const,
                currentReservationId: undefined,
                currentWaitlistId: undefined,
                currentGuestName: undefined,
                currentPartySize: undefined,
                combinedWith: undefined,
              }
            : t
        );
        nextTables = applyReservationHolds(
          freed,
          state.reservations,
          shiftDate,
          state.shiftTime
        ).tables;
      }

      setState((prev) => ({
        ...prev,
        tables: hadHold ? nextTables : prev.tables,
        waitlist: prev.waitlist.map((w) =>
          w.id === waitlistId
            ? {
                ...w,
                status: 'left' as const,
                notifiedAt: undefined,
                notifiedTableIds: undefined,
              }
            : w
        ),
      }));

      showToast(
        hadHold
          ? `${entry.token} (${entry.guestName}) left queue — held table released.`
          : `Removed ${entry.token} (${entry.guestName}) from the queue.`,
        'info'
      );
    },
    [state.waitlist, state.tables, state.reservations, state.shiftTime, shiftDate, showToast]
  );

  // Shift clock +15m simulation
  const handleAdvanceTime = useCallback(() => {
    if (timeToMinutes(state.shiftTime) >= 23 * 60 + 45) {
      showToast('End of service day reached (11:45 PM). Use Reset Demo to start again.', 'info');
      return;
    }
    const updated = advanceShiftClock(state, shiftDate, 15);
    setState(updated);
    showToast(
      `Advanced service clock to ${formatTime12h(updated.shiftTime)} — updated dining stages & cleaning turnovers.`,
      'info'
    );
  }, [state, shiftDate, showToast]);

  // 1-Click Reset Peak Rush Demo
  const handleResetDemo = useCallback(() => {
    const fresh = storageService.resetState();
    setState(fresh);
    setSelectedTableId(null);
    setHighlightedTableIds([]);
    setSelectedZone('all');
    setActiveQueuePassId(null);
    showToast('Reset to Friday 7:45 PM Peak Dinner Rush demo.', 'info');
  }, [showToast]);

  const handleJoinQueueFromLobby = useCallback(() => {
    setGuestSubTab('queue');
    setActiveView('guest');
  }, []);

  const handleRequestViewChange = useCallback(
    (nextView: ActiveView) => {
      if (nextView === 'host' && kioskLocked) {
        setPinInput('');
        setPinError(null);
        setPinModalOpen(true);
        return;
      }
      setActiveView(nextView);
    },
    [kioskLocked]
  );

  const handleToggleKioskLock = useCallback(() => {
    if (!kioskLocked) {
      setKioskLocked(true);
      setSelectedTableId(null);
      if (activeView === 'host') {
        setActiveView('guest');
      }
      showToast('Kiosk Lock enabled — Host Stand now requires Staff PIN (1234).', 'info');
    } else {
      setPinInput('');
      setPinError(null);
      setPinModalOpen(true);
    }
  }, [kioskLocked, activeView, showToast]);

  const handleUnlockKiosk = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (pinInput.trim() !== STAFF_KIOSK_PIN) {
        setPinError('Incorrect Staff PIN. Demo PIN is 1234.');
        return;
      }
      setKioskLocked(false);
      setPinModalOpen(false);
      setPinInput('');
      setPinError(null);
      setActiveView('host');
      showToast('Staff access unlocked — Host Stand restored.');
    },
    [pinInput, showToast]
  );

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917]">
      <Header
        restaurantName={state.restaurantName}
        shiftTime={state.shiftTime}
        activeView={activeView}
        overdueCount={kpis.overdueCount}
        notifiedCount={notifiedCount}
        kioskLocked={kioskLocked}
        onChangeView={handleRequestViewChange}
        onToggleKioskLock={handleToggleKioskLock}
        onAdvanceTime={handleAdvanceTime}
        onResetDemo={handleResetDemo}
      />

      <main className="mx-auto max-w-[1440px] px-3.5 py-4 sm:px-6 sm:py-6">
        {activeView === 'host' && (
          <div className="space-y-4 sm:space-y-5">
            {/* Mobile Host Stand Sub-Tab Switcher (< lg) so hosts don't scroll past 14 tables */}
            <div
              className="grid grid-cols-3 gap-1 rounded-xl border border-[#E7E5E4] bg-[#F5F2EC] p-1 lg:hidden"
              role="tablist"
              aria-label="Host Stand sections"
            >
              <button
                type="button"
                role="tab"
                aria-selected={hostMobileSection === 'floor'}
                onClick={() => handleSelectHostMobileSection('floor')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition-colors sm:text-xs ${
                  hostMobileSection === 'floor'
                    ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Floor Plan</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={hostMobileSection === 'reservations'}
                onClick={() => handleSelectHostMobileSection('reservations')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition-colors sm:text-xs ${
                  hostMobileSection === 'reservations'
                    ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Reservations</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    kpis.overdueCount > 0
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-[#EFECE6] text-[#57534E]'
                  }`}
                >
                  {upcomingReservationsCount}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={hostMobileSection === 'waitlist'}
                onClick={() => handleSelectHostMobileSection('waitlist')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition-colors sm:text-xs ${
                  hostMobileSection === 'waitlist'
                    ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Waitlist</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    notifiedCount > 0
                      ? 'bg-[#EBF5EF] text-[#2F6F4E]'
                      : 'bg-[#EFECE6] text-[#57534E]'
                  }`}
                >
                  {kpis.activeWaitlistCount}
                </span>
              </button>
            </div>

            <div className={hostMobileSection === 'floor' ? 'block' : 'hidden lg:block'}>
              <KpiStrip kpis={kpis} />
            </div>

            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
              <div
                className={`${
                  hostMobileSection === 'floor' ? 'block' : 'hidden'
                } lg:col-span-7 lg:block xl:col-span-8`}
              >
                <FloorPlan
                  tables={state.tables}
                  reservations={state.reservations}
                  waitlist={state.waitlist}
                  shiftDate={shiftDate}
                  shiftTime={state.shiftTime}
                  selectedZone={selectedZone}
                  selectedTableId={selectedTableId}
                  highlightedTableIds={highlightedTableIds}
                  onSelectZone={setSelectedZone}
                  onSelectTable={setSelectedTableId}
                />
              </div>

              <div
                className={`${
                  hostMobileSection !== 'floor' ? 'block' : 'hidden'
                } lg:sticky lg:top-20 lg:col-span-5 lg:block xl:col-span-4`}
              >
                <OperationsPanel
                  tables={state.tables}
                  reservations={state.reservations}
                  waitlist={state.waitlist}
                  shiftDate={shiftDate}
                  shiftTime={state.shiftTime}
                  activeTab={operationsTab}
                  onChangeTab={setOperationsTab}
                  onHighlightTables={setHighlightedTableIds}
                  onSeatReservation={handleSeatReservation}
                  onMarkNoShow={handleMarkNoShow}
                  onCancelReservation={handleCancelReservation}
                  onCreateReservation={handleCreateReservation}
                  onAddWaitlist={handleAddWaitlist}
                  onNotifyWaitlist={handleNotifyWaitlist}
                  onReleaseNotifiedWaitlist={handleReleaseNotifiedWaitlist}
                  onSeatWaitlist={handleSeatWaitlist}
                  onRemoveWaitlist={handleRemoveWaitlist}
                />
              </div>
            </div>
          </div>
        )}

        {activeView === 'guest' && (
          <div className="py-1 sm:py-3">
            <GuestBookingView
              restaurantName={state.restaurantName}
              tables={state.tables}
              reservations={state.reservations}
              waitlist={state.waitlist}
              shiftDate={shiftDate}
              shiftTime={state.shiftTime}
              activeSubTab={guestSubTab}
              activeQueuePassId={activeQueuePassId}
              onChangeSubTab={setGuestSubTab}
              onSetActiveQueuePassId={setActiveQueuePassId}
              onCreateReservation={handleCreateReservation}
              onCancelReservation={handleCancelReservation}
              onAddWaitlist={handleAddWaitlist}
              onLeaveWaitlist={handleRemoveWaitlist}
              onSwitchToHost={() => handleRequestViewChange('host')}
              onSwitchToLobby={() => setActiveView('lobby')}
            />
          </div>
        )}

        {activeView === 'lobby' && (
          <div className="py-1 sm:py-3">
            <LobbyBoard
              restaurantName={state.restaurantName}
              tables={state.tables}
              reservations={state.reservations}
              waitlist={state.waitlist}
              shiftDate={shiftDate}
              shiftTime={state.shiftTime}
              onJoinQueueOnPhone={handleJoinQueueFromLobby}
            />
          </div>
        )}
      </main>

      {/* Slide-over Table Inspector Drawer */}
      <TableInspector
        table={selectedTable}
        allTables={state.tables}
        reservations={state.reservations}
        waitlist={state.waitlist}
        shiftDate={shiftDate}
        shiftTime={state.shiftTime}
        onClose={() => setSelectedTableId(null)}
        onSeatWalkInAtTable={handleSeatWalkInAtTable}
        onSetDiningStage={handleSetDiningStage}
        onMarkCleaning={handleMarkCleaning}
        onMarkReady={handleMarkReady}
        onSeatReservation={handleSeatReservation}
        onMarkNoShow={handleMarkNoShow}
        onSeatWaitlist={handleSeatWaitlist}
        onReleaseNotifiedWaitlist={handleReleaseNotifiedWaitlist}
      />

      {/* Staff PIN Unlock Modal (RBAC Kiosk Guard) */}
      {pinModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-pin-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#92400E]">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="staff-pin-title" className="text-base font-semibold text-[#1C1917]">
                    Staff Access Required
                  </h2>
                  <p className="text-xs text-[#57534E]">
                    Enter Staff PIN to unlock Host Stand controls.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                aria-label="Close staff PIN dialog"
                className="rounded-lg p-1 text-[#78716C] hover:bg-[#F5F2EC] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUnlockKiosk} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="staff-pin-input"
                  className="mb-1 block text-xs font-medium text-[#57534E]"
                >
                  Staff PIN
                </label>
                <input
                  id="staff-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  maxLength={8}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError(null);
                  }}
                  placeholder="Enter 4-digit PIN"
                  className="w-full rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] px-3 py-2 text-sm tracking-widest text-[#1C1917] focus:border-[#B45309] focus:bg-[#FFFFFF] focus:outline-none"
                />
                {pinError && (
                  <p className="mt-1 text-xs font-medium text-[#B91C1C]">{pinError}</p>
                )}
              </div>

              <div className="flex items-center gap-1.5 rounded-lg bg-[#F5F2EC] px-3 py-2 text-[11px] text-[#57534E]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#2F6F4E]" aria-hidden="true" />
                <span>
                  Demo Staff PIN: <strong className="font-semibold text-[#1C1917]">1234</strong>
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPinModalOpen(false)}
                  className="rounded-lg border border-[#E7E5E4] px-3 py-2 text-xs font-medium text-[#57534E] hover:bg-[#FAF8F5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#1C1917] px-4 py-2 text-xs font-semibold text-[#FAF8F5] hover:bg-[#292524]"
                >
                  Unlock Host Stand
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Accessible Live Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-2.5 rounded-xl border border-[#292524] bg-[#1C1917] px-4 py-3 text-xs font-medium text-[#FAF8F5] shadow-lg"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#6EE7B7]" aria-hidden="true" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[#FCD34D]" aria-hidden="true" />
          )}
          <span className="leading-snug">{toast.text}</span>
        </div>
      )}
    </div>
  );
}

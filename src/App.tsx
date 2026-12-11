import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { FloorPlan } from './components/FloorPlan';
import { GuestBookingView } from './components/GuestBookingView';
import { Header, type ActiveView } from './components/Header';
import { KpiStrip } from './components/KpiStrip';
import {
  OperationsPanel,
  type NewReservationInput,
  type NewWaitlistInput,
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
  getImminentConflictReservation,
  getTodayDateString,
  timeToMinutes,
} from './engine/seatingEngine';
import { storageService } from './services/storageService';
import type { DiningStage, Reservation, RestaurantState, ZoneId } from './types';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info';
}

export default function App() {
  const [state, setState] = useState<RestaurantState>(() =>
    storageService.loadState()
  );
  const [activeView, setActiveView] = useState<ActiveView>('host');
  const [selectedZone, setSelectedZone] = useState<ZoneId | 'all'>('all');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [highlightedTableIds, setHighlightedTableIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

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
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const kpis = useMemo(
    () => computeShiftKpis(state, shiftDate),
    [state, shiftDate]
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
        const nextTables = prev.tables.map((t) => {
          if (!tableIds.includes(t.id)) return t;
          const partners = tableIds.filter((id) => id !== t.id);
          return {
            ...t,
            status: 'seated' as const,
            diningStage: 'just_seated' as const,
            seatedAt: now,
            currentGuestName: guestName,
            currentPartySize: partySize,
            currentReservationId: undefined,
            combinedWith: partners.length > 0 ? partners : undefined,
          };
        });
        return {
          ...prev,
          tables: nextTables,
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

  // Clear cleaning status (or orphaned reserved state) so table returns to Available,
  // or immediately transitions to Reserved if an imminent reservation (< 30m) is assigned here.
  const handleMarkReady = useCallback(
    (tableId: string) => {
      const label = state.tables.find((t) => t.id === tableId)?.label ?? 'Table';
      const cleanedTables = state.tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              status: 'available' as const,
              diningStage: undefined,
              seatedAt: undefined,
              currentGuestName: undefined,
              currentPartySize: undefined,
              currentReservationId: undefined,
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

  // Create reservation (used by both Host Stand and Guest Booking) with 90-min conflict guard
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

  // Waitlist actions
  const handleAddWaitlist = useCallback(
    (input: NewWaitlistInput) => {
      const activeWaitlist = state.waitlist.filter((w) => w.status === 'waiting');
      const ahead = countCompetingWaitlistAhead(
        activeWaitlist,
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

      setState((prev) => ({
        ...prev,
        waitlist: [
          ...prev.waitlist,
          {
            id: `wl-${Date.now()}`,
            guestName: input.guestName,
            phone: input.phone,
            partySize: input.partySize,
            zonePreference: input.zonePreference,
            quotedWaitMin: est.minutes,
            joinedAt: Date.now(),
            status: 'waiting',
            notes: input.notes,
          },
        ],
      }));

      showToast(
        `Added ${input.guestName} (${input.partySize}) to waitlist — quoted ${
          est.minutes === 0 ? 'immediate seating' : `~${est.minutes}m`
        }.`
      );
    },
    [state.waitlist, state.tables, state.reservations, state.shiftTime, shiftDate, showToast]
  );

  const handleSeatWaitlist = useCallback(
    (waitlistId: string, tableIds: string[]) => {
      const entry = state.waitlist.find((w) => w.id === waitlistId);
      if (!entry || entry.status !== 'waiting') return;
      const now = Date.now();

      setState((prev) => ({
        ...prev,
        waitlist: prev.waitlist.map((w) =>
          w.id === waitlistId ? { ...w, status: 'seated' as const } : w
        ),
        tables: prev.tables.map((t) => {
          if (!tableIds.includes(t.id)) return t;
          const partners = tableIds.filter((id) => id !== t.id);
          return {
            ...t,
            status: 'seated' as const,
            diningStage: 'just_seated' as const,
            seatedAt: now,
            currentGuestName: entry.guestName,
            currentPartySize: entry.partySize,
            currentReservationId: undefined,
            combinedWith: partners.length > 0 ? partners : undefined,
          };
        }),
        coversServedToday: prev.coversServedToday + entry.partySize,
      }));

      showToast(
        `Seated walk-in ${entry.guestName} (${entry.partySize}) at ${getLabels(tableIds)}.`
      );
    },
    [state.waitlist, getLabels, showToast]
  );

  const handleRemoveWaitlist = useCallback(
    (waitlistId: string) => {
      const entry = state.waitlist.find((w) => w.id === waitlistId);
      setState((prev) => ({
        ...prev,
        waitlist: prev.waitlist.map((w) =>
          w.id === waitlistId ? { ...w, status: 'left' as const } : w
        ),
      }));
      if (entry) {
        showToast(`Removed ${entry.guestName} from the waitlist.`, 'info');
      }
    },
    [state.waitlist, showToast]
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
    showToast('Reset to Friday 7:45 PM Peak Dinner Rush demo.', 'info');
  }, [showToast]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917]">
      <Header
        restaurantName={state.restaurantName}
        shiftTime={state.shiftTime}
        activeView={activeView}
        overdueCount={kpis.overdueCount}
        onChangeView={setActiveView}
        onAdvanceTime={handleAdvanceTime}
        onResetDemo={handleResetDemo}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6">
        {activeView === 'host' ? (
          <div className="space-y-5">
            <KpiStrip kpis={kpis} />

            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
              <div className="lg:col-span-7 xl:col-span-8">
                <FloorPlan
                  tables={state.tables}
                  reservations={state.reservations}
                  shiftDate={shiftDate}
                  shiftTime={state.shiftTime}
                  selectedZone={selectedZone}
                  selectedTableId={selectedTableId}
                  highlightedTableIds={highlightedTableIds}
                  onSelectZone={setSelectedZone}
                  onSelectTable={setSelectedTableId}
                />
              </div>

              <div className="lg:sticky lg:top-20 lg:col-span-5 xl:col-span-4">
                <OperationsPanel
                  tables={state.tables}
                  reservations={state.reservations}
                  waitlist={state.waitlist}
                  shiftDate={shiftDate}
                  shiftTime={state.shiftTime}
                  onHighlightTables={setHighlightedTableIds}
                  onSeatReservation={handleSeatReservation}
                  onMarkNoShow={handleMarkNoShow}
                  onCancelReservation={handleCancelReservation}
                  onCreateReservation={handleCreateReservation}
                  onAddWaitlist={handleAddWaitlist}
                  onSeatWaitlist={handleSeatWaitlist}
                  onRemoveWaitlist={handleRemoveWaitlist}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="py-2 sm:py-4">
            <GuestBookingView
              restaurantName={state.restaurantName}
              tables={state.tables}
              reservations={state.reservations}
              shiftDate={shiftDate}
              shiftTime={state.shiftTime}
              onCreateReservation={handleCreateReservation}
              onCancelReservation={handleCancelReservation}
              onSwitchToHost={() => setActiveView('host')}
            />
          </div>
        )}
      </main>

      {/* Slide-over Table Inspector Drawer */}
      <TableInspector
        table={selectedTable}
        allTables={state.tables}
        reservations={state.reservations}
        shiftDate={shiftDate}
        shiftTime={state.shiftTime}
        onClose={() => setSelectedTableId(null)}
        onSeatWalkInAtTable={handleSeatWalkInAtTable}
        onSetDiningStage={handleSetDiningStage}
        onMarkCleaning={handleMarkCleaning}
        onMarkReady={handleMarkReady}
        onSeatReservation={handleSeatReservation}
        onMarkNoShow={handleMarkNoShow}
      />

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

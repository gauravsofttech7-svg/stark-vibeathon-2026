import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  Clock,
  Link2,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  SERVICE_SLOTS,
  ZONE_LABELS,
  countCompetingWaitlistAhead,
  estimateWalkInWait,
  findBestFitForSlot,
  findBestFitNow,
  formatTime12h,
  isReservationOverdue,
  isSlotInPast,
  timeToMinutes,
} from '../engine/seatingEngine';
import type {
  Reservation,
  RestaurantTable,
  SpecialTag,
  WaitlistEntry,
  ZoneId,
} from '../types';

const ALL_TAGS: SpecialTag[] = [
  'Birthday',
  'Anniversary',
  'Wheelchair',
  'High Chair',
  'Allergy',
  'VIP',
];

export interface NewReservationInput {
  guestName: string;
  phone: string;
  partySize: number;
  date: string;
  timeSlot: string;
  zonePreference: ZoneId | 'any';
  tags: SpecialTag[];
  notes?: string;
}

export interface NewWaitlistInput {
  guestName: string;
  phone: string;
  partySize: number;
  zonePreference: ZoneId | 'any';
  notes?: string;
}

export type OperationsTab = 'reservations' | 'waitlist';

interface OperationsPanelProps {
  tables: RestaurantTable[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  shiftDate: string;
  shiftTime: string;
  activeTab: OperationsTab;
  onChangeTab: (tab: OperationsTab) => void;
  onHighlightTables: (tableIds: string[]) => void;
  onSeatReservation: (reservationId: string) => void;
  onMarkNoShow: (reservationId: string) => void;
  onCancelReservation: (reservationId: string) => void;
  onCreateReservation: (input: NewReservationInput) => { ok: boolean; error?: string };
  onAddWaitlist: (input: NewWaitlistInput) => WaitlistEntry;
  onNotifyWaitlist: (waitlistId: string, tableIds: string[]) => void;
  onReleaseNotifiedWaitlist: (waitlistId: string) => void;
  onSeatWaitlist: (waitlistId: string, tableIds: string[]) => void;
  onRemoveWaitlist: (waitlistId: string) => void;
}

export function OperationsPanel({
  tables,
  reservations,
  waitlist,
  shiftDate,
  shiftTime,
  activeTab,
  onChangeTab,
  onHighlightTables,
  onSeatReservation,
  onMarkNoShow,
  onCancelReservation,
  onCreateReservation,
  onAddWaitlist,
  onNotifyWaitlist,
  onReleaseNotifiedWaitlist,
  onSeatWaitlist,
  onRemoveWaitlist,
}: OperationsPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [resFilter, setResFilter] = useState<'upcoming' | 'seated' | 'all'>('upcoming');

  // Add Reservation inline form state
  const [showAddRes, setShowAddRes] = useState(false);
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resPartySize, setResPartySize] = useState(4);
  const [resTimeSlot, setResTimeSlot] = useState<string>('20:00');
  const [resZone, setResZone] = useState<ZoneId | 'any'>('any');
  const [resTags, setResTags] = useState<SpecialTag[]>([]);
  const [resNotes, setResNotes] = useState('');
  const [resError, setResError] = useState('');

  // Add Walk-In inline form state
  const [showAddWalkIn, setShowAddWalkIn] = useState(false);
  const [wlName, setWlName] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlPartySize, setWlPartySize] = useState(2);
  const [wlZone, setWlZone] = useState<ZoneId | 'any'>('any');
  const [wlNotes, setWlNotes] = useState('');
  const [wlError, setWlError] = useState('');

  const notifiedWaitlist = useMemo(
    () =>
      waitlist
        .filter((w) => w.status === 'notified')
        .sort((a, b) => (a.notifiedAt ?? a.joinedAt) - (b.notifiedAt ?? b.joinedAt)),
    [waitlist]
  );

  const waitingWaitlist = useMemo(
    () => waitlist.filter((w) => w.status === 'waiting'),
    [waitlist]
  );

  const activeWaitlist = useMemo(
    () => [...notifiedWaitlist, ...waitingWaitlist],
    [notifiedWaitlist, waitingWaitlist]
  );

  const overdueReservations = useMemo(
    () =>
      reservations.filter((r) => isReservationOverdue(r, shiftDate, shiftTime)),
    [reservations, shiftDate, shiftTime]
  );

  const upcomingCount = useMemo(
    () => reservations.filter((r) => r.status === 'confirmed').length,
    [reservations]
  );

  const filteredReservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reservations
      .filter((r) => {
        if (resFilter === 'upcoming' && r.status !== 'confirmed') return false;
        if (resFilter === 'seated' && r.status !== 'seated') return false;
        if (!q) return true;
        return (
          r.guestName.toLowerCase().includes(q) ||
          r.code.toLowerCase().includes(q) ||
          r.phone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Put overdue first, then by date/timeSlot
        const aOverdue = isReservationOverdue(a, shiftDate, shiftTime) ? 0 : 1;
        const bOverdue = isReservationOverdue(b, shiftDate, shiftTime) ? 0 : 1;
        if (aOverdue !== bOverdue) return aOverdue - bOverdue;
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.timeSlot.localeCompare(b.timeSlot);
      });
  }, [reservations, resFilter, searchQuery, shiftDate, shiftTime]);

  const upcomingHostSlots = useMemo(
    () =>
      SERVICE_SLOTS.filter(
        (slot) => !isSlotInPast(shiftDate, slot, shiftDate, shiftTime)
      ),
    [shiftDate, shiftTime]
  );

  const effectiveResTimeSlot = useMemo(() => {
    if (upcomingHostSlots.includes(resTimeSlot as (typeof SERVICE_SLOTS)[number])) {
      return resTimeSlot;
    }
    return upcomingHostSlots[0] ?? '';
  }, [upcomingHostSlots, resTimeSlot]);

  // Live Best-Fit Preview for the Add Reservation form
  const resBestFitPreview = useMemo(() => {
    if (!showAddRes || !effectiveResTimeSlot) return null;
    return findBestFitForSlot(
      tables,
      reservations,
      resPartySize,
      resZone,
      shiftDate,
      effectiveResTimeSlot,
      shiftDate,
      shiftTime,
      { strictZone: resZone !== 'any' }
    );
  }, [
    showAddRes,
    tables,
    reservations,
    resPartySize,
    resZone,
    shiftDate,
    effectiveResTimeSlot,
    shiftTime,
  ]);

  // Live Wait Estimate Preview for the Add Walk-In form
  const walkInPreview = useMemo(() => {
    if (!showAddWalkIn) return null;
    const ahead = countCompetingWaitlistAhead(waitingWaitlist, wlPartySize, wlZone);
    return estimateWalkInWait(
      tables,
      reservations,
      wlPartySize,
      wlZone,
      shiftDate,
      shiftTime,
      ahead
    );
  }, [showAddWalkIn, waitingWaitlist, tables, reservations, wlPartySize, wlZone, shiftDate, shiftTime]);

  const toggleTag = (tag: SpecialTag) => {
    setResTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmitReservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveResTimeSlot) {
      setResError('Dinner service slots for tonight have passed.');
      return;
    }
    const trimmedName = resName.trim();
    const trimmedPhone = resPhone.trim();
    if (trimmedName.length < 2) {
      setResError('Enter the guest name (at least 2 characters).');
      return;
    }
    if (trimmedPhone.replace(/\D/g, '').length < 7) {
      setResError('Enter a valid phone number (at least 7 digits).');
      return;
    }
    const result = onCreateReservation({
      guestName: trimmedName,
      phone: trimmedPhone,
      partySize: resPartySize,
      date: shiftDate,
      timeSlot: effectiveResTimeSlot,
      zonePreference: resZone,
      tags: resTags,
      notes: resNotes.trim() || undefined,
    });
    if (!result.ok) {
      setResError(result.error ?? 'No table available for this time window.');
      return;
    }
    setResName('');
    setResPhone('');
    setResPartySize(4);
    setResZone('any');
    setResTags([]);
    setResNotes('');
    setResError('');
    setShowAddRes(false);
  };

  const handleSubmitWalkIn = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = wlName.trim();
    const trimmedPhone = wlPhone.trim();
    if (trimmedName.length < 2) {
      setWlError('Enter the guest name (at least 2 characters).');
      return;
    }
    if (trimmedPhone.replace(/\D/g, '').length < 7) {
      setWlError('Enter a contact phone number for table alerts.');
      return;
    }
    onAddWaitlist({
      guestName: trimmedName,
      phone: trimmedPhone,
      partySize: wlPartySize,
      zonePreference: wlZone,
      notes: wlNotes.trim() || undefined,
    });
    setWlName('');
    setWlPhone('');
    setWlPartySize(2);
    setWlZone('any');
    setWlNotes('');
    setWlError('');
    setShowAddWalkIn(false);
  };

  const getTableLabels = (ids: string[]) =>
    ids
      .map((id) => tables.find((t) => t.id === id)?.label)
      .filter(Boolean)
      .join(' + ');

  return (
    <aside
      aria-label="Reservations and waitlist operations"
      className="flex flex-col rounded-xl border border-[#E7E5E4] bg-[#FFFFFF]"
    >
      {/* Tab Header (desktop side-by-side; mobile uses the Host Stand sub-tab bar) */}
      <div className="hidden items-center border-b border-[#E7E5E4] p-2 lg:flex">
        <div className="grid w-full grid-cols-2 gap-1 rounded-lg bg-[#F5F2EC] p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'reservations'}
            onClick={() => onChangeTab('reservations')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
              activeTab === 'reservations'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reservations</span>
            <span className="rounded-full bg-[#EFECE6] px-1.5 py-0.5 text-[10px] text-[#57534E] tabular-nums">
              {upcomingCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'waitlist'}
            onClick={() => onChangeTab('waitlist')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
              activeTab === 'waitlist'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Waitlist</span>
            <span className="rounded-full bg-[#EFECE6] px-1.5 py-0.5 text-[10px] text-[#57534E] tabular-nums">
              {activeWaitlist.length}
            </span>
          </button>
        </div>
      </div>

      {/* RESERVATIONS TAB */}
      {activeTab === 'reservations' && (
        <div className="flex flex-col p-4">
          {/* Overdue 15-Min Grace Period Alert Banner */}
          {overdueReservations.length > 0 && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]"
                  aria-hidden="true"
                />
                <div className="flex-1">
                  <p className="text-xs font-semibold text-[#991B1B]">
                    {overdueReservations.length} overdue{' '}
                    {overdueReservations.length === 1 ? 'reservation' : 'reservations'} past
                    15-min grace
                  </p>
                  {overdueReservations.map((res) => {
                    const lateMin =
                      timeToMinutes(shiftTime) - timeToMinutes(res.timeSlot);
                    return (
                      <div
                        key={res.id}
                        className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-2 border border-[#FECACA]"
                      >
                        <div className="text-xs">
                          <span className="font-semibold text-[#1C1917]">
                            {res.guestName}
                          </span>{' '}
                          <span className="text-[#57534E]">
                            ({res.partySize} · {getTableLabels(res.assignedTableIds)})
                          </span>
                          <p className="text-[11px] font-medium text-[#B91C1C]">
                            {lateMin}m late ({formatTime12h(res.timeSlot)})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onMarkNoShow(res.id)}
                          className="rounded-md bg-[#B91C1C] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#991B1B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                        >
                          Mark No-Show &amp; Release
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Search & New Reservation Controls */}
          <div className="flex items-center gap-2">
            <search className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guest or code..."
                aria-label="Search reservations by guest name, code, or phone"
                className="w-full rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] py-2 pl-8 pr-3 text-xs text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
              />
            </search>
            <button
              type="button"
              onClick={() => {
                setShowAddRes((prev) => !prev);
                setResError('');
              }}
              aria-expanded={showAddRes}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1C1917] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
            >
              {showAddRes ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showAddRes ? 'Close' : 'New Booking'}</span>
            </button>
          </div>

          {/* Inline New Reservation Form with Live 90-Min Conflict Guard */}
          {showAddRes && (
            <form
              onSubmit={handleSubmitReservation}
              className="mt-3 space-y-3 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                  Quick Host Reservation
                </h3>
                <span className="text-[11px] text-[#78716C]">90m conflict guard active</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="host-res-name" className="block text-[11px] font-medium text-[#57534E]">
                    Guest Name *
                  </label>
                  <input
                    id="host-res-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={resName}
                    onChange={(e) => {
                      setResName(e.target.value);
                      setResError('');
                    }}
                    placeholder="Full name"
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-1.5 text-xs text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#B45309]"
                  />
                </div>
                <div>
                  <label htmlFor="host-res-phone" className="block text-[11px] font-medium text-[#57534E]">
                    Phone *
                  </label>
                  <input
                    id="host-res-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    value={resPhone}
                    onChange={(e) => {
                      setResPhone(e.target.value);
                      setResError('');
                    }}
                    placeholder="(555) 234-5678"
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-1.5 text-xs text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#B45309]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="host-res-size" className="block text-[11px] font-medium text-[#57534E]">
                    Party Size
                  </label>
                  <select
                    id="host-res-size"
                    value={resPartySize}
                    onChange={(e) => {
                      setResPartySize(Number(e.target.value));
                      setResError('');
                    }}
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2 py-1.5 text-xs text-[#1C1917]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'guest' : 'guests'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="host-res-time" className="block text-[11px] font-medium text-[#57534E]">
                    Time Slot
                  </label>
                  <select
                    id="host-res-time"
                    value={effectiveResTimeSlot}
                    disabled={upcomingHostSlots.length === 0}
                    onChange={(e) => {
                      setResTimeSlot(e.target.value);
                      setResError('');
                    }}
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2 py-1.5 text-xs text-[#1C1917] disabled:bg-[#F5F5F4] disabled:text-[#78716C]"
                  >
                    {upcomingHostSlots.length === 0 ? (
                      <option value="">Service ended</option>
                    ) : (
                      upcomingHostSlots.map((slot) => (
                        <option key={slot} value={slot}>
                          {formatTime12h(slot)}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="host-res-zone" className="block text-[11px] font-medium text-[#57534E]">
                    Zone
                  </label>
                  <select
                    id="host-res-zone"
                    value={resZone}
                    onChange={(e) => {
                      setResZone(e.target.value as ZoneId | 'any');
                      setResError('');
                    }}
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2 py-1.5 text-xs text-[#1C1917]"
                  >
                    <option value="any">Any Zone</option>
                    <option value="main">Main Dining</option>
                    <option value="patio">Garden Patio</option>
                    <option value="booth">Quiet Booths</option>
                  </select>
                </div>
              </div>

              {/* Special Tags */}
              <div>
                <span className="block text-[11px] font-medium text-[#57534E]">
                  Special Requests
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ALL_TAGS.map((tag) => {
                    const selected = resTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        aria-pressed={selected}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'border-[#1C1917] bg-[#1C1917] text-white'
                            : 'border-[#D6D3D1] bg-white text-[#57534E] hover:border-[#78716C]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="host-res-notes" className="block text-[11px] font-medium text-[#57534E]">
                  Notes (optional)
                </label>
                <input
                  id="host-res-notes"
                  type="text"
                  value={resNotes}
                  onChange={(e) => setResNotes(e.target.value)}
                  placeholder="Allergies, seating requests..."
                  className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-1.5 text-xs text-[#1C1917]"
                />
              </div>

              {/* Live Best-Fit Match / Conflict Guard Feedback */}
              {resBestFitPreview ? (
                <div className="flex items-start gap-2 rounded-lg border border-[#C6DFD1] bg-[#EBF5EF] px-2.5 py-2 text-xs text-[#2F6F4E]">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="font-semibold">
                      Auto-assigns {resBestFitPreview.labels.join(' + ')}
                    </span>
                    <p className="text-[11px] text-[#2F6F4E]/90">
                      {resBestFitPreview.reason}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-2 text-xs text-[#B91C1C]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="font-semibold">
                      {effectiveResTimeSlot ? '90-Min Conflict Guard' : 'Dinner Service Ended'}
                    </span>
                    <p className="text-[11px]">
                      {effectiveResTimeSlot
                        ? `No open table or combinable pair fits ${resPartySize} guests in ${ZONE_LABELS[resZone]} at ${formatTime12h(effectiveResTimeSlot)}. Try another time or "Any Zone".`
                        : 'All dinner time slots for tonight have passed. Use Guest Booking to schedule future dates.'}
                    </p>
                  </div>
                </div>
              )}

              {resError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {resError}
                </p>
              )}

              <button
                type="submit"
                disabled={!resBestFitPreview}
                className="w-full rounded-lg bg-[#2F6F4E] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#25593E] disabled:cursor-not-allowed disabled:bg-[#D6D3D1] disabled:text-[#78716C]"
              >
                Confirm Reservation
              </button>
            </form>
          )}

          {/* Status Filter Row */}
          <div className="mt-3 flex items-center gap-1.5 border-b border-[#F0ECE4] pb-3">
            {(
              [
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'seated', label: 'Seated' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setResFilter(f.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  resFilter === f.id
                    ? 'bg-[#EFECE6] text-[#1C1917]'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Reservations List */}
          <div className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
            {filteredReservations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E7E5E4] bg-[#FAF8F5] px-4 py-8 text-center">
                <p className="text-sm font-medium text-[#57534E]">
                  No matching reservations
                </p>
                <p className="mt-1 text-xs text-[#78716C]">
                  Try clearing your search or switching the status filter.
                </p>
              </div>
            ) : (
              filteredReservations.map((res) => {
                const isToday = res.date === shiftDate;
                const overdue = isReservationOverdue(res, shiftDate, shiftTime);
                const isCombined = res.assignedTableIds.length > 1;
                const bestFitNow =
                  res.status === 'confirmed' && isToday
                    ? findBestFitNow(
                        tables,
                        reservations,
                        res.partySize,
                        res.zonePreference,
                        shiftDate,
                        shiftTime,
                        {
                          excludeReservationId: res.id,
                          preferredTableIds: res.assignedTableIds,
                        }
                      )
                    : null;

                return (
                  <article
                    key={res.id}
                    onMouseEnter={() => {
                      if (res.status === 'confirmed' && isToday) {
                        onHighlightTables(
                          bestFitNow ? bestFitNow.tableIds : res.assignedTableIds
                        );
                      }
                    }}
                    onMouseLeave={() => onHighlightTables([])}
                    className={`rounded-xl border p-3 transition-colors ${
                      overdue
                        ? 'border-[#FECACA] bg-[#FEF2F2]/60'
                        : 'border-[#E7E5E4] bg-[#FFFFFF] hover:border-[#D6D3D1]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#1C1917]">
                            {res.guestName}
                          </span>
                          <span className="rounded bg-[#FAF8F5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#57534E] border border-[#E7E5E4]">
                            {res.code}
                          </span>
                          {!isToday && (
                            <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#334155] tabular-nums">
                              {res.date}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#57534E] tabular-nums">
                          <span className="font-medium text-[#1C1917]">
                            {formatTime12h(res.timeSlot)}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Users className="h-3 w-3" aria-hidden="true" />
                            {res.partySize}
                          </span>
                          <span>·</span>
                          <span>
                            {res.assignedTableIds.length > 0
                              ? `Table ${getTableLabels(res.assignedTableIds)}`
                              : ZONE_LABELS[res.zonePreference]}
                          </span>
                        </div>
                      </div>

                      {/* Status Badge */}
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                          res.status === 'confirmed'
                            ? overdue
                              ? 'bg-[#FEE2E2] text-[#B91C1C]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                            : res.status === 'seated'
                              ? 'bg-[#E2E8F0] text-[#334155]'
                              : res.status === 'completed'
                                ? 'bg-[#EBF5EF] text-[#2F6F4E]'
                                : 'bg-[#F5F5F4] text-[#78716C]'
                        }`}
                      >
                        {overdue ? 'Overdue' : res.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Tags & Combined Chip */}
                    {(isCombined || res.tags.length > 0) && (
                      <div className="mt-2 flex flex-wrap items-center gap-1">
                        {isCombined && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#334155]">
                            <Link2 className="h-2.5 w-2.5" aria-hidden="true" />
                            Combined Tables
                          </span>
                        )}
                        {res.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-[#E7E5E4] bg-[#FAF8F5] px-2 py-0.5 text-[10px] font-medium text-[#57534E]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {res.notes && (
                      <p className="mt-1.5 text-[11px] leading-snug text-[#78716C]">
                        {res.notes}
                      </p>
                    )}

                    {/* Actions for Confirmed Reservations */}
                    {res.status === 'confirmed' && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#F0ECE4] pt-2.5">
                        <button
                          type="button"
                          disabled={!isToday || !bestFitNow}
                          onClick={() => {
                            onHighlightTables([]);
                            onSeatReservation(res.id);
                          }}
                          title={
                            !isToday
                              ? `Scheduled for ${res.date} — cannot seat during tonight's shift`
                              : bestFitNow
                                ? bestFitNow.reason
                                : 'Assigned table currently occupied; wait for turnover or free a table'
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#2F6F4E] px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#25593E] disabled:cursor-not-allowed disabled:bg-[#E7E5E4] disabled:text-[#78716C]"
                        >
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {!isToday
                              ? `Future (${res.date})`
                              : bestFitNow
                                ? `Seat (${bestFitNow.labels.join('+')})`
                                : 'Awaiting Table'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onMarkNoShow(res.id)}
                          className="rounded-lg border border-[#E7E5E4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] transition-colors hover:border-[#FCA5A5] hover:bg-[#FEF2F2]"
                        >
                          No-Show
                        </button>

                        <button
                          type="button"
                          onClick={() => onCancelReservation(res.id)}
                          className="rounded-lg border border-[#E7E5E4] bg-white px-2 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#FAF8F5] hover:text-[#1C1917]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* WAITLIST TAB */}
      {activeTab === 'waitlist' && (
        <div className="flex flex-col p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1917]">
                Walk-In Queue
              </h3>
              <p className="text-xs text-[#78716C]">
                ETAs update live from dining stages &amp; busing status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAddWalkIn((prev) => !prev);
                setWlError('');
              }}
              aria-expanded={showAddWalkIn}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1C1917] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#292524]"
            >
              {showAddWalkIn ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showAddWalkIn ? 'Close' : 'Add Walk-In'}</span>
            </button>
          </div>

          {/* Inline Add Walk-In Form */}
          {showAddWalkIn && (
            <form
              onSubmit={handleSubmitWalkIn}
              className="mt-3 space-y-3 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="wl-name" className="block text-[11px] font-medium text-[#57534E]">
                    Guest Name *
                  </label>
                  <input
                    id="wl-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={wlName}
                    onChange={(e) => {
                      setWlName(e.target.value);
                      setWlError('');
                    }}
                    placeholder="e.g. Samira Lee"
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-1.5 text-xs text-[#1C1917]"
                  />
                </div>
                <div>
                  <label htmlFor="wl-phone" className="block text-[11px] font-medium text-[#57534E]">
                    Phone *
                  </label>
                  <input
                    id="wl-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    value={wlPhone}
                    onChange={(e) => {
                      setWlPhone(e.target.value);
                      setWlError('');
                    }}
                    placeholder="(555) 901-2233"
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-1.5 text-xs text-[#1C1917]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="wl-size" className="block text-[11px] font-medium text-[#57534E]">
                    Party Size
                  </label>
                  <select
                    id="wl-size"
                    value={wlPartySize}
                    onChange={(e) => setWlPartySize(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2 py-1.5 text-xs text-[#1C1917]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'guest' : 'guests'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="wl-zone" className="block text-[11px] font-medium text-[#57534E]">
                    Zone Preference
                  </label>
                  <select
                    id="wl-zone"
                    value={wlZone}
                    onChange={(e) => setWlZone(e.target.value as ZoneId | 'any')}
                    className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2 py-1.5 text-xs text-[#1C1917]"
                  >
                    <option value="any">Any Zone</option>
                    <option value="main">Main Dining</option>
                    <option value="patio">Garden Patio</option>
                    <option value="booth">Quiet Booths</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="wl-notes" className="block text-[11px] font-medium text-[#57534E]">
                  Notes (optional)
                </label>
                <input
                  id="wl-notes"
                  type="text"
                  value={wlNotes}
                  onChange={(e) => setWlNotes(e.target.value)}
                  placeholder="High chair, bar drinks while waiting..."
                  className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-1.5 text-xs text-[#1C1917]"
                />
              </div>

              {walkInPreview && (
                <div className="rounded-lg border border-[#E7E5E4] bg-white px-3 py-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#57534E]">Live Estimated Wait</span>
                    <span className="font-semibold text-[#1C1917] tabular-nums">
                      {walkInPreview.minutes === 0
                        ? 'Immediate seating'
                        : `~${walkInPreview.minutes} min`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#78716C]">
                    {walkInPreview.reason}
                  </p>
                </div>
              )}

              {wlError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {wlError}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-[#2F6F4E] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#25593E]"
              >
                Add Party to Waitlist
              </button>
            </form>
          )}

          {/* Active Waitlist Cards */}
          <div className="mt-4 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
            {activeWaitlist.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E7E5E4] bg-[#FAF8F5] px-4 py-8 text-center">
                <p className="text-sm font-medium text-[#57534E]">
                  Waitlist is clear
                </p>
                <p className="mt-1 text-xs text-[#78716C]">
                  Walk-in guests can join from their phone or be added here for live wait quotes &amp; SMS alerts.
                </p>
              </div>
            ) : (
              activeWaitlist.map((entry) => {
                const isNotified = entry.status === 'notified';
                const waitingIdx = waitingWaitlist.findIndex((w) => w.id === entry.id);
                const ahead =
                  !isNotified && waitingIdx >= 0
                    ? countCompetingWaitlistAhead(
                        waitingWaitlist,
                        entry.partySize,
                        entry.zonePreference,
                        waitingIdx
                      )
                    : 0;
                const liveEstimate = !isNotified
                  ? estimateWalkInWait(
                      tables,
                      reservations,
                      entry.partySize,
                      entry.zonePreference,
                      shiftDate,
                      shiftTime,
                      ahead
                    )
                  : null;
                const match = liveEstimate?.immediateMatch ?? null;
                const heldTableIds = entry.notifiedTableIds ?? [];
                const heldTableLabels = getTableLabels(heldTableIds);

                return (
                  <article
                    key={entry.id}
                    onMouseEnter={() => {
                      if (isNotified && heldTableIds.length > 0) {
                        onHighlightTables(heldTableIds);
                      } else if (match) {
                        onHighlightTables(match.tableIds);
                      }
                    }}
                    onMouseLeave={() => onHighlightTables([])}
                    className={`rounded-xl border p-3 transition-colors ${
                      isNotified
                        ? 'border-[#C6DFD1] bg-[#EBF5EF]/50'
                        : 'border-[#E7E5E4] bg-[#FFFFFF] hover:border-[#D6D3D1]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              isNotified
                                ? 'border-[#2F6F4E]/30 bg-[#2F6F4E] text-white'
                                : 'border-[#D6D3D1] bg-[#FAF8F5] text-[#1C1917]'
                            }`}
                          >
                            {entry.token}
                          </span>
                          <span className="truncate text-sm font-semibold text-[#1C1917]">
                            {entry.guestName}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#57534E]">
                          <span className="inline-flex items-center gap-0.5 font-medium text-[#1C1917]">
                            <Users className="h-3 w-3" aria-hidden="true" />
                            Party of {entry.partySize}
                          </span>
                          <span>·</span>
                          <span>{ZONE_LABELS[entry.zonePreference]}</span>
                        </div>
                      </div>

                      {/* Live Dynamic ETA or Called Hold Pill */}
                      {isNotified ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E] border border-[#F3D5A5]">
                          <BellRing className="h-3 w-3" aria-hidden="true" />
                          Called — 5m hold
                        </span>
                      ) : (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                            liveEstimate?.minutes === 0
                              ? 'bg-[#EBF5EF] text-[#2F6F4E]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                          }`}
                        >
                          {liveEstimate?.minutes === 0
                            ? 'Ready Now'
                            : `~${liveEstimate?.minutes ?? entry.quotedWaitMin}m wait`}
                        </span>
                      )}
                    </div>

                    {isNotified ? (
                      <p className="mt-2 flex items-start gap-1.5 text-[11px] font-medium leading-snug text-[#2F6F4E]">
                        <BellRing className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>
                          Holding Table {heldTableLabels || 'assigned'} · SMS alert sent to {entry.phone}
                        </span>
                      </p>
                    ) : (
                      liveEstimate && (
                        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-[#57534E]">
                          <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[#78716C]" aria-hidden="true" />
                          <span>{liveEstimate.reason}</span>
                        </p>
                      )
                    )}

                    {entry.notes && (
                      <p className="mt-1 text-[11px] italic text-[#78716C]">
                        "{entry.notes}"
                      </p>
                    )}

                    {isNotified ? (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#C6DFD1]/70 pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onHighlightTables([]);
                            onSeatWaitlist(entry.id, heldTableIds);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#2F6F4E] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#25593E]"
                        >
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Seat Now{heldTableLabels ? ` (${heldTableLabels})` : ''}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onHighlightTables([]);
                            onReleaseNotifiedWaitlist(entry.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#FCA5A5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                        >
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>No-Show / Release</span>
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#F0ECE4] pt-2.5">
                        {match ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onHighlightTables([]);
                                onNotifyWaitlist(entry.id, match.tableIds);
                              }}
                              title={`Notify ${entry.guestName} (${entry.token}) and hold ${match.labels.join('+')} for 5 minutes`}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#B45309] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#92400E]"
                            >
                              <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                Call / Notify ({match.labels.join('+')})
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                onHighlightTables([]);
                                onSeatWaitlist(entry.id, match.tableIds);
                              }}
                              title={`Seat immediately at ${match.labels.join('+')}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#2F6F4E] px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#25593E]"
                            >
                              {match.isCombined ? (
                                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>Seat</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-lg bg-[#E7E5E4] px-2.5 py-1.5 text-xs font-medium text-[#78716C]"
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Waiting for Table</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onRemoveWaitlist(entry.id)}
                          title="Remove party from waitlist"
                          aria-label={`Remove ${entry.guestName} from waitlist`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E7E5E4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#FAF8F5] hover:text-[#1C1917]"
                        >
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className={match ? 'sr-only sm:not-sr-only' : ''}>Remove</span>
                        </button>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

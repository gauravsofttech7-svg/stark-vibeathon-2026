import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Link2,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  STAGE_LABELS,
  ZONE_LABELS,
  formatSeatedDuration,
  formatTime12h,
  getImminentConflictReservation,
  getNextDiningStage,
  isReservationOverdue,
  timeToMinutes,
} from '../engine/seatingEngine';
import type {
  DiningStage,
  Reservation,
  RestaurantTable,
  WaitlistEntry,
} from '../types';

interface TableInspectorProps {
  table: RestaurantTable | null;
  allTables: RestaurantTable[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  shiftDate: string;
  shiftTime: string;
  onClose: () => void;
  onSeatWalkInAtTable: (
    tableIds: string[],
    guestName: string,
    partySize: number
  ) => { ok: boolean; error?: string };
  onSetDiningStage: (tableId: string, stage: DiningStage) => void;
  onMarkCleaning: (tableId: string) => void;
  onMarkReady: (tableId: string) => void;
  onSeatReservation: (reservationId: string) => void;
  onMarkNoShow: (reservationId: string) => void;
  onSeatWaitlist: (waitlistId: string, tableIds: string[]) => void;
  onReleaseNotifiedWaitlist: (waitlistId: string) => void;
}

const STAGES: DiningStage[] = ['just_seated', 'mains', 'check_dropped'];

export function TableInspector({
  table,
  allTables,
  reservations,
  waitlist,
  shiftDate,
  shiftTime,
  onClose,
  onSeatWalkInAtTable,
  onSetDiningStage,
  onMarkCleaning,
  onMarkReady,
  onSeatReservation,
  onMarkNoShow,
  onSeatWaitlist,
  onReleaseNotifiedWaitlist,
}: TableInspectorProps) {
  const [guestName, setGuestName] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [combinePartnerId, setCombinePartnerId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (table) {
      setGuestName('');
      setPartySize(Math.min(table.capacity, 4));
      setCombinePartnerId('');
      setErrorMsg('');
      closeButtonRef.current?.focus();
    }
  }, [table?.id]);

  useEffect(() => {
    if (!table) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [table, onClose]);

  if (!table) return null;

  const adjacentTables = table.adjacentTo
    .map((id) => allTables.find((t) => t.id === id))
    .filter((t): t is RestaurantTable => Boolean(t));

  const imminentConflict =
    table.status === 'available'
      ? getImminentConflictReservation(table.id, reservations, shiftDate, shiftTime)
      : null;

  const combinableAvailable = adjacentTables.filter(
    (t) =>
      t.status === 'available' &&
      !getImminentConflictReservation(t.id, reservations, shiftDate, shiftTime)
  );

  const combinedPartnerTables = (table.combinedWith ?? [])
    .map((id) => allTables.find((t) => t.id === id))
    .filter((t): t is RestaurantTable => Boolean(t));

  const linkedRes = table.currentReservationId
    ? reservations.find((r) => r.id === table.currentReservationId)
    : undefined;

  const linkedWaitlist = table.currentWaitlistId
    ? waitlist.find((w) => w.id === table.currentWaitlistId)
    : undefined;

  const upcomingRes = reservations
    .filter(
      (r) =>
        r.date === shiftDate &&
        r.status === 'confirmed' &&
        r.assignedTableIds.includes(table.id)
    )
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

  const overdue = linkedRes
    ? isReservationOverdue(linkedRes, shiftDate, shiftTime)
    : false;

  const partnerTable = combinableAvailable.find((t) => t.id === combinePartnerId);
  const effectiveCapacity = table.capacity + (partnerTable?.capacity ?? 0);

  const handleSeatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (imminentConflict) {
      setErrorMsg(
        `90-min conflict guard: ${imminentConflict.guestName} arrives at ${formatTime12h(imminentConflict.timeSlot)}.`
      );
      return;
    }
    const trimmed = guestName.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Please enter the guest or party name (at least 2 characters).');
      return;
    }
    if (partySize < 1 || partySize > effectiveCapacity) {
      setErrorMsg(
        `Party size must be between 1 and ${effectiveCapacity}. ${
          combinableAvailable.length > 0 && !partnerTable
            ? 'Select an adjacent table to combine for larger groups.'
            : ''
        }`
      );
      return;
    }
    const targetIds = partnerTable ? [table.id, partnerTable.id] : [table.id];
    const result = onSeatWalkInAtTable(targetIds, trimmed, partySize);
    if (!result.ok) {
      setErrorMsg(result.error ?? 'Cannot seat walk-in due to an upcoming reservation.');
      return;
    }
    onClose();
  };

  const nextStage = getNextDiningStage(table.diningStage);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-[#1C1917]/35 backdrop-blur-[1px] sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-inspector-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full flex-col overflow-y-auto rounded-t-2xl border-l border-[#E7E5E4] bg-[#FFFFFF] p-5 shadow-xl sm:max-h-none sm:w-[420px] sm:rounded-none">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#E7E5E4] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="table-inspector-title"
                className="font-display text-2xl text-[#1C1917]"
              >
                Table {table.label}
              </h2>
              <span className="rounded-md bg-[#FAF8F5] px-2 py-0.5 text-xs font-medium text-[#57534E] border border-[#E7E5E4]">
                {ZONE_LABELS[table.zone]}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#78716C]">
              Seats up to {table.capacity} guests
              {adjacentTables.length > 0 &&
                ` · Adjacent to ${adjacentTables.map((t) => t.label).join(', ')}`}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close table inspector"
            className="rounded-lg p-1.5 text-[#57534E] transition-colors hover:bg-[#FAF8F5] hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body by Table Status */}
        <div className="mt-5 flex-1 space-y-5">
          {/* AVAILABLE TABLE */}
          {table.status === 'available' && (
            <>
              {imminentConflict ? (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-[#B91C1C]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    90-Min Conflict Guard Active
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#991B1B]">
                    <strong>{imminentConflict.guestName}</strong> ({imminentConflict.code}, party of{' '}
                    {imminentConflict.partySize}) arrives at{' '}
                    <strong>{formatTime12h(imminentConflict.timeSlot)}</strong> (
                    {Math.max(0, timeToMinutes(imminentConflict.timeSlot) - timeToMinutes(shiftTime))}m
                    away). Walk-in seating is blocked to prevent a dining-window overlap.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#C6DFD1] bg-[#EBF5EF]/60 p-3.5">
                  <p className="text-sm font-semibold text-[#2F6F4E]">
                    Ready for immediate seating
                  </p>
                  <p className="mt-0.5 text-xs text-[#2F6F4E]/90">
                    Clean, set, and open in {ZONE_LABELS[table.zone]}.
                  </p>
                </div>
              )}

              {upcomingRes.length > 0 && (
                <div className="rounded-xl border border-[#F3D5A5] bg-[#FFFBEB] p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#B45309]">
                    Upcoming Reservation Assigned Here
                  </p>
                  {upcomingRes.map((res) => (
                    <div
                      key={res.id}
                      className="mt-1.5 flex items-center justify-between text-xs text-[#1C1917]"
                    >
                      <span className="font-medium">
                        {formatTime12h(res.timeSlot)} · {res.guestName} ({res.partySize})
                      </span>
                      <span className="font-mono text-[#78716C]">{res.code}</span>
                    </div>
                  ))}
                </div>
              )}

              {!imminentConflict && (
                <form onSubmit={handleSeatSubmit} className="space-y-4">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1917]">
                    <UserPlus className="h-4 w-4 text-[#2F6F4E]" aria-hidden="true" />
                    Seat Walk-In Party Here
                  </h3>

                  <div>
                    <label
                      htmlFor="inspector-guest-name"
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      Guest / Party Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="inspector-guest-name"
                      name="guestName"
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => {
                        setGuestName(e.target.value);
                        setErrorMsg('');
                      }}
                      placeholder="e.g. Jordan Rivera"
                      className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inspector-party-size"
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      Party Size (max {effectiveCapacity})
                    </label>
                    <input
                      id="inspector-party-size"
                      name="partySize"
                      type="number"
                      min={1}
                      max={effectiveCapacity}
                      value={partySize}
                      onChange={(e) => {
                        setPartySize(Number(e.target.value));
                        setErrorMsg('');
                      }}
                      className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C1917] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
                    />
                  </div>

                  {combinableAvailable.length > 0 && (
                    <div>
                      <label
                        htmlFor="inspector-combine"
                        className="block text-xs font-medium text-[#57534E]"
                      >
                        Combine with Adjacent Available Table (optional)
                      </label>
                      <select
                        id="inspector-combine"
                        name="combinePartnerId"
                        value={combinePartnerId}
                        onChange={(e) => {
                          setCombinePartnerId(e.target.value);
                          setErrorMsg('');
                        }}
                        className="mt-1 w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
                      >
                        <option value="">
                          Single table ({table.label} · {table.capacity} seats)
                        </option>
                        {combinableAvailable.map((adj) => (
                          <option key={adj.id} value={adj.id}>
                            Combine {table.label} + {adj.label} ({table.capacity + adj.capacity} seats)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {errorMsg && (
                    <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#2F6F4E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#25593E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    {partnerTable
                      ? `Seat Party at ${table.label} + ${partnerTable.label}`
                      : `Seat Party at ${table.label}`}
                  </button>
                </form>
              )}
            </>
          )}

          {/* SEATED TABLE */}
          {table.status === 'seated' && (
            <>
              <div className="rounded-xl border border-[#CBD5E1] bg-[#F4F6F8] p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#57534E]">Currently Dining</p>
                    <p className="mt-0.5 text-base font-semibold text-[#1C1917]">
                      {table.currentGuestName ?? 'Walk-In Party'}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#334155] border border-[#CBD5E1] tabular-nums">
                    <Users className="h-3 w-3" aria-hidden="true" />
                    {table.currentPartySize ?? table.capacity}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
                  <span>Seated {formatSeatedDuration(table.seatedAt)} ago</span>
                  {combinedPartnerTables.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#E2E8F0] px-2 py-0.5 font-semibold text-[#334155]">
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      Combined with {combinedPartnerTables.map((t) => t.label).join(', ')}
                    </span>
                  )}
                </div>
              </div>

              {/* Dining Stage Stepper */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
                  Dining Stage Progress
                </h3>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {STAGES.map((stage) => {
                    const active = (table.diningStage ?? 'just_seated') === stage;
                    return (
                      <button
                        key={stage}
                        type="button"
                        onClick={() => onSetDiningStage(table.id, stage)}
                        aria-pressed={active}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                          active
                            ? 'border-[#334155] bg-[#334155] text-white'
                            : 'border-[#E7E5E4] bg-[#FAF8F5] text-[#57534E] hover:border-[#A8A29E] hover:text-[#1C1917]'
                        }`}
                      >
                        {STAGE_LABELS[stage]}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-[#78716C]">
                  Dining stages feed directly into the live Walk-In Wait-Time Estimator.
                </p>
              </div>

              {/* Primary Lifecycle Action */}
              <div className="space-y-2.5 pt-2">
                {nextStage !== 'cleaning' ? (
                  <button
                    type="button"
                    onClick={() => onSetDiningStage(table.id, nextStage)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1C1917] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    <span>Advance to {STAGE_LABELS[nextStage]}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onMarkCleaning(table.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#B45309] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#92400E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Complete &amp; Send to Cleaning</span>
                  </button>
                )}

                {nextStage !== 'cleaning' && (
                  <button
                    type="button"
                    onClick={() => {
                      onMarkCleaning(table.id);
                      onClose();
                    }}
                    className="w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#FAF8F5] hover:text-[#1C1917]"
                  >
                    Guest Departed — Mark Needs Cleaning
                  </button>
                )}
              </div>
            </>
          )}

          {/* CLEANING TABLE */}
          {table.status === 'cleaning' && (
            <>
              <div className="rounded-xl border border-dashed border-[#A8A29E] bg-[#F5F5F4] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917]">
                  <Sparkles className="h-4 w-4 text-[#78716C]" aria-hidden="true" />
                  Needs Cleaning &amp; Reset
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                  Cleaning buffer prevents premature seating before staff wipe, sanitize, and reset tableware (~8 min standard turnaround).
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  onMarkReady(table.id);
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2F6F4E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#25593E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Mark Ready (Available)</span>
              </button>
            </>
          )}

          {/* RESERVED TABLE */}
          {table.status === 'reserved' && (
            <>
              <div
                className={`rounded-xl border p-4 ${
                  overdue
                    ? 'border-[#FCA5A5] bg-[#FEF2F2]'
                    : linkedWaitlist
                      ? 'border-[#C6DFD1] bg-[#EBF5EF]/70'
                      : 'border-[#F3D5A5] bg-[#FFFBEB]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p
                      className={`text-xs font-semibold uppercase tracking-wide ${
                        overdue
                          ? 'text-[#B91C1C]'
                          : linkedWaitlist
                            ? 'text-[#2F6F4E]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {overdue
                        ? 'Overdue Reservation (>15m)'
                        : linkedWaitlist
                          ? 'Held for Live Queue (5-Min Hold)'
                          : 'Held for Reservation'}
                    </p>
                    <p className="mt-1 text-base font-semibold text-[#1C1917]">
                      {linkedRes?.guestName ??
                        linkedWaitlist?.guestName ??
                        table.currentGuestName ??
                        'Reserved Guest'}
                    </p>
                  </div>
                  {(linkedRes || linkedWaitlist) && (
                    <span className="rounded bg-white/80 px-2 py-0.5 font-mono text-xs font-semibold text-[#57534E] border border-black/10">
                      {linkedRes ? linkedRes.code : linkedWaitlist?.token}
                    </span>
                  )}
                </div>

                {linkedRes && (
                  <div className="mt-2.5 space-y-1.5 text-xs text-[#57534E]">
                    <p>
                      {formatTime12h(linkedRes.timeSlot)} · Party of {linkedRes.partySize} ·{' '}
                      {linkedRes.phone}
                    </p>
                    {linkedRes.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {linkedRes.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-black/10 bg-white px-2 py-0.5 text-[11px] font-medium text-[#1C1917]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    {linkedRes.notes && (
                      <p className="pt-1 italic text-[#57534E]">"{linkedRes.notes}"</p>
                    )}
                  </div>
                )}

                {linkedWaitlist && (
                  <div className="mt-2.5 space-y-1.5 text-xs text-[#57534E]">
                    <p>
                      Party of {linkedWaitlist.partySize} · {linkedWaitlist.phone}
                    </p>
                    {linkedWaitlist.notes && (
                      <p className="pt-1 italic text-[#57534E]">"{linkedWaitlist.notes}"</p>
                    )}
                  </div>
                )}

                {combinedPartnerTables.length > 0 && (
                  <div className="mt-2.5">
                    <span className="inline-flex items-center gap-1 rounded bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-[#334155] border border-black/10">
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      Combined hold with {combinedPartnerTables.map((t) => t.label).join(', ')}
                    </span>
                  </div>
                )}
              </div>

              {linkedRes ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSeatReservation(linkedRes.id);
                      onClose();
                    }}
                    className="w-full rounded-lg bg-[#2F6F4E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#25593E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    Guest Arrived — Seat Now
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onMarkNoShow(linkedRes.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#FCA5A5] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    <span>Mark No-Show &amp; Release Table</span>
                  </button>
                </div>
              ) : linkedWaitlist ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSeatWaitlist(
                        linkedWaitlist.id,
                        linkedWaitlist.notifiedTableIds?.length
                          ? linkedWaitlist.notifiedTableIds
                          : [table.id, ...(table.combinedWith ?? [])]
                      );
                      onClose();
                    }}
                    className="w-full rounded-lg bg-[#2F6F4E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#25593E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    Guest Arrived — Seat Queue Party
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onReleaseNotifiedWaitlist(linkedWaitlist.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#FCA5A5] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    <span>No-Show / Release Table</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onMarkReady(table.id);
                    onClose();
                  }}
                  className="w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#FAF8F5]"
                >
                  Release Hold Back to Available
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

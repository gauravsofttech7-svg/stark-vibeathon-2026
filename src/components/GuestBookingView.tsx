import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Link2,
  MapPin,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import {
  ZONE_LABELS,
  formatTime12h,
  getSlotAvailability,
} from '../engine/seatingEngine';
import type {
  Reservation,
  RestaurantTable,
  SpecialTag,
  ZoneId,
} from '../types';
import type { NewReservationInput } from './OperationsPanel';

const GUEST_TAGS: SpecialTag[] = [
  'Birthday',
  'Anniversary',
  'Wheelchair',
  'High Chair',
  'Allergy',
];

interface GuestBookingViewProps {
  restaurantName: string;
  tables: RestaurantTable[];
  reservations: Reservation[];
  shiftDate: string;
  shiftTime: string;
  onCreateReservation: (
    input: NewReservationInput
  ) => { ok: boolean; reservation?: Reservation; error?: string };
  onCancelReservation: (reservationId: string) => void;
  onSwitchToHost: () => void;
}

export function GuestBookingView({
  restaurantName,
  tables,
  reservations,
  shiftDate,
  shiftTime,
  onCreateReservation,
  onCancelReservation,
  onSwitchToHost,
}: GuestBookingViewProps) {
  const [subTab, setSubTab] = useState<'book' | 'manage'>('book');

  // Booking form state
  const [partySize, setPartySize] = useState(2);
  const [date, setDate] = useState(shiftDate);
  const [zonePreference, setZonePreference] = useState<ZoneId | 'any'>('any');
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [tags, setTags] = useState<SpecialTag[]>([]);
  const [notes, setNotes] = useState('');
  const [formErrors, setFormErrors] = useState<{
    slot?: string;
    name?: string;
    phone?: string;
    submit?: string;
  }>({});
  const [confirmedReservation, setConfirmedReservation] =
    useState<Reservation | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Manage / Lookup state
  const [lookupInput, setLookupInput] = useState('');
  const [lookupResult, setLookupResult] = useState<{
    searched: boolean;
    code: string;
  }>({ searched: false, code: '' });

  const slotAvailability = useMemo(
    () =>
      getSlotAvailability(
        tables,
        reservations,
        partySize,
        zonePreference,
        date,
        shiftDate,
        shiftTime
      ),
    [tables, reservations, partySize, zonePreference, date, shiftDate, shiftTime]
  );

  const visibleSlots = useMemo(
    () => slotAvailability.filter((s) => s.status !== 'past'),
    [slotAvailability]
  );

  const activeSlotObj = useMemo(
    () =>
      visibleSlots.find(
        (s) => s.timeSlot === selectedSlot && s.status !== 'full'
      ) ?? null,
    [visibleSlots, selectedSlot]
  );

  const foundReservation = useMemo(() => {
    if (!lookupResult.searched || !lookupResult.code) return null;
    const normalized = lookupResult.code.trim().toUpperCase();
    return (
      reservations.find((r) => r.code.toUpperCase() === normalized) ?? null
    );
  }, [lookupResult, reservations]);

  const getTableLabels = (ids: string[]) =>
    ids
      .map((id) => tables.find((t) => t.id === id)?.label)
      .filter(Boolean)
      .join(' + ');

  const toggleTag = (tag: SpecialTag) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: typeof formErrors = {};
    if (date < shiftDate) {
      errors.slot = 'Please select today or a future date.';
    } else if (!activeSlotObj) {
      errors.slot = 'Please choose an available dining time above.';
    }
    if (guestName.trim().length < 2) {
      errors.name = 'Please enter your full name (at least 2 characters).';
    }
    if (phone.replace(/\D/g, '').length < 7) {
      errors.phone = 'Please enter a valid mobile number (at least 7 digits).';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const res = onCreateReservation({
      guestName: guestName.trim(),
      phone: phone.trim(),
      partySize,
      date,
      timeSlot: activeSlotObj!.timeSlot,
      zonePreference,
      tags,
      notes: notes.trim() || undefined,
    });

    if (!res.ok || !res.reservation) {
      setFormErrors({
        submit: res.error ?? 'That slot just filled up. Please choose another time.',
      });
      return;
    }

    setConfirmedReservation(res.reservation);
    setFormErrors({});
  };

  const handleCopyCode = async (code: string) => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleResetForm = () => {
    setConfirmedReservation(null);
    setSelectedSlot('');
    setGuestName('');
    setPhone('');
    setTags([]);
    setNotes('');
    setFormErrors({});
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupResult({ searched: true, code: lookupInput.trim().toUpperCase() });
  };

  return (
    <div className="mx-auto max-w-3xl">
      {/* Restaurant Hospitality Hero Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2F6F4E]">
            Live Floor Availability
          </p>
          <h1 className="font-display mt-1 text-3xl text-[#1C1917] sm:text-4xl">
            {restaurantName}
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            Real-time table availability synced directly with our dining floor. Instant confirmation, no account required.
          </p>
        </div>

        {/* Sub-navigation: Reserve vs Manage */}
        <div
          className="flex w-full shrink-0 rounded-lg border border-[#E7E5E4] bg-[#F5F2EC] p-1 sm:w-auto"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'book'}
            onClick={() => setSubTab('book')}
            className={`flex-1 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors sm:flex-none ${
              subTab === 'book'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Reserve a Table
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'manage'}
            onClick={() => setSubTab('manage')}
            className={`flex-1 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors sm:flex-none ${
              subTab === 'manage'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Manage Booking
          </button>
        </div>
      </div>

      {/* BOOKING FLOW */}
      {subTab === 'book' && (
        <>
          {confirmedReservation ? (
            /* INSTANT CONFIRMATION CARD */
            <section
              aria-live="polite"
              className="rounded-2xl border border-[#C6DFD1] bg-[#FFFFFF] p-6 shadow-xs sm:p-8"
            >
              <div className="flex flex-col items-start justify-between gap-4 border-b border-[#E7E5E4] pb-6 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EBF5EF] text-[#2F6F4E]">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#2F6F4E]">
                      Reservation Confirmed
                    </p>
                    <h2 className="font-display mt-0.5 text-3xl text-[#1C1917]">
                      We look forward to hosting you, {confirmedReservation.guestName.split(' ')[0]}
                    </h2>
                  </div>
                </div>

                {/* Copyable Code Pill */}
                <div className="flex items-center gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] px-3.5 py-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#78716C]">
                      Confirmation Code
                    </p>
                    <p className="font-mono text-lg font-bold tracking-wide text-[#1C1917]">
                      {confirmedReservation.code}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(confirmedReservation.code)}
                    aria-label="Copy confirmation code"
                    className="ml-2 inline-flex items-center gap-1 rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#FAF8F5]"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#2F6F4E]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Details Summary */}
              <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-xl bg-[#FAF8F5] p-3">
                  <dt className="text-[11px] font-medium text-[#78716C]">Date</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#1C1917] tabular-nums">
                    {confirmedReservation.date === shiftDate
                      ? 'Tonight'
                      : confirmedReservation.date}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] p-3">
                  <dt className="text-[11px] font-medium text-[#78716C]">Time</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#1C1917] tabular-nums">
                    {formatTime12h(confirmedReservation.timeSlot)}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] p-3">
                  <dt className="text-[11px] font-medium text-[#78716C]">Party Size</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#1C1917]">
                    {confirmedReservation.partySize}{' '}
                    {confirmedReservation.partySize === 1 ? 'Guest' : 'Guests'}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] p-3">
                  <dt className="text-[11px] font-medium text-[#78716C]">Assigned Seating</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#1C1917]">
                    Table {getTableLabels(confirmedReservation.assignedTableIds)}
                  </dd>
                </div>
              </dl>

              {confirmedReservation.assignedTableIds.length > 1 && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F4F6F8] px-3.5 py-2.5 text-xs text-[#334155]">
                  <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    We have reserved combined adjacent tables (
                    <strong>{getTableLabels(confirmedReservation.assignedTableIds)}</strong>) so your
                    entire group of {confirmedReservation.partySize} sits comfortably together.
                  </span>
                </div>
              )}

              {(confirmedReservation.tags.length > 0 || confirmedReservation.notes) && (
                <div className="mt-4 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5 text-xs text-[#57534E]">
                  {confirmedReservation.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {confirmedReservation.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-[#D6D3D1] bg-white px-2.5 py-0.5 font-medium text-[#1C1917]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  {confirmedReservation.notes && (
                    <p className="mt-2">Note: {confirmedReservation.notes}</p>
                  )}
                </div>
              )}

              <p className="mt-5 text-xs text-[#78716C]">
                We hold reserved tables for a 15-minute grace period. Need to make a change? Use code{' '}
                <strong className="font-mono text-[#1C1917]">{confirmedReservation.code}</strong> in
                the Manage Booking tab.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onSwitchToHost}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#292524]"
                >
                  <span>View Live on Host Stand</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="rounded-lg border border-[#D6D3D1] bg-white px-4 py-2.5 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#FAF8F5]"
                >
                  Book Another Table
                </button>
              </div>
            </section>
          ) : (
            /* BOOKING FORM CARD */
            <form
              onSubmit={handleBookingSubmit}
              noValidate
              className="space-y-6 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 shadow-xs sm:p-7"
            >
              {/* 1. Party Size */}
              <fieldset>
                <legend className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1917]">
                  <Users className="h-4 w-4 text-[#78716C]" aria-hidden="true" />
                  1. Party Size
                </legend>
                <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                    const selected = partySize === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setPartySize(num);
                          setFormErrors((prev) => ({ ...prev, slot: undefined, submit: undefined }));
                        }}
                        aria-pressed={selected}
                        className={`flex h-11 items-center justify-center rounded-lg border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                          selected
                            ? 'border-[#1C1917] bg-[#1C1917] text-white'
                            : 'border-[#E7E5E4] bg-[#FAF8F5] text-[#1C1917] hover:border-[#A8A29E]'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
                {partySize >= 7 && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#2F6F4E]">
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Large groups (7–10) automatically match with our 8-top booth or combined adjacent tables.
                  </p>
                )}
              </fieldset>

              {/* 2. Date & Seating Area */}
              <div className="grid grid-cols-1 gap-5 border-t border-[#F0ECE4] pt-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="guest-date"
                    className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1917]"
                  >
                    <Calendar className="h-4 w-4 text-[#78716C]" aria-hidden="true" />
                    2. Date
                  </label>
                  <input
                    id="guest-date"
                    name="date"
                    type="date"
                    min={shiftDate}
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value || shiftDate);
                      setSelectedSlot('');
                    }}
                    className="mt-2.5 h-11 w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-3 text-sm text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
                  />
                </div>

                <fieldset>
                  <legend className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1917]">
                    <MapPin className="h-4 w-4 text-[#78716C]" aria-hidden="true" />
                    3. Seating Area
                  </legend>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'any', label: 'Any Area' },
                        { id: 'main', label: 'Main Dining' },
                        { id: 'patio', label: 'Garden Patio' },
                        { id: 'booth', label: 'Quiet Booths' },
                      ] as const
                    ).map((z) => {
                      const active = zonePreference === z.id;
                      return (
                        <button
                          key={z.id}
                          type="button"
                          onClick={() => {
                            setZonePreference(z.id);
                            setSelectedSlot('');
                          }}
                          aria-pressed={active}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                            active
                              ? 'border-[#2F6F4E] bg-[#EBF5EF] text-[#2F6F4E]'
                              : 'border-[#E7E5E4] bg-[#FAF8F5] text-[#57534E] hover:border-[#A8A29E] hover:text-[#1C1917]'
                          }`}
                        >
                          {z.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              {/* 4. Capacity-Aware Live Time Slots */}
              <div className="border-t border-[#F0ECE4] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1917]">
                    <Clock className="h-4 w-4 text-[#78716C]" aria-hidden="true" />
                    4. Select a Time
                  </span>
                  <span className="text-xs text-[#78716C]">
                    Updated live from floor capacity (90-min dining window)
                  </span>
                </div>

                {visibleSlots.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-[#E7E5E4] bg-[#FAF8F5] p-4 text-center text-xs text-[#57534E]">
                    Dinner service for tonight has ended. Select tomorrow's date above to reserve.
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                    {visibleSlots.map((slot) => {
                      const isFull = slot.status === 'full';
                      const isSelected = activeSlotObj?.timeSlot === slot.timeSlot;
                      return (
                        <button
                          key={slot.timeSlot}
                          type="button"
                          disabled={isFull}
                          onClick={() => {
                            setSelectedSlot(slot.timeSlot);
                            setFormErrors((prev) => ({
                              ...prev,
                              slot: undefined,
                              submit: undefined,
                            }));
                          }}
                          aria-pressed={isSelected}
                          className={`flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                            isFull
                              ? 'cursor-not-allowed border-[#F0ECE4] bg-[#FAF8F5] text-[#A8A29E]'
                              : isSelected
                                ? 'border-[#2F6F4E] bg-[#2F6F4E] text-white'
                                : 'border-[#E7E5E4] bg-[#FFFFFF] text-[#1C1917] hover:border-[#2F6F4E]'
                          }`}
                        >
                          <span className="text-sm font-semibold tabular-nums">
                            {formatTime12h(slot.timeSlot)}
                          </span>
                          <span
                            className={`mt-0.5 text-[11px] font-medium ${
                              isFull
                                ? 'text-[#A8A29E]'
                                : isSelected
                                  ? 'text-white/90'
                                  : slot.status === 'few'
                                    ? 'text-[#B45309]'
                                    : 'text-[#2F6F4E]'
                            }`}
                          >
                            {isFull
                              ? 'Full'
                              : slot.status === 'few'
                                ? 'Last table'
                                : `${slot.remainingOptions} open`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeSlotObj?.bestMatch && (
                  <div className="mt-3 rounded-xl border border-[#C6DFD1] bg-[#EBF5EF]/70 px-3.5 py-2.5 text-xs text-[#2F6F4E]">
                    <strong>Matched Seating:</strong>{' '}
                    {activeSlotObj.bestMatch.reason} (Table{' '}
                    {activeSlotObj.bestMatch.labels.join(' + ')})
                  </div>
                )}

                {formErrors.slot && (
                  <p role="alert" className="mt-2 text-xs font-medium text-[#B91C1C]">
                    {formErrors.slot}
                  </p>
                )}
              </div>

              {/* 5. Guest Details */}
              <div className="space-y-4 border-t border-[#F0ECE4] pt-5">
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  5. Your Details
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="guest-full-name"
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      Full Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="guest-full-name"
                      name="guestName"
                      type="text"
                      required
                      autoComplete="name"
                      aria-invalid={Boolean(formErrors.name)}
                      aria-describedby={formErrors.name ? 'guest-name-err' : undefined}
                      value={guestName}
                      onChange={(e) => {
                        setGuestName(e.target.value);
                        if (formErrors.name) {
                          setFormErrors((prev) => ({ ...prev, name: undefined }));
                        }
                      }}
                      placeholder="Alex Morgan"
                      className="mt-1.5 h-11 w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-3 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
                    />
                    {formErrors.name && (
                      <p id="guest-name-err" role="alert" className="mt-1 text-xs text-[#B91C1C]">
                        {formErrors.name}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="guest-phone"
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      Mobile Phone <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="guest-phone"
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      required
                      autoComplete="tel"
                      aria-invalid={Boolean(formErrors.phone)}
                      aria-describedby={formErrors.phone ? 'guest-phone-err' : undefined}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (formErrors.phone) {
                          setFormErrors((prev) => ({ ...prev, phone: undefined }));
                        }
                      }}
                      placeholder="(555) 234-5678"
                      className="mt-1.5 h-11 w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-3 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
                    />
                    {formErrors.phone && (
                      <p id="guest-phone-err" role="alert" className="mt-1 text-xs text-[#B91C1C]">
                        {formErrors.phone}
                      </p>
                    )}
                  </div>
                </div>

                {/* Special Requests Tags */}
                <div>
                  <span className="block text-xs font-medium text-[#57534E]">
                    Occasion or Accessibility Requests (optional)
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {GUEST_TAGS.map((tag) => {
                      const active = tags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          aria-pressed={active}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                            active
                              ? 'border-[#1C1917] bg-[#1C1917] text-white'
                              : 'border-[#E7E5E4] bg-[#FAF8F5] text-[#57534E] hover:border-[#A8A29E] hover:text-[#1C1917]'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="guest-notes"
                    className="block text-xs font-medium text-[#57534E]"
                  >
                    Dietary Notes or Special Instructions (optional)
                  </label>
                  <textarea
                    id="guest-notes"
                    name="notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Allergies, stroller space, celebratory dessert..."
                    className="mt-1.5 w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
                  />
                </div>
              </div>

              {formErrors.submit && (
                <p
                  role="alert"
                  className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]"
                >
                  {formErrors.submit}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-[#2F6F4E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#25593E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
              >
                {activeSlotObj
                  ? `Complete Reservation · ${formatTime12h(activeSlotObj.timeSlot)} for ${partySize}`
                  : 'Complete Reservation'}
              </button>
            </form>
          )}
        </>
      )}

      {/* MANAGE / LOOKUP BOOKING */}
      {subTab === 'manage' && (
        <section className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 shadow-xs sm:p-7">
          <h2 className="text-base font-semibold text-[#1C1917]">
            Look Up or Cancel a Reservation
          </h2>
          <p className="mt-1 text-xs text-[#57534E]">
            Enter your confirmation code to check live table status or release your reservation.
          </p>

          <form onSubmit={handleLookupSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. TF-7392)"
                aria-label="Confirmation code"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="h-11 w-full rounded-lg border border-[#D6D3D1] bg-[#FFFFFF] pl-9 pr-3 font-mono text-sm uppercase text-[#1C1917] placeholder:font-sans placeholder:normal-case placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B45309]"
              />
            </div>
            <button
              type="submit"
              className="h-11 rounded-lg bg-[#1C1917] px-5 text-sm font-medium text-white transition-colors hover:bg-[#292524]"
            >
              Find Booking
            </button>
          </form>

          {/* Sample quick-lookup codes for convenient testing */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
            <span>Quick lookup:</span>
            {reservations
              .filter((r) => r.status === 'confirmed' || r.status === 'seated')
              .slice(0, 4)
              .map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setLookupInput(r.code);
                    setLookupResult({ searched: true, code: r.code });
                  }}
                  className="rounded-md border border-[#E7E5E4] bg-[#FAF8F5] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#57534E] transition-colors hover:border-[#A8A29E] hover:text-[#1C1917]"
                >
                  {r.code}
                </button>
              ))}
          </div>

          {/* Lookup Result */}
          {lookupResult.searched && (
            <div className="mt-6 border-t border-[#F0ECE4] pt-5">
              {!foundReservation ? (
                <div className="rounded-xl border border-dashed border-[#E7E5E4] bg-[#FAF8F5] p-5 text-center">
                  <p className="text-sm font-medium text-[#1C1917]">
                    No reservation found for "{lookupResult.code}"
                  </p>
                  <p className="mt-1 text-xs text-[#78716C]">
                    Double-check your confirmation code (format: TF-XXXX) or create a new booking.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#78716C]">
                        {foundReservation.code}
                      </span>
                      <h3 className="mt-0.5 text-lg font-semibold text-[#1C1917]">
                        {foundReservation.guestName}
                      </h3>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                        foundReservation.status === 'confirmed'
                          ? 'bg-[#EBF5EF] text-[#2F6F4E]'
                          : foundReservation.status === 'seated'
                            ? 'bg-[#E2E8F0] text-[#334155]'
                            : 'bg-[#FEE2E2] text-[#B91C1C]'
                      }`}
                    >
                      {foundReservation.status.replace('_', ' ')}
                    </span>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
                    <div>
                      <dt className="text-[#78716C]">Date</dt>
                      <dd className="mt-0.5 font-semibold text-[#1C1917] tabular-nums">
                        {foundReservation.date === shiftDate
                          ? 'Tonight'
                          : foundReservation.date}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#78716C]">Time</dt>
                      <dd className="mt-0.5 font-semibold text-[#1C1917] tabular-nums">
                        {formatTime12h(foundReservation.timeSlot)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#78716C]">Party</dt>
                      <dd className="mt-0.5 font-semibold text-[#1C1917]">
                        {foundReservation.partySize}{' '}
                        {foundReservation.partySize === 1 ? 'guest' : 'guests'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#78716C]">Zone</dt>
                      <dd className="mt-0.5 font-semibold text-[#1C1917]">
                        {ZONE_LABELS[foundReservation.zonePreference]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#78716C]">Table</dt>
                      <dd className="mt-0.5 font-semibold text-[#1C1917]">
                        {foundReservation.assignedTableIds.length > 0
                          ? getTableLabels(foundReservation.assignedTableIds)
                          : 'To be assigned'}
                      </dd>
                    </div>
                  </dl>

                  {foundReservation.status === 'confirmed' && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E4] pt-4">
                      <p className="text-xs text-[#57534E]">
                        Cancelling immediately frees your table for other diners.
                      </p>
                      <button
                        type="button"
                        onClick={() => onCancelReservation(foundReservation.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FCA5A5] bg-white px-3.5 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Cancel Reservation</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

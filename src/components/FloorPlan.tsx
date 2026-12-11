import { Link2, Sparkles, Users } from 'lucide-react';
import {
  STAGE_LABELS,
  ZONE_LABELS,
  formatSeatedDuration,
  formatTime12h,
  isReservationOverdue,
} from '../engine/seatingEngine';
import type { Reservation, RestaurantTable, WaitlistEntry, ZoneId } from '../types';

interface FloorPlanProps {
  tables: RestaurantTable[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  shiftDate: string;
  shiftTime: string;
  selectedZone: ZoneId | 'all';
  selectedTableId: string | null;
  highlightedTableIds: string[];
  onSelectZone: (zone: ZoneId | 'all') => void;
  onSelectTable: (tableId: string) => void;
}

const ZONES: ZoneId[] = ['main', 'patio', 'booth'];

export function FloorPlan({
  tables,
  reservations,
  waitlist,
  shiftDate,
  shiftTime,
  selectedZone,
  selectedTableId,
  highlightedTableIds,
  onSelectZone,
  onSelectTable,
}: FloorPlanProps) {
  const visibleZones = selectedZone === 'all' ? ZONES : [selectedZone];

  const getLinkedReservation = (table: RestaurantTable): Reservation | undefined => {
    if (table.currentReservationId) {
      return reservations.find((r) => r.id === table.currentReservationId);
    }
    return undefined;
  };

  const getLinkedWaitlist = (table: RestaurantTable): WaitlistEntry | undefined => {
    if (table.currentWaitlistId) {
      return waitlist.find((w) => w.id === table.currentWaitlistId);
    }
    return undefined;
  };

  const getNextReservationForTable = (table: RestaurantTable): Reservation | undefined => {
    return reservations
      .filter(
        (r) =>
          r.date === shiftDate &&
          r.status === 'confirmed' &&
          r.assignedTableIds.includes(table.id)
      )
      .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot))[0];
  };

  const getCombinedLabel = (table: RestaurantTable): string | null => {
    if (!table.combinedWith || table.combinedWith.length === 0) return null;
    const partnerLabels = table.combinedWith
      .map((id) => tables.find((t) => t.id === id)?.label)
      .filter(Boolean);
    if (partnerLabels.length === 0) return null;
    return [table.label, ...partnerLabels].sort().join('+');
  };

  return (
    <section
      aria-label="Interactive restaurant floor plan"
      className="rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] p-4 sm:p-5"
    >
      {/* Top Toolbar: Title, Zone Filters & Status Legend */}
      <div className="flex flex-col gap-3 border-b border-[#E7E5E4] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">
              Live Dining Floor
            </h2>
            <p className="text-xs text-[#78716C]">
              Select any table to seat walk-ins, advance dining stages, or clear busing status.
            </p>
          </div>

          {/* Status Legend */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[#57534E]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2F6F4E]" />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#B45309]" />
              Reserved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#334155]" />
              Seated
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[#78716C] bg-[#E7E5E4]" />
              Cleaning
            </span>
          </div>
        </div>

        {/* Zone Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by dining zone">
          {(
            [
              { id: 'all', label: 'All Zones' },
              { id: 'main', label: 'Main Dining' },
              { id: 'patio', label: 'Garden Patio' },
              { id: 'booth', label: 'Quiet Booths' },
            ] as const
          ).map((item) => {
            const count =
              item.id === 'all'
                ? tables.filter((t) => t.status === 'available').length
                : tables.filter((t) => t.zone === item.id && t.status === 'available').length;
            const active = selectedZone === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectZone(item.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                  active
                    ? 'bg-[#1C1917] text-[#FFFFFF]'
                    : 'border border-[#E7E5E4] bg-[#FAF8F5] text-[#57534E] hover:bg-[#F0ECE4] hover:text-[#1C1917]'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-white/15 text-white' : 'bg-[#E7E5E4]/80 text-[#57534E]'
                  }`}
                >
                  {count} open
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Zones Grid */}
      <div className="mt-4 space-y-5">
        {visibleZones.map((zoneId) => {
          const zoneTables = tables.filter((t) => t.zone === zoneId);
          const openInZone = zoneTables.filter((t) => t.status === 'available').length;
          const totalSeatsInZone = zoneTables.reduce((sum, t) => sum + t.capacity, 0);

          return (
            <div
              key={zoneId}
              className="rounded-xl border border-[#ECE8E1] bg-[#FAF8F5] p-3.5 sm:p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#1C1917]">
                    {ZONE_LABELS[zoneId]}
                  </h3>
                  <span className="text-xs text-[#78716C] tabular-nums">
                    {totalSeatsInZone} seats
                  </span>
                </div>
                <span className="text-xs font-medium text-[#57534E] tabular-nums">
                  {openInZone} of {zoneTables.length} available
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {zoneTables.map((table) => {
                  const linkedRes = getLinkedReservation(table);
                  const linkedWl = getLinkedWaitlist(table);
                  const nextRes = getNextReservationForTable(table);
                  const overdue = linkedRes
                    ? isReservationOverdue(linkedRes, shiftDate, shiftTime)
                    : false;
                  const combinedLabel = getCombinedLabel(table);
                  const isSelected = selectedTableId === table.id;
                  const isHighlighted = highlightedTableIds.includes(table.id);

                  const cardStyles =
                    table.status === 'available'
                      ? 'border-[#C6DFD1] bg-[#FFFFFF] hover:border-[#2F6F4E]'
                      : table.status === 'reserved'
                        ? overdue
                          ? 'border-[#FCA5A5] bg-[#FEF2F2] hover:border-[#B91C1C]'
                          : 'border-[#F3D5A5] bg-[#FFFBEB] hover:border-[#B45309]'
                        : table.status === 'seated'
                          ? 'border-[#CBD5E1] bg-[#F4F6F8] hover:border-[#475569]'
                          : 'border-dashed border-[#A8A29E] bg-[#F5F5F4] hover:border-[#57534E]';

                  const shapeRadius =
                    table.shape === 'round' ? 'rounded-2xl' : 'rounded-xl';

                  return (
                    <button
                      key={table.id}
                      type="button"
                      onClick={() => onSelectTable(table.id)}
                      className={`group relative flex flex-col justify-between border p-3.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${shapeRadius} ${cardStyles} ${
                        isSelected
                          ? 'ring-2 ring-[#1C1917] ring-offset-2 ring-offset-[#FAF8F5]'
                          : ''
                      } ${
                        isHighlighted
                          ? 'ring-2 ring-[#2F6F4E] ring-offset-2 ring-offset-[#FAF8F5]'
                          : ''
                      }`}
                    >
                      {/* Top Row: Label, Capacity & Status Badge */}
                      <div className="flex w-full items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-7 min-w-8 items-center justify-center rounded-md border border-black/10 bg-white/80 px-1.5 text-sm font-bold text-[#1C1917] tabular-nums">
                            {table.label}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] tabular-nums">
                            <Users className="h-3 w-3" aria-hidden="true" />
                            {table.capacity}
                          </span>
                        </div>

                        {/* Semantic Status Pill */}
                        {table.status === 'available' && (
                          <span className="rounded-full bg-[#EBF5EF] px-2 py-0.5 text-[11px] font-semibold text-[#2F6F4E]">
                            Available
                          </span>
                        )}
                        {table.status === 'reserved' && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              overdue
                                ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                : linkedWl
                                  ? 'bg-[#EBF5EF] text-[#2F6F4E]'
                                  : 'bg-[#FEF3C7] text-[#B45309]'
                            }`}
                          >
                            {overdue
                              ? 'Overdue'
                              : linkedWl
                                ? `5m Hold · ${linkedWl.token}`
                                : 'Reserved'}
                          </span>
                        )}
                        {table.status === 'seated' && (
                          <span className="rounded-full bg-[#E2E8F0] px-2 py-0.5 text-[11px] font-semibold text-[#334155]">
                            {STAGE_LABELS[table.diningStage ?? 'just_seated']}
                          </span>
                        )}
                        {table.status === 'cleaning' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E7E5E4] px-2 py-0.5 text-[11px] font-semibold text-[#57534E]">
                            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                            Cleaning
                          </span>
                        )}
                      </div>

                      {/* Middle Content: Guest / Party / Stage or Availability Info */}
                      <div className="mt-3 min-h-[38px]">
                        {table.status === 'seated' && (
                          <>
                            <p className="truncate text-sm font-semibold text-[#1C1917]">
                              {table.currentGuestName ?? 'Walk-In Party'}
                            </p>
                            <div className="mt-1 flex items-center justify-between text-xs text-[#57534E] tabular-nums">
                              <span>
                                Party of {table.currentPartySize ?? table.capacity}
                              </span>
                              <span>{formatSeatedDuration(table.seatedAt)}</span>
                            </div>
                          </>
                        )}

                        {table.status === 'reserved' && (
                          <>
                            <p className="truncate text-sm font-semibold text-[#1C1917]">
                              {linkedRes?.guestName ??
                                linkedWl?.guestName ??
                                table.currentGuestName ??
                                'Reserved'}
                            </p>
                            <p
                              className={`mt-1 text-xs tabular-nums ${
                                overdue
                                  ? 'font-medium text-[#B91C1C]'
                                  : linkedWl
                                    ? 'font-medium text-[#2F6F4E]'
                                    : 'text-[#78716C]'
                              }`}
                            >
                              {linkedRes
                                ? `${formatTime12h(linkedRes.timeSlot)} · Party of ${linkedRes.partySize}`
                                : linkedWl
                                  ? `Queue called · Party of ${linkedWl.partySize}`
                                  : `Party of ${table.currentPartySize ?? table.capacity}`}
                            </p>
                          </>
                        )}

                        {table.status === 'cleaning' && (
                          <p className="text-xs leading-relaxed text-[#57534E]">
                            Busing in progress (~8m). Click to mark ready for next party.
                          </p>
                        )}

                        {table.status === 'available' && (
                          <p className="line-clamp-2 text-xs leading-relaxed text-[#57534E]">
                            {nextRes
                              ? `Next: ${formatTime12h(nextRes.timeSlot)} · ${nextRes.guestName}`
                              : table.adjacentTo.length > 0
                                ? `Open · Combinable with ${table.adjacentTo
                                    .map((id) => tables.find((t) => t.id === id)?.label)
                                    .filter(Boolean)
                                    .join(', ')}`
                                : 'Open for immediate seating'}
                          </p>
                        )}
                      </div>

                      {/* Footer Indicators: Combined Link or Highlighted Best-Fit */}
                      {(combinedLabel || isHighlighted) && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-black/5 pt-2">
                          {combinedLabel && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-semibold text-[#334155]">
                              <Link2 className="h-2.5 w-2.5" aria-hidden="true" />
                              Combined {combinedLabel}
                            </span>
                          )}
                          {isHighlighted && (
                            <span className="rounded bg-[#2F6F4E] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Best-Fit Match
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

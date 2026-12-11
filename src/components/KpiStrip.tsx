import { AlertTriangle, Clock, ListOrdered, Users, Utensils } from 'lucide-react';
import type { ShiftKpis } from '../engine/seatingEngine';

interface KpiStripProps {
  kpis: ShiftKpis;
}

export function KpiStrip({ kpis }: KpiStripProps) {
  return (
    <section aria-label="Live shift metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {/* Seat Occupancy */}
      <div className="rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] p-3.5">
        <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
          <span>Seat Occupancy</span>
          <Users className="h-3.5 w-3.5 text-[#78716C]" aria-hidden="true" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tracking-tight text-[#1C1917] tabular-nums">
            {kpis.occupancyPct}%
          </span>
          <span className="text-xs text-[#78716C] tabular-nums">
            {kpis.occupiedSeats}/{kpis.totalSeats} seats
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F5F2EC]">
          <div
            className="h-full rounded-full bg-[#2F6F4E] transition-all duration-300"
            style={{ width: `${Math.min(100, kpis.occupancyPct)}%` }}
          />
        </div>
      </div>

      {/* Covers Served */}
      <div className="rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] p-3.5">
        <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
          <span>Covers Served</span>
          <Utensils className="h-3.5 w-3.5 text-[#78716C]" aria-hidden="true" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tracking-tight text-[#1C1917] tabular-nums">
            {kpis.coversServedToday}
          </span>
          <span className="text-xs text-[#78716C]">guests tonight</span>
        </div>
        <p className="mt-1.5 text-xs text-[#78716C] tabular-nums">
          {kpis.seatedTablesCount} of {kpis.totalTablesCount} tables seated
        </p>
      </div>

      {/* Avg Walk-In Wait */}
      <div className="rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] p-3.5">
        <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
          <span>Est. Walk-In Wait</span>
          <Clock className="h-3.5 w-3.5 text-[#78716C]" aria-hidden="true" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold tracking-tight text-[#1C1917] tabular-nums">
            {kpis.activeWaitlistCount === 0
              ? '0m'
              : kpis.avgWaitMin === 0
                ? 'Now'
                : `${kpis.avgWaitMin}m`}
          </span>
          <span className="text-xs text-[#78716C]">avg live quote</span>
        </div>
        <p className="mt-1.5 text-xs text-[#78716C]">
          Computed from floor stages
        </p>
      </div>

      {/* Active Waitlist */}
      <div className="rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] p-3.5">
        <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
          <span>Active Waitlist</span>
          <ListOrdered className="h-3.5 w-3.5 text-[#78716C]" aria-hidden="true" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tracking-tight text-[#1C1917] tabular-nums">
            {kpis.activeWaitlistCount}
          </span>
          <span className="text-xs text-[#78716C]">
            {kpis.activeWaitlistCount === 1 ? 'party' : 'parties'}
          </span>
        </div>
        <p className="mt-1.5 text-xs text-[#78716C] tabular-nums">
          {kpis.waitingGuestsCount} guests waiting
        </p>
      </div>

      {/* No-Show Rate */}
      <div className="col-span-2 rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] p-3.5 sm:col-span-1">
        <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
          <span>No-Show Rate</span>
          <AlertTriangle
            className={`h-3.5 w-3.5 ${
              kpis.overdueCount > 0 ? 'text-[#B91C1C]' : 'text-[#78716C]'
            }`}
            aria-hidden="true"
          />
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tracking-tight text-[#1C1917] tabular-nums">
            {kpis.noShowRatePct}%
          </span>
          <span className="text-xs text-[#78716C] tabular-nums">
            {kpis.totalNoShowsToday} released
          </span>
        </div>
        <p
          className={`mt-1.5 text-xs font-medium ${
            kpis.overdueCount > 0 ? 'text-[#B91C1C]' : 'text-[#2F6F4E]'
          }`}
        >
          {kpis.overdueCount > 0
            ? `${kpis.overdueCount} overdue (>15m grace)`
            : 'All arrivals on time'}
        </p>
      </div>
    </section>
  );
}

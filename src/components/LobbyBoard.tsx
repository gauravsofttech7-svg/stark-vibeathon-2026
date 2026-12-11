import { useMemo } from 'react';
import {
  ArrowRight,
  BellRing,
  Clock,
  Smartphone,
  Users,
} from 'lucide-react';
import {
  ZONE_LABELS,
  countCompetingWaitlistAhead,
  estimateWalkInWait,
  formatTime12h,
  getLiveWaitTimesByBracket,
  maskGuestName,
} from '../engine/seatingEngine';
import type { Reservation, RestaurantTable, WaitlistEntry } from '../types';

interface LobbyBoardProps {
  restaurantName: string;
  tables: RestaurantTable[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  shiftDate: string;
  shiftTime: string;
  onJoinQueueOnPhone: () => void;
}

export function LobbyBoard({
  restaurantName,
  tables,
  reservations,
  waitlist,
  shiftDate,
  shiftTime,
  onJoinQueueOnPhone,
}: LobbyBoardProps) {
  const notifiedParties = useMemo(
    () =>
      waitlist
        .filter((w) => w.status === 'notified')
        .sort((a, b) => (a.notifiedAt ?? a.joinedAt) - (b.notifiedAt ?? b.joinedAt)),
    [waitlist]
  );

  const waitingParties = useMemo(
    () =>
      waitlist
        .filter((w) => w.status === 'waiting')
        .sort((a, b) => a.joinedAt - b.joinedAt),
    [waitlist]
  );

  const waitBrackets = useMemo(
    () =>
      getLiveWaitTimesByBracket(
        tables,
        reservations,
        waitlist,
        shiftDate,
        shiftTime
      ),
    [tables, reservations, waitlist, shiftDate, shiftTime]
  );

  const openTablesCount = useMemo(
    () => tables.filter((t) => t.status === 'available').length,
    [tables]
  );

  const getTableSummary = (ids?: string[]) => {
    if (!ids || ids.length === 0) return null;
    const matched = ids
      .map((id) => tables.find((t) => t.id === id))
      .filter((t): t is RestaurantTable => Boolean(t));
    if (matched.length === 0) return null;
    const label = matched.map((t) => t.label).join(' + ');
    const zone = ZONE_LABELS[matched[0].zone];
    return { label, zone };
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Entrance Display Header Banner */}
      <section className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 shadow-xs sm:p-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF5EF] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#2F6F4E]">
                <span className="h-2 w-2 rounded-full bg-[#2F6F4E]" aria-hidden="true" />
                Live Entrance Board
              </span>
              <span className="text-xs font-medium text-[#78716C] tabular-nums">
                Updated {formatTime12h(shiftTime)}
              </span>
            </div>
            <h1 className="font-display mt-2 text-3xl tracking-tight text-[#1C1917] sm:text-4xl">
              {restaurantName} — Walk-In Queue
            </h1>
            <p className="mt-1 text-sm text-[#57534E]">
              Wait comfortably outside or nearby. Watch your token below or check live progress on your phone.
            </p>
          </div>

          <button
            type="button"
            onClick={onJoinQueueOnPhone}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2F6F4E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#25593E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:w-auto"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Join Queue on Your Phone</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* NOW CALLING Section — High-contrast entrance attention block */}
      <section
        aria-label="Now calling"
        className="rounded-2xl border border-[#D6D3D1] bg-[#1C1917] p-5 text-[#FAF8F5] shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-3.5">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#6EE7B7]" aria-hidden="true" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#FAF8F5]">
              Now Calling — Please Check In at Host Stand
            </h2>
          </div>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-[#E7E5E4] tabular-nums">
            {notifiedParties.length === 0
              ? 'Standby'
              : `${notifiedParties.length} ${notifiedParties.length === 1 ? 'party' : 'parties'} ready · 5-min hold`}
          </span>
        </div>

        {notifiedParties.length === 0 ? (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-base font-medium text-[#FAF8F5]">
                No tokens currently being called
              </p>
              <p className="mt-1 text-xs text-[#D6D3D1]">
                {openTablesCount > 0
                  ? `${openTablesCount} dining ${openTablesCount === 1 ? 'table is' : 'tables are'} open right now — join the live queue or check in with our host.`
                  : 'Tables are currently full and turning over. Join the queue on your phone to hold your spot.'}
              </p>
            </div>
            <span className="shrink-0 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#FDE68A]">
              5-min hold when called
            </span>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {notifiedParties.map((entry) => {
              const tableInfo = getTableSummary(entry.notifiedTableIds);
              return (
                <article
                  key={entry.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#2F6F4E] bg-[#292524] p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-4">
                    <div className="rounded-xl bg-[#2F6F4E] px-4 py-2.5 text-center">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                        Token
                      </p>
                      <p className="font-mono text-2xl font-bold tracking-wide text-white sm:text-3xl">
                        {entry.token}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-lg font-semibold text-white sm:text-xl">
                        {maskGuestName(entry.guestName)}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#D6D3D1]">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          Party of {entry.partySize}
                        </span>
                        {tableInfo && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[#6EE7B7]">
                              Table {tableInfo.label} ({tableInfo.zone})
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 self-start rounded-lg bg-[#FEF3C7] px-3 py-1.5 text-xs font-bold text-[#92400E] sm:self-center">
                    Table Ready · 5m Hold
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Main Split: Live Wait Times (left/top) + Up Next in Queue (right/bottom) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Live Wait Times Card */}
        <section
          aria-label="Live wait times by party size"
          className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#F0ECE4] pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">
                Live Wait Times
              </h2>
              <p className="text-xs text-[#78716C]">
                Calculated in real time from active dining tables
              </p>
            </div>
            <Clock className="h-4 w-4 text-[#78716C]" aria-hidden="true" />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            {waitBrackets.map((bracket) => {
              const isImmediate = bracket.minutes === 0;
              return (
                <div
                  key={bracket.id}
                  className={`rounded-xl border p-3.5 ${
                    isImmediate
                      ? 'border-[#C6DFD1] bg-[#EBF5EF]/60'
                      : 'border-[#E7E5E4] bg-[#FAF8F5]'
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                    {bracket.shortLabel} Guests
                  </p>
                  <p
                    className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
                      isImmediate ? 'text-[#2F6F4E]' : 'text-[#1C1917]'
                    }`}
                  >
                    {isImmediate ? 'Seat Now' : `~${bracket.minutes} min`}
                  </p>
                  <p className="mt-1 text-[11px] text-[#78716C] tabular-nums">
                    {bracket.partiesWaiting === 0
                      ? isImmediate
                        ? 'Open table ready'
                        : 'No line ahead'
                      : `${bracket.partiesWaiting} ${bracket.partiesWaiting === 1 ? 'party' : 'parties'} in queue`}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl border border-[#ECE8E1] bg-[#FAF8F5] p-3.5 text-xs text-[#57534E]">
            <p className="font-semibold text-[#1C1917]">No need to crowd the entrance</p>
            <p className="mt-1 leading-relaxed">
              Join from your phone to receive a live digital pass with your queue token, position, and instant alert when your table is set.
            </p>
          </div>
        </section>

        {/* Up Next in Queue List */}
        <section
          aria-label="Up next in queue"
          className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#F0ECE4] pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">
                Up Next in Queue
              </h2>
              <p className="text-xs text-[#78716C]">
                Names are privacy-masked · Tokens are called as matching tables turn over
              </p>
            </div>
            <span className="rounded-full bg-[#F5F2EC] px-2.5 py-1 text-xs font-semibold text-[#57534E] tabular-nums">
              {waitingParties.length}{' '}
              {waitingParties.length === 1 ? 'party' : 'parties'} waiting
            </span>
          </div>

          {waitingParties.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#E7E5E4] bg-[#FAF8F5] px-5 py-10 text-center">
              <p className="text-base font-semibold text-[#1C1917]">
                No line right now
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                Walk straight to the host stand or grab a digital pass from your phone.
              </p>
            </div>
          ) : (
            <ol className="mt-4 divide-y divide-[#F0ECE4]">
              {waitingParties.map((entry, idx) => {
                const ahead = countCompetingWaitlistAhead(
                  waitingParties,
                  entry.partySize,
                  entry.zonePreference,
                  idx
                );
                const est = estimateWalkInWait(
                  tables,
                  reservations,
                  entry.partySize,
                  entry.zonePreference,
                  shiftDate,
                  shiftTime,
                  ahead
                );

                return (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E7E5E4] bg-[#FAF8F5] text-xs font-bold text-[#57534E] tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="shrink-0 rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] px-2.5 py-1 font-mono text-sm font-bold text-[#1C1917]">
                        {entry.token}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1C1917] sm:text-base">
                          {maskGuestName(entry.guestName)}
                        </p>
                        <p className="text-xs text-[#57534E]">
                          Party of {entry.partySize} · {ZONE_LABELS[entry.zonePreference]}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                        est.minutes === 0
                          ? 'bg-[#EBF5EF] text-[#2F6F4E]'
                          : 'bg-[#FEF3C7] text-[#B45309]'
                      }`}
                    >
                      {est.minutes === 0 ? 'Ready Next' : `~${est.minutes} min`}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

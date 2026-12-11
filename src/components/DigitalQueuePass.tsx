import { useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  LogOut,
  Monitor,
  Users,
} from 'lucide-react';
import {
  ZONE_LABELS,
  countCompetingWaitlistAhead,
  estimateWalkInWait,
} from '../engine/seatingEngine';
import type { Reservation, RestaurantTable, WaitlistEntry } from '../types';

interface DigitalQueuePassProps {
  entry: WaitlistEntry;
  allWaitlist: WaitlistEntry[];
  tables: RestaurantTable[];
  reservations: Reservation[];
  shiftDate: string;
  shiftTime: string;
  onLeaveQueue: (waitlistId: string) => void;
  onSwitchToLobby?: () => void;
  onSwitchToHost?: () => void;
  onJoinAnother?: () => void;
}

export function DigitalQueuePass({
  entry,
  allWaitlist,
  tables,
  reservations,
  shiftDate,
  shiftTime,
  onLeaveQueue,
  onSwitchToLobby,
  onSwitchToHost,
  onJoinAnother,
}: DigitalQueuePassProps) {
  const [copiedToken, setCopiedToken] = useState(false);

  const waitingOnly = allWaitlist.filter((w) => w.status === 'waiting');
  const waitingIndex = waitingOnly.findIndex((w) => w.id === entry.id);

  const competingAhead =
    entry.status === 'waiting' && waitingIndex >= 0
      ? countCompetingWaitlistAhead(
          waitingOnly,
          entry.partySize,
          entry.zonePreference,
          waitingIndex
        )
      : 0;

  const liveEstimate =
    entry.status === 'waiting'
      ? estimateWalkInWait(
          tables,
          reservations,
          entry.partySize,
          entry.zonePreference,
          shiftDate,
          shiftTime,
          competingAhead
        )
      : null;

  const heldTableLabels = (entry.notifiedTableIds ?? [])
    .map((id) => tables.find((t) => t.id === id)?.label)
    .filter(Boolean)
    .join(' + ');

  const heldTableZone = entry.notifiedTableIds?.length
    ? tables.find((t) => t.id === entry.notifiedTableIds?.[0])?.zone
    : undefined;

  const handleCopyToken = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(entry.token);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = entry.token;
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
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2000);
    }
  };

  // Stage index: 0 = In Queue, 1 = Table Ready (5-min hold), 2 = Seated
  const currentStage =
    entry.status === 'seated'
      ? 2
      : entry.status === 'notified'
        ? 1
        : entry.status === 'waiting'
          ? 0
          : -1;

  const stages = [
    { key: 'queue', label: 'In Queue', sublabel: 'Live tracking' },
    { key: 'ready', label: 'Table Ready', sublabel: '5-min hold' },
    { key: 'seated', label: 'Seated', sublabel: 'Enjoy dinner' },
  ];

  const cardBorder =
    entry.status === 'notified'
      ? 'border-[#2F6F4E]'
      : entry.status === 'seated'
        ? 'border-[#CBD5E1]'
        : entry.status === 'left'
          ? 'border-[#E7E5E4]'
          : 'border-[#D6D3D1]';

  return (
    <section
      aria-live="polite"
      className={`rounded-2xl border bg-[#FFFFFF] p-5 shadow-xs sm:p-7 ${cardBorder}`}
    >
      {/* Prominent Table Ready Banner when Notified */}
      {entry.status === 'notified' && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-xl border border-[#2F6F4E]/30 bg-[#EBF5EF] p-4"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2F6F4E] text-white">
            <BellRing className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#2F6F4E]">
              Table Ready — 5-Minute Hold
            </p>
            <p className="mt-1 text-sm font-semibold text-[#1C1917]">
              Your table is ready! Please head to the host stand within 5 minutes.
            </p>
            {heldTableLabels && (
              <p className="mt-1 text-xs font-medium text-[#2F6F4E]">
                Holding Table {heldTableLabels}
                {heldTableZone ? ` · ${ZONE_LABELS[heldTableZone]}` : ''} for your party of{' '}
                {entry.partySize}.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Header Row: Guest Greeting + Copyable Queue Token */}
      <div className="flex flex-col items-start justify-between gap-4 border-b border-[#E7E5E4] pb-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              entry.status === 'notified'
                ? 'bg-[#EBF5EF] text-[#2F6F4E]'
                : entry.status === 'seated'
                  ? 'bg-[#E2E8F0] text-[#334155]'
                  : entry.status === 'left'
                    ? 'bg-[#F5F5F4] text-[#78716C]'
                    : 'bg-[#FEF3C7] text-[#B45309]'
            }`}
          >
            {entry.status === 'seated' || entry.status === 'notified' ? (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Clock className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">
              Live Digital Queue Pass
            </p>
            <h2 className="font-display mt-0.5 text-2xl text-[#1C1917] sm:text-3xl">
              {entry.guestName}
            </h2>
          </div>
        </div>

        {/* Copyable Token Pill */}
        <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] px-3.5 py-2 sm:w-auto">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#78716C]">
              Queue Token
            </p>
            <p className="font-mono text-xl font-bold tracking-wide text-[#1C1917]">
              {entry.token}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyToken}
            aria-label={`Copy queue token ${entry.token}`}
            className="ml-2 inline-flex items-center gap-1 rounded-lg border border-[#D6D3D1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#FAF8F5]"
          >
            {copiedToken ? (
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

      {/* 3-Stage Visual Progress */}
      {entry.status !== 'left' ? (
        <div className="mt-5" aria-label="Queue progress">
          <ol className="grid grid-cols-3 gap-2">
            {stages.map((stage, idx) => {
              const isCompleted = currentStage > idx;
              const isCurrent = currentStage === idx;
              return (
                <li
                  key={stage.key}
                  className={`rounded-xl border px-2.5 py-2.5 text-center transition-colors sm:px-3 ${
                    isCurrent
                      ? idx === 1
                        ? 'border-[#2F6F4E] bg-[#EBF5EF] text-[#1C1917]'
                        : idx === 2
                          ? 'border-[#334155] bg-[#F4F6F8] text-[#1C1917]'
                          : 'border-[#B45309]/50 bg-[#FFFBEB] text-[#1C1917]'
                      : isCompleted
                        ? 'border-[#C6DFD1] bg-[#FAF8F5] text-[#2F6F4E]'
                        : 'border-[#ECE8E1] bg-[#FAF8F5]/60 text-[#A8A29E]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                        isCompleted
                          ? 'bg-[#2F6F4E] text-white'
                          : isCurrent
                            ? idx === 1
                              ? 'bg-[#2F6F4E] text-white'
                              : idx === 2
                                ? 'bg-[#334155] text-white'
                                : 'bg-[#B45309] text-white'
                            : 'bg-[#E7E5E4] text-[#78716C]'
                      }`}
                    >
                      {isCompleted ? <Check className="h-3 w-3" /> : idx + 1}
                    </span>
                    <span className="text-xs font-semibold leading-tight">
                      {stage.label}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-[#78716C]">{stage.sublabel}</p>
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-4 text-xs text-[#57534E]">
          You have left the live queue. Your spot has been released to other waiting guests.
        </div>
      )}

      {/* Live Queue Metrics */}
      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-[#FAF8F5] p-3">
          <dt className="text-[11px] font-medium text-[#78716C]">Queue Position</dt>
          <dd className="mt-1 text-sm font-semibold text-[#1C1917] tabular-nums">
            {entry.status === 'notified'
              ? 'Called Now'
              : entry.status === 'seated'
                ? 'Seated'
                : entry.status === 'left'
                  ? '—'
                  : `#${competingAhead + 1} for your size`}
          </dd>
        </div>

        <div className="rounded-xl bg-[#FAF8F5] p-3">
          <dt className="text-[11px] font-medium text-[#78716C]">Live Est. Wait</dt>
          <dd
            className={`mt-1 text-sm font-semibold tabular-nums ${
              entry.status === 'notified' || liveEstimate?.minutes === 0
                ? 'text-[#2F6F4E]'
                : 'text-[#1C1917]'
            }`}
          >
            {entry.status === 'notified'
              ? 'Ready Now'
              : entry.status === 'seated'
                ? 'Complete'
                : entry.status === 'left'
                  ? '—'
                  : liveEstimate?.minutes === 0
                    ? 'Ready Soon'
                    : `~${liveEstimate?.minutes ?? entry.quotedWaitMin} min`}
          </dd>
        </div>

        <div className="rounded-xl bg-[#FAF8F5] p-3">
          <dt className="text-[11px] font-medium text-[#78716C]">Party Size</dt>
          <dd className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-[#1C1917]">
            <Users className="h-3.5 w-3.5 text-[#78716C]" aria-hidden="true" />
            <span>
              {entry.partySize} {entry.partySize === 1 ? 'Guest' : 'Guests'}
            </span>
          </dd>
        </div>

        <div className="rounded-xl bg-[#FAF8F5] p-3">
          <dt className="text-[11px] font-medium text-[#78716C]">
            {heldTableLabels ? 'Assigned Table' : 'Seating Area'}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-[#1C1917]">
            {heldTableLabels
              ? `Table ${heldTableLabels}`
              : ZONE_LABELS[entry.zonePreference]}
          </dd>
        </div>
      </dl>

      {/* Dynamic Floor Context Note */}
      {entry.status === 'waiting' && liveEstimate && (
        <p className="mt-4 rounded-xl border border-[#ECE8E1] bg-[#FAF8F5] px-3.5 py-2.5 text-xs text-[#57534E]">
          <strong className="text-[#1C1917]">Live Floor Update:</strong> {liveEstimate.reason}.
          Wait comfortably nearby — your token{' '}
          <strong className="font-mono text-[#1C1917]">{entry.token}</strong> will appear on
          the entrance Lobby Display and update here the moment your table is ready.
        </p>
      )}

      {entry.notes && (
        <p className="mt-3 text-xs text-[#78716C]">Note: {entry.notes}</p>
      )}

      {/* Actions Row */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F0ECE4] pt-4">
        <div className="flex flex-wrap items-center gap-2">
          {onSwitchToLobby && (
            <button
              type="button"
              onClick={onSwitchToLobby}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#292524]"
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View Lobby Display</span>
            </button>
          )}
          {onSwitchToHost && (
            <button
              type="button"
              onClick={onSwitchToHost}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3D1] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#FAF8F5]"
            >
              <span>Host Stand</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {onJoinAnother && (entry.status === 'seated' || entry.status === 'left') && (
            <button
              type="button"
              onClick={onJoinAnother}
              className="rounded-lg bg-[#2F6F4E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#25593E]"
            >
              Join Queue Again
            </button>
          )}
        </div>

        {(entry.status === 'waiting' || entry.status === 'notified') && (
          <button
            type="button"
            onClick={() => onLeaveQueue(entry.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FCA5A5] bg-white px-3.5 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Leave Queue</span>
          </button>
        )}
      </div>
    </section>
  );
}

import { Clock, FastForward, Lock, RotateCcw, Unlock, UtensilsCrossed } from 'lucide-react';
import { formatTime12h, timeToMinutes } from '../engine/seatingEngine';

export type ActiveView = 'host' | 'guest' | 'lobby';

interface HeaderProps {
  restaurantName: string;
  shiftTime: string;
  activeView: ActiveView;
  overdueCount: number;
  notifiedCount: number;
  kioskLocked: boolean;
  onChangeView: (view: ActiveView) => void;
  onToggleKioskLock: () => void;
  onAdvanceTime: () => void;
  onResetDemo: () => void;
}

export function Header({
  restaurantName,
  shiftTime,
  activeView,
  overdueCount,
  notifiedCount,
  kioskLocked,
  onChangeView,
  onToggleKioskLock,
  onAdvanceTime,
  onResetDemo,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E7E5E4] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        {/* Brand Identity */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] text-[#2F6F4E] sm:h-9 sm:w-9">
            <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-xl leading-none tracking-tight text-[#1C1917] sm:text-2xl">
                TableFlow
              </span>
              <span className="hidden text-xs font-medium text-[#78716C] lg:inline">
                / {restaurantName}
              </span>
            </div>
            <p className="truncate text-[11px] font-medium text-[#78716C]">
              Friday Dinner Service
            </p>
          </div>
        </div>

        {/* Role View Switcher — 3 clean views */}
        <nav
          aria-label="Workspace view"
          className="order-3 grid w-full grid-cols-3 items-center gap-1 rounded-lg border border-[#E7E5E4] bg-[#F5F2EC] p-1 md:order-2 md:flex md:w-auto"
        >
          <button
            type="button"
            onClick={() => onChangeView('host')}
            aria-pressed={activeView === 'host'}
            className={`relative flex items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:px-3.5 sm:text-sm ${
              activeView === 'host'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            {kioskLocked && (
              <Lock className="h-3 w-3 shrink-0 text-[#78716C]" aria-hidden="true" />
            )}
            <span>Host Stand</span>
            {overdueCount > 0 && activeView !== 'host' && (
              <span
                className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[10px] font-semibold text-white"
                aria-label={`${overdueCount} overdue`}
              >
                {overdueCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeView('guest')}
            aria-pressed={activeView === 'guest'}
            className={`flex items-center justify-center whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:px-3.5 sm:text-sm ${
              activeView === 'guest'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Guest Portal
          </button>

          <button
            type="button"
            onClick={() => onChangeView('lobby')}
            aria-pressed={activeView === 'lobby'}
            className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:px-3.5 sm:text-sm ${
              activeView === 'lobby'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <span>Lobby Display</span>
            {notifiedCount > 0 && activeView !== 'lobby' && (
              <span
                className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#2F6F4E] px-1 text-[10px] font-semibold text-white"
                aria-label={`${notifiedCount} calling now`}
              >
                {notifiedCount}
              </span>
            )}
          </button>
        </nav>

        {/* Shift Clock & Demo Controls */}
        <div className="order-2 flex shrink-0 items-center gap-1.5 sm:gap-2 md:order-3">
          <div className="flex items-center rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] text-xs sm:text-sm">
            <div className="flex items-center gap-1 px-2 py-1.5 text-[#1C1917] sm:gap-1.5 sm:px-2.5">
              <Clock className="h-3.5 w-3.5 text-[#78716C]" aria-hidden="true" />
              <span className="font-semibold tabular-nums">
                {formatTime12h(shiftTime)}
              </span>
            </div>
            <button
              type="button"
              onClick={onAdvanceTime}
              disabled={timeToMinutes(shiftTime) >= 23 * 60 + 45}
              title={
                timeToMinutes(shiftTime) >= 23 * 60 + 45
                  ? 'End of service day reached (11:45 PM)'
                  : 'Simulate +15 minutes of service (progresses dining stages, finishes cleaning, updates late arrivals)'
              }
              className="flex items-center gap-1 border-l border-[#E7E5E4] px-2 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#EFECE6] hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:cursor-not-allowed disabled:opacity-45 sm:px-2.5"
            >
              <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>+15m</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleKioskLock}
            title={
              kioskLocked
                ? 'Kiosk Lock Active (Host Stand requires Staff PIN 1234)'
                : 'Lock into Guest/Lobby Kiosk Mode (requires Staff PIN to return to Host Stand)'
            }
            aria-label={kioskLocked ? 'Unlock staff kiosk mode' : 'Lock into guest kiosk mode'}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:px-3 ${
              kioskLocked
                ? 'border-[#B45309] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                : 'border-[#E7E5E4] bg-[#FFFFFF] text-[#57534E] hover:border-[#D6D3D1] hover:bg-[#FAF8F5] hover:text-[#1C1917]'
            }`}
          >
            {kioskLocked ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">{kioskLocked ? 'Kiosk Locked' : 'Kiosk Lock'}</span>
          </button>

          <button
            type="button"
            onClick={onResetDemo}
            title="Reset to the Friday Peak Dinner Rush demo dataset"
            aria-label="Reset demo"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E5E4] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:border-[#D6D3D1] hover:bg-[#FAF8F5] hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:px-3"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Reset Demo</span>
          </button>
        </div>
      </div>
    </header>
  );
}

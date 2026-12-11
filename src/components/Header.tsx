import { Clock, FastForward, RotateCcw, UtensilsCrossed } from 'lucide-react';
import { formatTime12h, timeToMinutes } from '../engine/seatingEngine';

export type ActiveView = 'host' | 'guest';

interface HeaderProps {
  restaurantName: string;
  shiftTime: string;
  activeView: ActiveView;
  overdueCount: number;
  onChangeView: (view: ActiveView) => void;
  onAdvanceTime: () => void;
  onResetDemo: () => void;
}

export function Header({
  restaurantName,
  shiftTime,
  activeView,
  overdueCount,
  onChangeView,
  onAdvanceTime,
  onResetDemo,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E7E5E4] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] text-[#2F6F4E]">
            <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl leading-none tracking-tight text-[#1C1917]">
                TableFlow
              </span>
              <span className="hidden text-xs font-medium text-[#78716C] sm:inline">
                / {restaurantName}
              </span>
            </div>
            <p className="text-[11px] font-medium text-[#78716C]">
              Friday Dinner Service
            </p>
          </div>
        </div>

        {/* Role View Switcher */}
        <nav
          aria-label="Workspace view"
          className="order-3 flex w-full items-center rounded-lg border border-[#E7E5E4] bg-[#F5F2EC] p-1 sm:order-2 sm:w-auto"
        >
          <button
            type="button"
            onClick={() => onChangeView('host')}
            aria-pressed={activeView === 'host'}
            className={`relative flex-1 rounded-md px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:flex-none ${
              activeView === 'host'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Host Stand
            {overdueCount > 0 && activeView !== 'host' && (
              <span
                className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[10px] font-semibold text-white"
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
            className={`flex-1 rounded-md px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:flex-none ${
              activeView === 'guest'
                ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Guest Booking
          </button>
        </nav>

        {/* Shift Clock & Demo Controls */}
        <div className="order-2 flex items-center gap-2 sm:order-3">
          <div className="flex items-center rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] text-sm">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[#1C1917]">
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
              className="flex items-center gap-1 border-l border-[#E7E5E4] px-2.5 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#EFECE6] hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>+15m</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onResetDemo}
            title="Reset to the Friday Peak Dinner Rush demo dataset"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E5E4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:border-[#D6D3D1] hover:bg-[#FAF8F5] hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Reset Demo</span>
          </button>
        </div>
      </div>
    </header>
  );
}

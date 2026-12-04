import { Bike, Flame, Volume2, VolumeX } from 'lucide-react'
import { unlockAudio } from '../utils/audio'
import type { StreakStats } from '../utils/overload'

interface HeaderProps {
  streakStats: StreakStats
  muted: boolean
  onToggleMute: () => void
  onQuickLaunchBike: () => void
}

export function Header({
  streakStats,
  muted,
  onToggleMute,
  onQuickLaunchBike,
}: HeaderProps) {
  const { currentWeek, weeklyStreak } = streakStats

  return (
    <header className="ios-glass sticky top-0 z-30 border-b border-white/[0.08] safe-top">
      <div className="duo-shell safe-x flex items-center justify-between gap-3 py-2.5">
        {/* Left: Apple-clean title & status line */}
        <div className="min-w-0">
          <h1 className="font-display truncate text-[20px] font-bold tracking-tight text-white leading-tight">
            10-Min Iron
          </h1>
          <div className="mt-0.5 flex items-center gap-2 text-[12px] font-medium tabular-nums">
            <span
              className={
                currentWeek.wonWeek ? 'text-[#30D158]' : 'text-[#FF9F0A]'
              }
            >
              {currentWeek.coreCount}/{currentWeek.coreTarget} Core
            </span>
            {weeklyStreak > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[#FF9F0A]">
                <Flame className="h-3 w-3 fill-[#FF9F0A]" />
                {weeklyStreak}w
              </span>
            )}
            {currentWeek.bonusCount > 0 && (
              <span className="text-[#64D2FF]">+{currentWeek.bonusCount} Bonus</span>
            )}
          </div>
        </div>

        {/* Right: Minimal iOS utility pills */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              onQuickLaunchBike()
            }}
            aria-label="Quick launch Stationary Bike"
            className="flex h-10 items-center gap-1.5 rounded-full bg-[#1C1C1E] px-3.5 text-[13px] font-semibold text-[#64D2FF] transition active:bg-[#2C2C2E]"
          >
            <Bike className="h-4 w-4" />
            <span>Bike</span>
          </button>

          <button
            type="button"
            onClick={() => {
              unlockAudio()
              onToggleMute()
            }}
            aria-label={muted ? 'Unmute timer audio' : 'Mute timer audio'}
            className={`flex h-10 w-10 items-center justify-center rounded-full bg-[#1C1C1E] transition active:bg-[#2C2C2E] ${
              muted ? 'text-[#8E8E93]' : 'text-[#30D158]'
            }`}
          >
            {muted ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </div>
    </header>
  )
}

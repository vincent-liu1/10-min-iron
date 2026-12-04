import { Bike, Dumbbell, Flame, Sparkles, Volume2, VolumeX } from 'lucide-react'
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
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-xl safe-top">
      <div className="duo-shell safe-x flex items-center justify-between gap-2 py-2">
        {/* Left: Brand + Duo-style Streak & Core Pills */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-amber-400 to-amber-600 text-zinc-950 shadow-[0_3px_0_#92400e]">
            <Dumbbell className="h-5 w-5 stroke-[2.6]" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-black tracking-tight text-zinc-50 leading-none">
              10-Min Iron
            </h1>
            <div className="mt-1 flex items-center gap-1.5">
              {/* Duo-style Weekly Core Pill */}
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-black tabular-nums ${
                  currentWeek.wonWeek
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                    : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                }`}
              >
                {currentWeek.coreCount}/{currentWeek.coreTarget} Core
              </span>

              {/* Duo-style Streak Flame */}
              <span
                title="Consecutive weeks hitting all Core days"
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-black tabular-nums ${
                  weeklyStreak > 0
                    ? 'bg-orange-500/20 text-orange-300 ring-1 ring-orange-500/35'
                    : 'bg-zinc-900 text-zinc-500 ring-1 ring-zinc-800'
                }`}
              >
                <Flame
                  className={`h-3 w-3 ${
                    weeklyStreak > 0
                      ? 'fill-orange-400 text-orange-400'
                      : 'text-zinc-500'
                  }`}
                />
                {weeklyStreak}w
              </span>

              {currentWeek.bonusCount > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-black text-sky-300 tabular-nums">
                  <Sparkles className="h-2.5 w-2.5" />+{currentWeek.bonusCount}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Quick Bike + Mute */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              onQuickLaunchBike()
            }}
            aria-label="Quick launch Stationary Bike"
            className="btn-duo-surface flex h-11 items-center gap-1.5 rounded-2xl border border-sky-500/35 bg-sky-500/15 px-3 text-xs font-black text-sky-200 hover:bg-sky-500/25"
          >
            <Bike className="h-4 w-4 text-sky-300" />
            <span>Bike</span>
          </button>

          <button
            type="button"
            onClick={() => {
              unlockAudio()
              onToggleMute()
            }}
            aria-label={muted ? 'Unmute timer audio' : 'Mute timer audio'}
            className={`btn-duo-surface flex h-11 w-11 items-center justify-center rounded-2xl border ${
              muted
                ? 'border-zinc-700 bg-zinc-900 text-zinc-400'
                : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </header>
  )
}

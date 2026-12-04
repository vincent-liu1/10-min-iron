import { Check, Moon, Sparkles } from 'lucide-react'
import { DEFAULT_SCHEDULE, WEEK_DAY_ORDER } from '../data/schedule'
import type { DayKind, DayOfWeek, WeekSummary } from '../types'

interface DayPillsProps {
  selectedDay: DayOfWeek
  todayDay: DayOfWeek
  dayKinds: Record<DayOfWeek, DayKind>
  currentWeek: WeekSummary
  onSelectDay: (day: DayOfWeek) => void
}

export function DayPills({
  selectedDay,
  todayDay,
  dayKinds,
  currentWeek,
  onSelectDay,
}: DayPillsProps) {
  const completedCoreSet = new Set(currentWeek.coreCompletedDays)
  const completedBonusDays = new Set<DayOfWeek>()
  const restDays = new Set<DayOfWeek>()

  for (const s of currentWeek.sessions) {
    if (
      s.sessionKind === 'bonus-strength' ||
      s.sessionKind === 'bonus-parent' ||
      s.sessionKind === 'bonus-bike'
    ) {
      completedBonusDays.add(s.scheduledDay)
    } else if (s.sessionKind === 'rest') {
      restDays.add(s.scheduledDay)
    }
  }

  const coreProgressPct =
    currentWeek.coreTarget > 0
      ? Math.min(100, Math.round((currentWeek.coreCount / currentWeek.coreTarget) * 100))
      : 0

  return (
    <div className="safe-x pt-2.5 pb-2">
      {/* Duo-style Weekly Goal Strip */}
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider">
          <span className={currentWeek.wonWeek ? 'text-emerald-400' : 'text-amber-300'}>
            {currentWeek.wonWeek
              ? 'Week Won! Streak Safe'
              : `Core Goal: ${currentWeek.coreCount} of ${currentWeek.coreTarget}`}
          </span>
        </div>
        <div className="h-2 w-28 overflow-hidden rounded-full bg-zinc-900 ring-1 ring-zinc-800 md:w-44">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              currentWeek.wonWeek
                ? 'bg-gradient-to-r from-emerald-400 to-teal-300'
                : 'bg-gradient-to-r from-amber-400 to-emerald-400'
            }`}
            style={{ width: `${coreProgressPct}%` }}
          />
        </div>
      </div>

      {/* 7 Tactile Fri-Thu Nodes */}
      <div className="grid grid-cols-7 gap-1.5 md:gap-2.5">
        {WEEK_DAY_ORDER.map((dow) => {
          const base = DEFAULT_SCHEDULE[dow]
          const kind = dayKinds[dow] ?? base.kind
          const isSelected = dow === selectedDay
          const isToday = dow === todayDay
          const isCoreDone = completedCoreSet.has(dow)
          const isBonusDone = completedBonusDays.has(dow)
          const isRestDone = restDays.has(dow)

          let nodeStyle =
            'border-zinc-800 bg-zinc-900/85 text-zinc-400 shadow-[0_3px_0_#18181b]'

          if (isSelected) {
            nodeStyle =
              kind === 'core'
                ? 'border-amber-400 bg-gradient-to-b from-amber-400/25 to-amber-500/15 text-amber-50 shadow-[0_3px_0_#b45309]'
                : 'border-sky-400 bg-gradient-to-b from-sky-400/25 to-sky-500/15 text-sky-50 shadow-[0_3px_0_#0369a1]'
          } else if (isCoreDone) {
            nodeStyle =
              'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 shadow-[0_3px_0_#064e3b]'
          } else if (isBonusDone) {
            nodeStyle =
              'border-sky-400/45 bg-sky-500/15 text-sky-200 shadow-[0_3px_0_#0c4a6e]'
          } else if (isRestDone) {
            nodeStyle =
              'border-indigo-400/35 bg-indigo-500/10 text-indigo-200 shadow-[0_3px_0_#1e1b4b]'
          }

          return (
            <button
              key={dow}
              type="button"
              onClick={() => onSelectDay(dow)}
              className={`relative flex min-h-14 flex-col items-center justify-center rounded-2xl border px-1 py-1.5 transition active:translate-y-[2px] ${nodeStyle}`}
            >
              <span className="text-[11px] font-black tracking-tight">
                {base.shortLabel}
              </span>

              <div className="mt-1 flex h-5 w-5 items-center justify-center rounded-full">
                {isCoreDone ? (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-zinc-950">
                    <Check className="h-3.5 w-3.5 stroke-[3.2]" />
                  </span>
                ) : isBonusDone ? (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-400 text-zinc-950">
                    <Sparkles className="h-3 w-3 stroke-[2.8]" />
                  </span>
                ) : isRestDone ? (
                  <Moon className="h-3.5 w-3.5 text-indigo-300" />
                ) : (
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      isToday
                        ? kind === 'core'
                          ? 'bg-amber-400 ring-4 ring-amber-400/25'
                          : 'bg-sky-400 ring-4 ring-sky-400/25'
                        : kind === 'core'
                          ? 'border-2 border-amber-500/40'
                          : 'border-2 border-sky-500/35'
                    }`}
                  />
                )}
              </div>

              {isToday && (
                <span className="sr-only">(Today)</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

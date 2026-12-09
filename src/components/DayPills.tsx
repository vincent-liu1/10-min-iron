import { Check, Moon } from 'lucide-react'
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

  return (
    <div className="safe-x pt-3 pb-3">
      <div className="ios-card px-2 py-2">
        <div className="grid grid-cols-7 gap-1">
          {WEEK_DAY_ORDER.map((dow) => {
            const base = DEFAULT_SCHEDULE[dow]
            const kind = dayKinds[dow] ?? base.kind
            const isSelected = dow === selectedDay
            const isToday = dow === todayDay
            const isCoreDone = completedCoreSet.has(dow)
            const isBonusDone = completedBonusDays.has(dow)
            const isRestDone = restDays.has(dow)
            const showOptionalBonusCheck = kind === 'optional' && isBonusDone
            const showCoreUnfinishedBonusDot =
              kind === 'core' && !isCoreDone && isBonusDone

            const statusLabel = isCoreDone
              ? 'Core completed'
              : showOptionalBonusCheck
                ? 'Bonus completed'
                : isRestDone
                  ? 'Rest day'
                  : showCoreUnfinishedBonusDot
                    ? 'Core not started, bonus ride logged'
                    : 'Not started'

            return (
              <button
                key={dow}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${base.label}${isToday ? ' (Today)' : ''}, ${
                  kind === 'core' ? 'Core day' : 'Optional day'
                }, ${statusLabel}`}
                onClick={() => onSelectDay(dow)}
                className={`flex min-h-[62px] flex-col items-center justify-center rounded-[14px] py-1.5 transition ${
                  isSelected
                    ? 'bg-[#2C2C2E]'
                    : 'bg-transparent active:bg-white/[0.05]'
                }`}
              >
                <span
                  className={`text-[11px] font-semibold tracking-tight ${
                    isSelected
                      ? 'text-white'
                      : isToday
                        ? kind === 'core'
                          ? 'text-[#FF9F0A]'
                          : 'text-[#64D2FF]'
                        : 'text-[#8E8E93]'
                  }`}
                >
                  {base.shortLabel}
                </span>

                <div className="mt-1.5 flex h-7 w-7 items-center justify-center">
                  {isCoreDone ? (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#30D158] text-black">
                      <Check className="h-4 w-4 stroke-[2.8]" />
                    </span>
                  ) : showOptionalBonusCheck ? (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0A84FF] text-white">
                      <Check className="h-4 w-4 stroke-[2.8]" />
                    </span>
                  ) : isRestDone ? (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-[#8E8E93]">
                      <Moon className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <span
                      className={`relative flex h-7 w-7 items-center justify-center rounded-full border-[2px] ${
                        isSelected
                          ? kind === 'core'
                            ? 'border-[#FF9F0A] bg-[#FF9F0A]/15'
                            : 'border-[#64D2FF] bg-[#64D2FF]/15'
                          : kind === 'core'
                            ? 'border-[#FF9F0A]/35'
                            : 'border-[#64D2FF]/25'
                      }`}
                    >
                      {isToday && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            kind === 'core' ? 'bg-[#FF9F0A]' : 'bg-[#64D2FF]'
                          }`}
                        />
                      )}
                      {showCoreUnfinishedBonusDot && (
                        <span
                          aria-hidden="true"
                          className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 bg-[#64D2FF] ${
                            isSelected ? 'border-[#2C2C2E]' : 'border-[#1C1C1E]'
                          }`}
                        />
                      )}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

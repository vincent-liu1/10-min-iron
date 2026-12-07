import {
  Award,
  BarChart3,
  Bike,
  Check,
  Crown,
  Dumbbell,
  Flame,
  Lock,
  Moon,
  Sparkles,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatDialWeight, isBowflexEquipment } from '../data/bowflex'
import { getExercise } from '../data/exercises'
import {
  addDays,
  DEFAULT_SCHEDULE,
  formatDuration,
  formatShortDate,
  formatWeekdayShortDate,
  getTrainingWeekDateKeys,
  getTrainingWeekStart,
  parseDateKey,
  toDateKey,
  WEEK_DAY_ORDER,
} from '../data/schedule'
import type { AppDataState, ExerciseCategory, WorkoutSession } from '../types'
import {
  computeExercisePRs,
  computeMilestones,
  computeMuscleGroupBalance,
  computeMuscleReadiness,
  getWeekSummary,
  type MilestoneAccent,
  type StreakStats,
} from '../utils/overload'
import { MuscleReadinessMap } from './MuscleReadinessMap'
import { ProgressionChart } from './ProgressionChart'

const MUSCLE_BAR_COLORS: Record<ExerciseCategory, string> = {
  'upper-push': '#FF9F0A',
  'upper-pull': '#30D158',
  'arms-shoulders': '#BF5AF2',
  'lower-quad': '#0A84FF',
  'lower-hinge': '#FF453A',
  core: '#64D2FF',
}

const MILESTONE_ACCENT_STYLES: Record<
  MilestoneAccent,
  {
    card: string
    iconBg: string
    badge: string
  }
> = {
  orange: {
    card: 'border-[#FF9F0A]/30 bg-[#FF9F0A]/[0.09]',
    iconBg: 'bg-[#FF9F0A]/20 text-[#FF9F0A]',
    badge: 'bg-[#FF9F0A]/18 text-[#FF9F0A]',
  },
  green: {
    card: 'border-[#30D158]/30 bg-[#30D158]/[0.09]',
    iconBg: 'bg-[#30D158]/20 text-[#30D158]',
    badge: 'bg-[#30D158]/18 text-[#30D158]',
  },
  blue: {
    card: 'border-[#64D2FF]/30 bg-[#64D2FF]/[0.09]',
    iconBg: 'bg-[#64D2FF]/20 text-[#64D2FF]',
    badge: 'bg-[#64D2FF]/18 text-[#64D2FF]',
  },
  purple: {
    card: 'border-[#BF5AF2]/30 bg-[#BF5AF2]/[0.09]',
    iconBg: 'bg-[#BF5AF2]/20 text-[#BF5AF2]',
    badge: 'bg-[#BF5AF2]/18 text-[#BF5AF2]',
  },
  gold: {
    card: 'border-[#FFD60A]/35 bg-[#FFD60A]/[0.1]',
    iconBg: 'bg-[#FFD60A]/20 text-[#FFD60A]',
    badge: 'bg-[#FFD60A]/18 text-[#FFD60A]',
  },
}

function renderMilestoneIcon(id: string, unlocked: boolean) {
  if (!unlocked) {
    return <Lock className="h-3.5 w-3.5" />
  }
  switch (id) {
    case 'first-session':
      return <Zap className="h-4 w-4" />
    case 'first-week-won':
      return <Trophy className="h-4 w-4" />
    case 'streak-4w':
      return <Flame className="h-4 w-4 fill-current" />
    case 'tonnage-10k':
      return <Dumbbell className="h-4 w-4" />
    case 'tonnage-50k':
      return <Crown className="h-4 w-4" />
    case 'bonus-10':
      return <Sparkles className="h-4 w-4" />
    case 'max-bowflex':
      return <Award className="h-4 w-4" />
    default:
      return <Check className="h-4 w-4 stroke-[2.8]" />
  }
}

interface HistoryViewProps {
  state: AppDataState
  todayKey: string
  streakStats: StreakStats
  onDeleteSession: (sessionId: string) => void
}

type PRFilter = 'all' | 'bowflex' | 'calisthenics'
type ConsistencyWeeks = 4 | 8 | 12

export function HistoryView({
  state,
  todayKey,
  streakStats,
  onDeleteSession,
}: HistoryViewProps) {
  const [weeksToShow, setWeeksToShow] = useState<ConsistencyWeeks>(4)
  const [selectedHeatmapDate, setSelectedHeatmapDate] = useState<string | null>(null)
  const [balanceWindow, setBalanceWindow] = useState<'week' | 'month'>('week')
  const [prFilter, setPrFilter] = useState<PRFilter>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const customExercises = state.settings.customExercises

  const currentWeekStart = useMemo(
    () => getTrainingWeekStart(parseDateKey(todayKey)),
    [todayKey],
  )

  const muscleReadiness = useMemo(
    () => computeMuscleReadiness(state.sessions, todayKey, customExercises),
    [state.sessions, todayKey, customExercises],
  )

  const milestones = useMemo(
    () => computeMilestones(state.sessions, streakStats, customExercises),
    [state.sessions, streakStats, customExercises],
  )

  const unlockedMilestonesCount = useMemo(
    () => milestones.filter((m) => m.unlocked).length,
    [milestones],
  )

  const muscleBalance = useMemo(() => {
    const startKey =
      balanceWindow === 'week'
        ? toDateKey(currentWeekStart)
        : toDateKey(addDays(currentWeekStart, -21))
    const endKey = toDateKey(addDays(currentWeekStart, 6))
    return computeMuscleGroupBalance(
      state.sessions,
      startKey,
      endKey,
      customExercises,
    )
  }, [balanceWindow, currentWeekStart, state.sessions, customExercises])

  const calendarWeeks = useMemo(() => {
    const result = []
    for (let offset = 0; offset < weeksToShow; offset += 1) {
      const start = addDays(currentWeekStart, -7 * offset)
      const days = getTrainingWeekDateKeys(start)
      const summary = getWeekSummary(start, state.sessions, state.settings.dayKinds)
      result.push({ start, days, summary })
    }
    return result
  }, [currentWeekStart, weeksToShow, state.sessions, state.settings.dayKinds])

  // Chronological oldest -> newest for 12-Week GitHub-style heatmap
  const heatmapWeeks = useMemo(() => {
    const cols = []
    for (let offset = 11; offset >= 0; offset -= 1) {
      const start = addDays(currentWeekStart, -7 * offset)
      const days = getTrainingWeekDateKeys(start)
      const summary = getWeekSummary(start, state.sessions, state.settings.dayKinds)
      const monthLabel = start.toLocaleDateString(undefined, { month: 'short' })
      cols.push({ start, days, summary, monthLabel })
    }
    return cols
  }, [currentWeekStart, state.sessions, state.settings.dayKinds])

  const heatmapWeeksWon = useMemo(
    () => heatmapWeeks.filter((w) => w.summary.wonWeek).length,
    [heatmapWeeks],
  )

  const sessionsByDate = useMemo(() => {
    const map: Record<string, WorkoutSession[]> = {}
    for (const s of state.sessions) {
      if (!map[s.dateKey]) map[s.dateKey] = []
      map[s.dateKey].push(s)
    }
    return map
  }, [state.sessions])

  const inspectedHeatmapDate = selectedHeatmapDate ?? todayKey
  const inspectedHeatmapSessions = sessionsByDate[inspectedHeatmapDate] ?? []

  const prsList = useMemo(() => {
    const map = computeExercisePRs(state.sessions, customExercises)
    return Object.values(map)
      .map((pr) => ({ pr, def: getExercise(pr.exerciseId, customExercises) }))
      .filter(({ def }) => {
        if (prFilter === 'bowflex') return isBowflexEquipment(def.equipment)
        if (prFilter === 'calisthenics') return !isBowflexEquipment(def.equipment)
        return true
      })
      .sort((a, b) => b.pr.dateKey.localeCompare(a.pr.dateKey))
  }, [state.sessions, prFilter, customExercises])

  const sortedSessions = useMemo(
    () => [...state.sessions].sort((a, b) => b.completedAt - a.completedAt),
    [state.sessions],
  )

  const { currentWeek, weeklyStreak, totalWeeksWon, totalBonusSessions } = streakStats

  return (
    <div className="safe-x pb-10 pt-3">
      <div className="duo-book-grid">
        {/* LEFT PANE: Summary KPIs + Consistency Calendar */}
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="ios-card p-3.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-[#FF9F0A]">
                <Flame className="h-3.5 w-3.5 fill-[#FF9F0A]" />
                <span>Streak</span>
              </div>
              <div className="font-rounded mt-1.5 text-[28px] font-bold leading-none text-white tabular-nums">
                {weeklyStreak}
                <span className="ml-0.5 text-[14px] font-semibold text-[#8E8E93]">w</span>
              </div>
              <div className="mt-1 text-[11px] text-[#8E8E93]">
                {totalWeeksWon} {totalWeeksWon === 1 ? 'wk' : 'wks'} won
              </div>
            </div>

            <div className="ios-card p-3.5">
              <div className="text-[11px] font-semibold text-[#30D158]">
                This Week
              </div>
              <div className="font-rounded mt-1.5 text-[28px] font-bold leading-none text-white tabular-nums">
                {currentWeek.coreCount}
                <span className="text-[16px] font-semibold text-[#8E8E93]">
                  /{currentWeek.coreTarget}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#8E8E93]">Core days</div>
            </div>

            <div className="ios-card p-3.5">
              <div className="text-[11px] font-semibold text-[#64D2FF]">
                Bonus
              </div>
              <div className="font-rounded mt-1.5 text-[28px] font-bold leading-none text-white tabular-nums">
                {totalBonusSessions}
              </div>
              <div className="mt-1 text-[11px] text-[#8E8E93]">Optional days</div>
            </div>
          </div>

          {/* Weekly Consistency Calendar & 12-Week Heatmap */}
          <section className="ios-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[17px] font-semibold text-white">
                Consistency
              </h2>
              <div className="flex gap-0.5 rounded-[10px] bg-[#2C2C2E] p-0.5 text-[11px] font-semibold">
                {([4, 8, 12] as const).map((wks) => (
                  <button
                    key={wks}
                    type="button"
                    onClick={() => setWeeksToShow(wks)}
                    className={`rounded-[8px] px-2.5 py-1 transition ${
                      weeksToShow === wks
                        ? 'bg-[#48484A] text-white'
                        : 'text-[#8E8E93]'
                    }`}
                  >
                    {wks} Wks
                  </button>
                ))}
              </div>
            </div>

            {weeksToShow === 12 ? (
              <div className="mt-3">
                {/* Month Headers above 12 columns */}
                <div className="grid grid-cols-[1.75rem_repeat(12,minmax(0,1fr))] items-end gap-1 pb-1 text-[9.5px] font-semibold text-[#8E8E93]">
                  <span />
                  {heatmapWeeks.map((col, colIdx) => {
                    const showMonth =
                      colIdx === 0 ||
                      col.monthLabel !== heatmapWeeks[colIdx - 1].monthLabel
                    return (
                      <span
                        key={col.summary.weekStartKey}
                        className="truncate text-left leading-none"
                      >
                        {showMonth ? col.monthLabel : ''}
                      </span>
                    )
                  })}
                </div>

                {/* 7 Rows (Fri–Thu) × 12 Columns (Oldest → Current Week) */}
                <div className="space-y-1">
                  {WEEK_DAY_ORDER.map((dow, rowIdx) => (
                    <div
                      key={dow}
                      className="grid grid-cols-[1.75rem_repeat(12,minmax(0,1fr))] items-center gap-1"
                    >
                      <span
                        className={`text-[9.5px] font-semibold ${
                          state.settings.dayKinds[dow] === 'core'
                            ? 'text-[#EBEBF5]/75'
                            : 'text-[#636366]'
                        }`}
                      >
                        {DEFAULT_SCHEDULE[dow].shortLabel}
                      </span>

                      {heatmapWeeks.map((col) => {
                        const cell = col.days[rowIdx]
                        const daySessions = sessionsByDate[cell.dateKey] ?? []
                        const hasCore = daySessions.some(
                          (s) => s.sessionKind === 'core',
                        )
                        const hasBonusStrength = daySessions.some(
                          (s) =>
                            s.sessionKind === 'bonus-strength' ||
                            s.sessionKind === 'bonus-parent',
                        )
                        const hasBike = daySessions.some(
                          (s) => s.sessionKind === 'bonus-bike',
                        )
                        const hasRest = daySessions.some(
                          (s) => s.sessionKind === 'rest',
                        )
                        const isToday = cell.dateKey === todayKey
                        const isFuture = cell.dateKey > todayKey
                        const isSelected = selectedHeatmapDate === cell.dateKey

                        const cellColor = hasCore
                          ? 'bg-[#FF9F0A]'
                          : hasBonusStrength
                            ? 'bg-[#64D2FF]'
                            : hasBike
                              ? 'bg-[#30D158]'
                              : hasRest
                                ? 'bg-[#2C2C2E]'
                                : isFuture
                                  ? 'bg-white/[0.025]'
                                  : 'bg-white/[0.05]'

                        const tooltipText = `${formatWeekdayShortDate(cell.dateKey)}${
                          daySessions.length > 0
                            ? `: ${daySessions.map((s) => s.title).join(', ')}`
                            : isFuture
                              ? ': Upcoming'
                              : ': No session'
                        }`

                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            title={tooltipText}
                            aria-label={tooltipText}
                            onMouseEnter={() => setSelectedHeatmapDate(cell.dateKey)}
                            onFocus={() => setSelectedHeatmapDate(cell.dateKey)}
                            onClick={() => setSelectedHeatmapDate(cell.dateKey)}
                            className={`aspect-square w-full rounded-[5px] transition ${cellColor} ${
                              isToday
                                ? 'ring-2 ring-[#FF9F0A] ring-offset-1 ring-offset-[#1C1C1E]'
                                : isSelected
                                  ? 'ring-2 ring-white/80 ring-offset-1 ring-offset-[#1C1C1E]'
                                  : ''
                            }`}
                          />
                        )
                      })}
                    </div>
                  ))}
                </div>

                {/* Week-Won Dots Row */}
                <div className="mt-1.5 grid grid-cols-[1.75rem_repeat(12,minmax(0,1fr))] items-center gap-1">
                  <span className="text-[9px] font-semibold text-[#636366]">Won</span>
                  {heatmapWeeks.map((col) => (
                    <div
                      key={`${col.summary.weekStartKey}-won`}
                      title={`${formatShortDate(col.summary.weekStartKey)} – ${formatShortDate(col.summary.weekEndKey)}: ${col.summary.coreCount}/${col.summary.coreTarget} Core`}
                      className="flex justify-center"
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          col.summary.wonWeek ? 'bg-[#30D158]' : 'bg-white/[0.08]'
                        }`}
                      />
                    </div>
                  ))}
                </div>

                {/* Interactive Day Inspector Tooltip Pill */}
                <div className="mt-3 flex items-center justify-between gap-2 rounded-[12px] bg-[#141416] px-3 py-2 text-[11px]">
                  <span className="min-w-0 truncate text-[#EBEBF5]/90">
                    <strong className="font-semibold text-white">
                      {formatWeekdayShortDate(inspectedHeatmapDate)}
                      {inspectedHeatmapDate === todayKey ? ' (Today)' : ''}
                    </strong>
                    {' · '}
                    {inspectedHeatmapSessions.length > 0 ? (
                      inspectedHeatmapSessions
                        .map((s) =>
                          s.durationSeconds > 0
                            ? `${s.title} (${formatDuration(s.durationSeconds)})`
                            : s.title,
                        )
                        .join(', ')
                    ) : inspectedHeatmapDate > todayKey ? (
                      <span className="text-[#8E8E93]">Upcoming</span>
                    ) : (
                      <span className="text-[#8E8E93]">No session logged</span>
                    )}
                  </span>
                  <span className="shrink-0 font-semibold text-[#30D158] tabular-nums">
                    {heatmapWeeksWon}/12 wks
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3.5 border-t border-white/[0.08] pt-3 text-[11px] text-[#8E8E93]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] bg-[#FF9F0A]" /> Core
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] bg-[#64D2FF]" /> Bonus
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] bg-[#30D158]" /> Bike
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] bg-[#2C2C2E]" /> Rest
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-3 grid grid-cols-[repeat(7,minmax(0,1fr))_2.5rem] gap-1 text-center text-[10px] font-semibold text-[#8E8E93]">
                  {WEEK_DAY_ORDER.map((dow) => (
                    <span key={dow}>{DEFAULT_SCHEDULE[dow].shortLabel}</span>
                  ))}
                  <span>Core</span>
                </div>

                <div className="mt-2 space-y-3">
                  {calendarWeeks.map(({ days, summary }) => (
                    <div key={summary.weekStartKey} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#8E8E93]">
                        <span>
                          {formatShortDate(summary.weekStartKey)} –{' '}
                          {formatShortDate(summary.weekEndKey)}
                        </span>
                        {summary.bonusCount > 0 && (
                          <span className="text-[#64D2FF]">
                            +{summary.bonusCount} bonus
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_2.5rem] items-center gap-1">
                        {days.map(({ dateKey }) => {
                          const daySessions = sessionsByDate[dateKey] ?? []
                          const hasCore = daySessions.some(
                            (s) => s.sessionKind === 'core',
                          )
                          const hasBike = daySessions.some(
                            (s) => s.sessionKind === 'bonus-bike',
                          )
                          const hasBonus = daySessions.some(
                            (s) =>
                              s.sessionKind === 'bonus-strength' ||
                              s.sessionKind === 'bonus-parent' ||
                              s.sessionKind === 'bonus-bike',
                          )
                          const hasRest = daySessions.some(
                            (s) => s.sessionKind === 'rest',
                          )
                          const isToday = dateKey === todayKey

                          return (
                            <div
                              key={dateKey}
                              title={`${formatWeekdayShortDate(dateKey)}${
                                daySessions.length > 0
                                  ? `: ${daySessions.map((s) => s.title).join(', ')}`
                                  : ''
                              }`}
                              className="flex items-center justify-center py-0.5"
                            >
                              <div
                                className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold ${
                                  hasCore
                                    ? 'bg-[#30D158] text-black'
                                    : hasBonus
                                      ? 'bg-[#0A84FF] text-white'
                                      : hasRest
                                        ? 'bg-[#2C2C2E] text-[#8E8E93]'
                                        : 'bg-white/[0.05] text-[#636366]'
                                } ${
                                  isToday
                                    ? 'ring-2 ring-[#FF9F0A] ring-offset-2 ring-offset-[#1C1C1E]'
                                    : ''
                                }`}
                              >
                                {hasCore ? (
                                  <Check className="h-4 w-4 stroke-[2.8]" />
                                ) : hasBike ? (
                                  <Bike className="h-3.5 w-3.5" />
                                ) : hasBonus ? (
                                  <Check className="h-4 w-4 stroke-[2.8]" />
                                ) : hasRest ? (
                                  <Moon className="h-3.5 w-3.5" />
                                ) : (
                                  <span>{Number(dateKey.slice(-2))}</span>
                                )}
                              </div>
                            </div>
                          )
                        })}

                        <div
                          className={`text-right text-[12px] font-semibold tabular-nums ${
                            summary.wonWeek ? 'text-[#30D158]' : 'text-[#8E8E93]'
                          }`}
                        >
                          {summary.coreCount}/{summary.coreTarget}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center gap-4 border-t border-white/[0.08] pt-3 text-[11px] text-[#8E8E93]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#30D158]" /> Core
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#0A84FF]" /> Bonus
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#48484A]" /> Rest
                  </span>
                </div>
              </>
            )}
          </section>

          {/* Weekly Muscle-Group Balance + Readiness Silhouette */}
          <section className="ios-card p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#FF9F0A]" />
                <h2 className="font-display text-[17px] font-semibold text-white">
                  Muscle Balance
                </h2>
              </div>
              <div className="flex gap-0.5 rounded-[10px] bg-[#2C2C2E] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setBalanceWindow('week')}
                  className={`rounded-[8px] px-2.5 py-1 transition ${
                    balanceWindow === 'week'
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  This Wk
                </button>
                <button
                  type="button"
                  onClick={() => setBalanceWindow('month')}
                  className={`rounded-[8px] px-2.5 py-1 transition ${
                    balanceWindow === 'month'
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  4 Wks
                </button>
              </div>
            </div>

            {/* Anatomical Front + Back Readiness Map */}
            <MuscleReadinessMap items={muscleReadiness} />

            {muscleBalance.totalWorkingSets === 0 ? (
              <p className="mt-3 py-3 text-center text-[13px] text-[#8E8E93]">
                Log workouts to track working sets and volume across every muscle group.
              </p>
            ) : (
              <>
                <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.08] pt-3 text-[12px] text-[#8E8E93] tabular-nums">
                  <span>
                    <strong className="font-semibold text-white">
                      {muscleBalance.totalWorkingSets}
                    </strong>{' '}
                    working sets
                  </span>
                  {muscleBalance.totalVolumeLbs > 0 && (
                    <span>
                      <strong className="font-semibold text-[#FF9F0A]">
                        {muscleBalance.totalVolumeLbs.toLocaleString()}
                      </strong>{' '}
                      lbs moved
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-2.5">
                  {muscleBalance.items.map((item) => {
                    const widthPct =
                      item.workingSets === 0
                        ? 0
                        : Math.max(8, (item.workingSets / muscleBalance.maxSets) * 100)
                    return (
                      <div key={item.category} className="space-y-1">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-[#EBEBF5]/90">
                            {item.label}
                          </span>
                          <span className="text-[#8E8E93] tabular-nums">
                            {item.workingSets}{' '}
                            {item.workingSets === 1 ? 'set' : 'sets'}
                            {item.totalVolumeLbs > 0
                              ? ` · ${item.totalVolumeLbs.toLocaleString()} lbs`
                              : ''}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#2C2C2E]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: MUSCLE_BAR_COLORS[item.category],
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </section>

          {/* Milestones & Achievements */}
          <section className="ios-card p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[#FFD60A]" />
                <h2 className="font-display text-[17px] font-semibold text-white">
                  Milestones
                </h2>
              </div>
              <span className="rounded-full bg-[#2C2C2E] px-2.5 py-0.5 text-[11px] font-semibold text-[#EBEBF5]/85 tabular-nums">
                {unlockedMilestonesCount}/{milestones.length} unlocked
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {milestones.map((item) => {
                const styles = MILESTONE_ACCENT_STYLES[item.accent]
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between rounded-[16px] border p-3 transition ${
                      item.unlocked
                        ? styles.card
                        : 'border-white/[0.06] bg-[#141416]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                            item.unlocked
                              ? styles.iconBg
                              : 'bg-[#2C2C2E] text-[#636366]'
                          }`}
                        >
                          {renderMilestoneIcon(item.id, item.unlocked)}
                        </div>
                        <span
                          className={`truncate rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                            item.unlocked
                              ? styles.badge
                              : 'bg-[#2C2C2E] text-[#8E8E93]'
                          }`}
                        >
                          {item.progressText}
                        </span>
                      </div>

                      <div
                        className={`mt-2.5 text-[13px] font-semibold leading-tight ${
                          item.unlocked ? 'text-white' : 'text-[#EBEBF5]/70'
                        }`}
                      >
                        {item.title}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#8E8E93]">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {/* RIGHT PANE: Progression Chart + Personal Records + Workout Log */}
        <div className="space-y-4">
          <ProgressionChart
            sessions={state.sessions}
            customExercises={customExercises}
          />

          <section className="ios-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[17px] font-semibold text-white">
                Personal Records
              </h2>

              <div className="flex gap-0.5 rounded-[10px] bg-[#2C2C2E] p-0.5 text-[11px] font-semibold">
                {(
                  [
                    ['all', 'All'],
                    ['bowflex', 'Bowflex'],
                    ['calisthenics', 'Bodyweight'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPrFilter(key)}
                    className={`rounded-[8px] px-2.5 py-1 transition ${
                      prFilter === key ? 'bg-[#48484A] text-white' : 'text-[#8E8E93]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {prsList.length === 0 ? (
              <p className="mt-3 py-6 text-center text-[13px] text-[#8E8E93]">
                Complete your first workout to track weight and rep PRs.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-white/[0.08]">
                {prsList.map(({ pr, def }) => {
                  const usesBowflex = isBowflexEquipment(def.equipment)
                  const isSec = def.trackingUnit === 'seconds'
                  return (
                    <div
                      key={def.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-semibold text-white">
                          {def.name}
                        </div>
                        <div className="text-[12px] text-[#8E8E93] tabular-nums">
                          Best day: {pr.bestSessionTotal}
                          {isSec ? 's' : def.perLegSet ? ' reps/leg' : ' reps'}
                          {usesBowflex && pr.bestSessionVolume
                            ? ` · ${pr.bestSessionVolume.toLocaleString()} lbs vol`
                            : ''}{' '}
                          · {formatShortDate(pr.dateKey)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        {usesBowflex && pr.bestWeight !== undefined ? (
                          <>
                            <div className="text-[14px] font-semibold text-[#FF9F0A]">
                              {formatDialWeight(def, pr.bestWeight)} ×{' '}
                              {pr.repsAtBestWeight ?? pr.bestSingleSetValue}
                            </div>
                            {pr.bestEstimated1RM ? (
                              <div className="text-[11px] font-medium text-[#30D158]">
                                Est. 1RM {pr.bestEstimated1RM} lbs
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <div className="text-[14px] font-semibold text-[#64D2FF]">
                              {pr.bestSessionTotal}
                              {isSec ? 's' : ' reps'}
                            </div>
                            <div className="text-[11px] text-[#8E8E93]">Daily PR</div>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <section className="ios-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-white">
                Workouts
              </h2>
              <span className="text-[12px] font-medium text-[#8E8E93]">
                {sortedSessions.length} logged
              </span>
            </div>

            {sortedSessions.length === 0 ? (
              <p className="mt-3 py-6 text-center text-[13px] text-[#8E8E93]">
                No sessions logged yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-white/[0.08]">
                {sortedSessions.map((session) => {
                  const accentColor =
                    session.sessionKind === 'core'
                      ? 'text-[#FF9F0A]'
                      : session.sessionKind === 'rest'
                        ? 'text-[#8E8E93]'
                        : 'text-[#64D2FF]'

                  const badgeLabel =
                    session.sessionKind === 'core'
                      ? 'Core'
                      : session.sessionKind === 'bonus-parent'
                        ? 'Bonus · Parent Mode'
                        : session.sessionKind === 'bonus-bike'
                          ? 'Bonus · Bike'
                          : session.sessionKind === 'rest'
                            ? 'Rest Day'
                            : 'Bonus'

                  const isConfirming = confirmDeleteId === session.id

                  return (
                    <div key={session.id} className="py-3 first:pt-1 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                            <span className={`font-semibold ${accentColor}`}>
                              {badgeLabel}
                            </span>
                            <span className="text-[#48484A]">·</span>
                            <span className="text-[#8E8E93]">
                              {formatWeekdayShortDate(session.dateKey)}
                            </span>
                            {session.durationSeconds > 0 && (
                              <>
                                <span className="text-[#48484A]">·</span>
                                <span className="text-[#8E8E93] tabular-nums">
                                  {formatDuration(session.durationSeconds)}
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="mt-0.5 flex flex-wrap items-center gap-2 text-[15px] font-semibold text-white">
                            <span>{session.title}</span>
                            {session.feel && (
                              <span className="rounded-full bg-[#2C2C2E] px-2 py-0.5 text-[10px] font-semibold text-[#EBEBF5]/80">
                                {session.feel === 'easy'
                                  ? 'Easy'
                                  : session.feel === 'solid'
                                    ? 'Solid'
                                    : 'Grinder'}
                              </span>
                            )}
                          </h3>
                          {session.notes && (
                            <p className="mt-1 text-[12px] italic text-[#8E8E93]">
                              &ldquo;{session.notes}&rdquo;
                            </p>
                          )}
                        </div>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSession(session.id)
                                setConfirmDeleteId(null)
                              }}
                              className="rounded-full bg-[#FF453A] px-3 py-1 text-[11px] font-semibold text-white"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-full bg-[#2C2C2E] px-2.5 py-1 text-[11px] font-medium text-[#8E8E93]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(session.id)}
                            aria-label="Delete workout session"
                            className="rounded-full p-2 text-[#636366] active:bg-[#2C2C2E] active:text-[#FF453A]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {session.exercises.length > 0 && (
                        <div className="mt-2 space-y-1 text-[12px] text-[#EBEBF5]/75">
                          {session.exercises.map((exSum) => {
                            const def = getExercise(exSum.exerciseId, customExercises)
                            const isSec = def.trackingUnit === 'seconds'
                            return (
                              <div
                                key={exSum.exerciseId}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="truncate">
                                  {def.shortName}
                                  {exSum.weight !== undefined
                                    ? ` · ${formatDialWeight(def, exSum.weight)}`
                                    : ''}
                                </span>
                                <span className="shrink-0 tabular-nums text-[#8E8E93]">
                                  {exSum.sets.length > 1
                                    ? `${exSum.sets.join(', ')} (${exSum.totalValue}${isSec ? 's' : ''})`
                                    : `${exSum.totalValue}${isSec ? 's' : ' reps'}`}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {session.absFinisherId && session.absFinisherSeconds && (
                        <div className="mt-1.5 text-[11px] font-medium text-[#30D158]">
                          + {getExercise(session.absFinisherId, customExercises).shortName} (
                          {formatDuration(session.absFinisherSeconds)})
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

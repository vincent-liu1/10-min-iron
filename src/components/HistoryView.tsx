import {
  Award,
  Bike,
  Calendar,
  Check,
  Dumbbell,
  Flame,
  History,
  Moon,
  Sparkles,
  Trash2,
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
  WEEK_DAY_ORDER,
} from '../data/schedule'
import type { AppDataState, WorkoutSession } from '../types'
import {
  computeExercisePRs,
  getWeekSummary,
  type StreakStats,
} from '../utils/overload'

interface HistoryViewProps {
  state: AppDataState
  todayKey: string
  streakStats: StreakStats
  onDeleteSession: (sessionId: string) => void
}

type PRFilter = 'all' | 'bowflex' | 'calisthenics'

export function HistoryView({
  state,
  todayKey,
  streakStats,
  onDeleteSession,
}: HistoryViewProps) {
  const [weeksToShow, setWeeksToShow] = useState(4)
  const [prFilter, setPrFilter] = useState<PRFilter>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const currentWeekStart = useMemo(
    () => getTrainingWeekStart(parseDateKey(todayKey)),
    [todayKey],
  )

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

  const sessionsByDate = useMemo(() => {
    const map: Record<string, WorkoutSession[]> = {}
    for (const s of state.sessions) {
      if (!map[s.dateKey]) map[s.dateKey] = []
      map[s.dateKey].push(s)
    }
    return map
  }, [state.sessions])

  const prsList = useMemo(() => {
    const map = computeExercisePRs(state.sessions)
    return Object.values(map)
      .map((pr) => ({ pr, def: getExercise(pr.exerciseId) }))
      .filter(({ def }) => {
        if (prFilter === 'bowflex') return isBowflexEquipment(def.equipment)
        if (prFilter === 'calisthenics') return !isBowflexEquipment(def.equipment)
        return true
      })
      .sort((a, b) => b.pr.dateKey.localeCompare(a.pr.dateKey))
  }, [state.sessions, prFilter])

  const sortedSessions = useMemo(
    () => [...state.sessions].sort((a, b) => b.completedAt - a.completedAt),
    [state.sessions],
  )

  const { currentWeek, weeklyStreak, totalWeeksWon, totalBonusSessions } = streakStats

  return (
    <div className="safe-x pb-28 pt-3 md:pb-24">
      <div className="duo-book-grid">
        {/* LEFT PANE (Unfolded): Streak KPIs + Weekly Consistency Calendar */}
        <div className="space-y-4">
          {/* Top Streak & Consistency KPIs */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-b from-amber-500/15 to-zinc-900 p-3 text-center">
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
            <Flame className="h-4 w-4 fill-amber-400" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-zinc-50 tabular-nums">
            {weeklyStreak}
            <span className="text-xs font-bold text-amber-300">w</span>
          </div>
          <div className="text-[11px] font-bold text-zinc-400">Weekly Streak</div>
        </div>

        <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-b from-emerald-500/15 to-zinc-900 p-3 text-center">
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <Dumbbell className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-zinc-50 tabular-nums">
            {currentWeek.coreCount}
            <span className="text-sm font-bold text-emerald-400">
              /{currentWeek.coreTarget}
            </span>
          </div>
          <div className="text-[11px] font-bold text-zinc-400">Core This Week</div>
        </div>

        <div className="rounded-2xl border border-sky-500/35 bg-gradient-to-b from-sky-500/15 to-zinc-900 p-3 text-center">
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-zinc-50 tabular-nums">
            {totalBonusSessions}
          </div>
          <div className="text-[11px] font-bold text-zinc-400">Bonus Days</div>
        </div>
      </div>

      {/* Weekly Consistency Calendar (Fri-Thu Training Weeks) */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-black uppercase tracking-wider text-zinc-100">
              Weekly Consistency
            </h2>
          </div>
          <span className="text-xs font-bold text-zinc-400">
            {totalWeeksWon} {totalWeeksWon === 1 ? 'week' : 'weeks'} won
          </span>
        </div>

        {/* Column Header */}
        <div className="mt-3 grid grid-cols-[repeat(7,minmax(0,1fr))_2.75rem] gap-1 text-center text-[10px] font-extrabold uppercase text-zinc-500">
          {WEEK_DAY_ORDER.map((dow) => (
            <span
              key={dow}
              className={
                state.settings.dayKinds[dow] === 'core'
                  ? 'text-amber-300/80'
                  : 'text-sky-300/70'
              }
            >
              {DEFAULT_SCHEDULE[dow].shortLabel}
            </span>
          ))}
          <span>Core</span>
        </div>

        {/* Week Rows */}
        <div className="mt-2 space-y-2.5">
          {calendarWeeks.map(({ days, summary }) => (
            <div key={summary.weekStartKey} className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-500">
                <span>
                  {formatShortDate(summary.weekStartKey)} –{' '}
                  {formatShortDate(summary.weekEndKey)}
                </span>
                {summary.bonusCount > 0 && (
                  <span className="text-sky-400">+{summary.bonusCount} Bonus</span>
                )}
              </div>

              <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_2.75rem] items-center gap-1">
                {days.map(({ dateKey, dayOfWeek }) => {
                  const daySessions = sessionsByDate[dateKey] ?? []
                  const hasCore = daySessions.some((s) => s.sessionKind === 'core')
                  const hasBike = daySessions.some((s) => s.sessionKind === 'bonus-bike')
                  const hasBonus = daySessions.some(
                    (s) =>
                      s.sessionKind === 'bonus-strength' ||
                      s.sessionKind === 'bonus-parent' ||
                      s.sessionKind === 'bonus-bike',
                  )
                  const hasRest = daySessions.some((s) => s.sessionKind === 'rest')
                  const isToday = dateKey === todayKey
                  const isFuture = dateKey > todayKey
                  const isCoreSlot = state.settings.dayKinds[dayOfWeek] === 'core'

                  let cellStyle = 'border-zinc-800 bg-zinc-950/70 text-zinc-600'
                  if (hasCore) {
                    cellStyle =
                      'border-emerald-400/60 bg-gradient-to-br from-amber-500/30 to-emerald-500/30 text-emerald-200'
                  } else if (hasBonus) {
                    cellStyle = 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                  } else if (hasRest) {
                    cellStyle = 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                  } else if (!isFuture && isCoreSlot) {
                    cellStyle = 'border-zinc-800 bg-zinc-950 text-zinc-600'
                  }

                  return (
                    <div
                      key={dateKey}
                      title={`${formatWeekdayShortDate(dateKey)}${
                        daySessions.length > 0
                          ? `: ${daySessions.map((s) => s.title).join(', ')}`
                          : ''
                      }`}
                      className={`flex h-9 items-center justify-center rounded-lg border text-xs font-bold ${cellStyle} ${
                        isToday ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-zinc-900' : ''
                      }`}
                    >
                      {hasCore ? (
                        <Check className="h-4 w-4 stroke-[3]" />
                      ) : hasBike ? (
                        <Bike className="h-3.5 w-3.5" />
                      ) : hasBonus ? (
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      ) : hasRest ? (
                        <Moon className="h-3.5 w-3.5" />
                      ) : (
                        <span className="text-[10px] opacity-60">
                          {Number(dateKey.slice(-2))}
                        </span>
                      )}
                    </div>
                  )
                })}

                <div
                  className={`flex h-9 items-center justify-center rounded-lg text-xs font-black tabular-nums ${
                    summary.wonWeek
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-zinc-950 text-zinc-400'
                  }`}
                >
                  {summary.coreCount}/{summary.coreTarget}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Legend + Show More */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3 text-[11px] text-zinc-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Core
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> Bonus
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-400/70" /> Rest
            </span>
          </div>
          <button
            type="button"
            onClick={() => setWeeksToShow((w) => (w === 4 ? 8 : 4))}
            className="font-bold text-amber-300 hover:underline"
          >
            {weeksToShow === 4 ? 'Show 8 Weeks' : 'Show 4 Weeks'}
          </button>
        </div>
      </section>
        </div>

        {/* RIGHT PANE (Unfolded): Personal Records + Scrollable Workout Log */}
        <div className="space-y-4">
          {/* Personal Records */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-black uppercase tracking-wider text-zinc-100">
              Personal Records
            </h2>
          </div>

          <div className="flex gap-1 rounded-xl bg-zinc-950 p-1 text-[11px] font-bold">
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
                className={`rounded-lg px-2 py-1 transition ${
                  prFilter === key
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {prsList.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-zinc-800 px-3 py-6 text-center text-xs text-zinc-500">
            Complete your first workout to start tracking Bowflex weight PRs and daily calisthenics records.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {prsList.map(({ pr, def }) => {
              const usesBowflex = isBowflexEquipment(def.equipment)
              const isSec = def.trackingUnit === 'seconds'
              return (
                <div
                  key={def.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-zinc-100">
                      {def.name}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Best Day Total: {pr.bestSessionTotal}
                      {isSec ? 's' : def.perLegSet ? ' reps/leg' : ' reps'} •{' '}
                      {formatShortDate(pr.dateKey)}
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    {usesBowflex && pr.bestWeight !== undefined ? (
                      <>
                        <div className="text-sm font-black text-amber-300">
                          {formatDialWeight(def, pr.bestWeight)}
                        </div>
                        <div className="text-[11px] font-bold text-zinc-400">
                          × {pr.repsAtBestWeight ?? pr.bestSingleSetValue}{' '}
                          {def.perLegSet ? 'reps/leg' : 'reps'}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-sm font-black text-sky-300">
                          {pr.bestSessionTotal}
                          {isSec ? 's' : ' reps'}
                        </div>
                        <div className="text-[11px] font-bold text-zinc-400">
                          Daily PR
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Scrollable Workout Log */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-black uppercase tracking-wider text-zinc-100">
              Workout Log ({sortedSessions.length})
            </h2>
          </div>
        </div>

        {sortedSessions.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-zinc-800 px-3 py-6 text-center text-xs text-zinc-500">
            No sessions logged yet. Start Today&apos;s workout or tap a few Parent Mode reps!
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {sortedSessions.map((session) => {
              const badgeStyles =
                session.sessionKind === 'core'
                  ? 'bg-amber-500/20 text-amber-300'
                  : session.sessionKind === 'rest'
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : 'bg-sky-500/20 text-sky-300'

              const badgeLabel =
                session.sessionKind === 'core'
                  ? 'Core'
                  : session.sessionKind === 'bonus-parent'
                    ? 'Bonus • Parent Mode'
                    : session.sessionKind === 'bonus-bike'
                      ? 'Bonus • Bike'
                      : session.sessionKind === 'rest'
                        ? 'Rest Day'
                        : 'Bonus'

              const isConfirming = confirmDeleteId === session.id

              return (
                <div
                  key={session.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${badgeStyles}`}
                        >
                          {badgeLabel}
                        </span>
                        {session.format && session.format !== 'rest' && (
                          <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-zinc-400">
                            {session.format}
                          </span>
                        )}
                        <span className="text-[11px] font-semibold text-zinc-500">
                          {formatWeekdayShortDate(session.dateKey)}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-extrabold text-zinc-100">
                        {session.title}
                        {session.durationSeconds > 0
                          ? ` • ${formatDuration(session.durationSeconds)}`
                          : ''}
                      </h3>
                    </div>

                    {isConfirming ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSession(session.id)
                            setConfirmDeleteId(null)
                          }}
                          className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-black text-white"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg bg-zinc-800 px-2 py-1.5 text-[11px] font-bold text-zinc-300"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(session.id)}
                        aria-label="Delete workout session"
                        className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {session.exercises.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-zinc-800/80 pt-2 text-xs text-zinc-300">
                      {session.exercises.map((exSum) => {
                        const def = getExercise(exSum.exerciseId)
                        const isSec = def.trackingUnit === 'seconds'
                        return (
                          <div
                            key={exSum.exerciseId}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="truncate font-semibold text-zinc-200">
                              {def.shortName}
                              {exSum.weight !== undefined
                                ? ` (${formatDialWeight(def, exSum.weight)})`
                                : ''}
                            </span>
                            <span className="shrink-0 tabular-nums text-zinc-400">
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
                    <div className="mt-1.5 text-[11px] font-semibold text-emerald-300">
                      + Abs Finisher: {getExercise(session.absFinisherId).shortName} (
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

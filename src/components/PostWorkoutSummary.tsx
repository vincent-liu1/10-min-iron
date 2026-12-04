import {
  Award,
  CheckCircle2,
  Flame,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { formatDialWeight, isBowflexEquipment } from '../data/bowflex'
import { getExercise } from '../data/exercises'
import { formatDuration } from '../data/schedule'
import type { WorkoutSession } from '../types'
import type { ExerciseProgressInsight, StreakStats } from '../utils/overload'

interface PostWorkoutSummaryProps {
  session: WorkoutSession
  insights: ExerciseProgressInsight[]
  streakStats: StreakStats
  onUpdateSession: (updated: WorkoutSession) => void
  onClose: () => void
}

const CONFETTI_PIECES = [
  { left: '10%', delay: '0ms', color: '#fbbf24' },
  { left: '22%', delay: '90ms', color: '#34d399' },
  { left: '34%', delay: '40ms', color: '#38bdf8' },
  { left: '48%', delay: '120ms', color: '#fb923c' },
  { left: '62%', delay: '30ms', color: '#a78bfa' },
  { left: '75%', delay: '100ms', color: '#34d399' },
  { left: '88%', delay: '60ms', color: '#fbbf24' },
]

export function PostWorkoutSummary({
  session,
  insights,
  streakStats,
  onUpdateSession,
  onClose,
}: PostWorkoutSummaryProps) {
  const isCore = session.sessionKind === 'core'
  const { currentWeek, weeklyStreak } = streakStats

  const handleAddQuickSet = (exerciseId: string) => {
    const def = getExercise(exerciseId)
    const nextExercises = session.exercises.map((ex) => {
      if (ex.exerciseId !== exerciseId) return ex
      const val =
        ex.sets.length > 0 ? ex.sets[ex.sets.length - 1] : def.defaultRepsPerSet
      const nextSets = [...ex.sets, val]
      return {
        ...ex,
        sets: nextSets,
        totalValue: nextSets.reduce((a, b) => a + b, 0),
      }
    })
    onUpdateSession({ ...session, exercises: nextExercises })
  }

  const handleAdjustSet = (exerciseId: string, setIndex: number, delta: number) => {
    const nextExercises = session.exercises.map((ex) => {
      if (ex.exerciseId !== exerciseId) return ex
      const nextSets = ex.sets.map((val, idx) =>
        idx === setIndex ? Math.max(1, val + delta) : val,
      )
      return {
        ...ex,
        sets: nextSets,
        totalValue: nextSets.reduce((a, b) => a + b, 0),
      }
    })
    onUpdateSession({ ...session, exercises: nextExercises })
  }

  const handleRemoveSet = (exerciseId: string, setIndex: number) => {
    const nextExercises = session.exercises.map((ex) => {
      if (ex.exerciseId !== exerciseId) return ex
      const nextSets = ex.sets.filter((_, idx) => idx !== setIndex)
      return {
        ...ex,
        sets: nextSets,
        totalValue: nextSets.reduce((a, b) => a + b, 0),
      }
    })
    onUpdateSession({ ...session, exercises: nextExercises })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm md:items-center md:p-4">
      <div className="animate-sheet-up relative flex max-h-[92vh] w-full max-w-[500px] flex-col overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 shadow-2xl md:max-w-2xl md:rounded-3xl">
        {/* Celebratory Duo Confetti Burst */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-40 overflow-hidden" aria-hidden="true">
          {CONFETTI_PIECES.map((piece, i) => (
            <span
              key={i}
              className="animate-confetti absolute top-2 h-2.5 w-2.5 rounded-sm"
              style={{
                left: piece.left,
                animationDelay: piece.delay,
                backgroundColor: piece.color,
              }}
            />
          ))}
        </div>

        {/* iOS Drag Handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1.5 w-11 rounded-full bg-zinc-700/90" />
        </div>

        {/* Celebratory Banner */}
        <div
          className={`rounded-t-3xl border-b border-zinc-800 px-5 pt-3 pb-5 text-center ${
            isCore
              ? 'bg-gradient-to-b from-amber-500/20 to-zinc-950'
              : 'bg-gradient-to-b from-sky-500/20 to-zinc-950'
          }`}
        >
          <div
            className={`animate-pop-bounce mx-auto flex h-16 w-16 items-center justify-center rounded-3xl ${
              isCore
                ? 'bg-emerald-500/20 text-emerald-400 ring-2 ring-emerald-400/40'
                : 'bg-sky-500/20 text-sky-300 ring-2 ring-sky-400/40'
            }`}
          >
            <CheckCircle2 className="h-9 w-9 stroke-[2.5]" />
          </div>
          <h2 className="mt-2.5 text-2xl font-black text-zinc-50">
            Session Logged!
          </h2>
          <p className="mt-0.5 text-sm font-semibold text-zinc-300">
            {session.title}
            {session.durationSeconds > 0
              ? ` • ${formatDuration(session.durationSeconds)}`
              : ''}
          </p>

          {/* Guilt-Free Streak Progress Pill */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black ${
                currentWeek.wonWeek
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {currentWeek.coreCount} / {currentWeek.coreTarget} Core Days This Week
              {currentWeek.wonWeek ? ' • Week Won!' : ''}
            </span>
            {weeklyStreak > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-3 py-1 text-xs font-black text-amber-300">
                <Flame className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {weeklyStreak} Week Streak
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Details & Smart Level-Up Cards */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* Smart Progressive Overload Insights */}
          {insights.length > 0 && (
            <div className="space-y-2.5">
              {insights.map((insight) => {
                const isLevelUp =
                  insight.type === 'level-up' || insight.type === 'max-dial'
                const isPR = insight.isNewPR
                return (
                  <div
                    key={insight.exerciseId}
                    className={`rounded-2xl border p-3.5 ${
                      isLevelUp
                        ? 'border-emerald-400/60 bg-emerald-500/15'
                        : isPR
                          ? 'border-amber-400/50 bg-amber-500/10'
                          : 'border-sky-500/30 bg-sky-500/10'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          isLevelUp
                            ? 'bg-emerald-400 text-zinc-950'
                            : isPR
                              ? 'bg-amber-400 text-zinc-950'
                              : 'bg-sky-400/20 text-sky-300'
                        }`}
                      >
                        {isLevelUp ? (
                          <TrendingUp className="h-4 w-4 stroke-[2.5]" />
                        ) : isPR ? (
                          <Award className="h-4 w-4 stroke-[2.5]" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-300">
                          {insight.exerciseName}
                        </div>
                        <div className="text-sm font-black text-zinc-50">
                          {insight.headline}
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-200/90">
                          {insight.detail}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Review / Quick-Tweak Working Sets */}
          {session.exercises.length > 0 && session.format !== 'parent' && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Working Sets (Tap to add or adjust missed sets)
              </div>
              {session.exercises.map((exSummary) => {
                const def = getExercise(exSummary.exerciseId)
                const isSeconds = def.trackingUnit === 'seconds'
                const step = isSeconds ? 5 : 1

                return (
                  <div
                    key={exSummary.exerciseId}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold text-zinc-100">
                          {def.name}
                        </div>
                        <div className="text-xs text-zinc-400">
                          {isBowflexEquipment(def.equipment)
                            ? formatDialWeight(def, exSummary.weight)
                            : 'Bodyweight / Fixed Station'}
                          {' • '}
                          Total: {exSummary.totalValue}
                          {isSeconds ? 's' : def.perLegSet ? ' reps/leg' : ' reps'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddQuickSet(exSummary.exerciseId)}
                        className="flex h-10 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-300 active:scale-95"
                      >
                        <Plus className="h-3.5 w-3.5" /> Set
                      </button>
                    </div>

                    {exSummary.sets.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {exSummary.sets.map((val, idx) => (
                          <div
                            key={`${exSummary.exerciseId}-${idx}`}
                            className="flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs font-bold text-zinc-100"
                          >
                            <span className="text-zinc-500">S{idx + 1}</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdjustSet(exSummary.exerciseId, idx, -step)
                              }
                              className="px-1.5 text-zinc-400 hover:text-zinc-100"
                            >
                              -
                            </button>
                            <span className="min-w-6 text-center tabular-nums">
                              {val}
                              {isSeconds ? 's' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdjustSet(exSummary.exerciseId, idx, step)
                              }
                              className="px-1.5 text-zinc-400 hover:text-zinc-100"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              aria-label="Remove set"
                              onClick={() =>
                                handleRemoveSet(exSummary.exerciseId, idx)
                              }
                              className="ml-0.5 text-zinc-500 hover:text-rose-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-zinc-500">
                        No individual sets tapped during timer — tap &quot;+ Set&quot; to log reps &amp; trigger Level-Up tracking!
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Done Button */}
        <div className="border-t border-zinc-800 px-4 py-3 safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="btn-duo-emerald flex h-14 w-full items-center justify-center rounded-2xl text-base font-black"
          >
            Awesome — Done
          </button>
        </div>
      </div>
    </div>
  )
}

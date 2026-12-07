import {
  Award,
  Check,
  Flame,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { formatDialWeight, isBowflexEquipment } from '../data/bowflex'
import { getExercise } from '../data/exercises'
import { formatDuration } from '../data/schedule'
import type { ExerciseDefinition, SessionFeel, WorkoutSession } from '../types'
import type { ExerciseProgressInsight, StreakStats } from '../utils/overload'

const FEEL_OPTIONS: readonly { id: SessionFeel; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'solid', label: 'Solid' },
  { id: 'hard', label: 'Grinder' },
]

interface PostWorkoutSummaryProps {
  session: WorkoutSession
  insights: ExerciseProgressInsight[]
  streakStats: StreakStats
  customExercises: ExerciseDefinition[]
  onUpdateSession: (updated: WorkoutSession) => void
  onClose: () => void
}

export function PostWorkoutSummary({
  session,
  insights,
  streakStats,
  customExercises,
  onUpdateSession,
  onClose,
}: PostWorkoutSummaryProps) {
  const isCore = session.sessionKind === 'core'
  const { currentWeek, weeklyStreak } = streakStats

  const handleAddQuickSet = (exerciseId: string) => {
    const def = getExercise(exerciseId, customExercises)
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md md:items-center md:p-4">
      <div className="animate-sheet-up flex max-h-[92vh] w-full max-w-[500px] flex-col overflow-hidden rounded-t-[28px] border border-white/[0.1] bg-[#141416] shadow-2xl md:max-w-2xl md:rounded-[28px]">
        {/* iOS Drag Handle */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Clean Apple Fitness Completion Header */}
        <div className="border-b border-white/[0.08] px-5 pt-4 pb-5 text-center">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              isCore
                ? 'bg-[#30D158]/20 text-[#30D158]'
                : 'bg-[#0A84FF]/20 text-[#64D2FF]'
            }`}
          >
            <Check className="h-7 w-7 stroke-[2.8]" />
          </div>
          <h2 className="font-display mt-3 text-[24px] font-bold tracking-tight text-white">
            Workout Complete
          </h2>
          <p className="mt-0.5 text-[14px] text-[#8E8E93]">
            {session.title}
            {session.durationSeconds > 0
              ? ` · ${formatDuration(session.durationSeconds)}`
              : ''}
          </p>

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums ${
                currentWeek.wonWeek
                  ? 'bg-[#30D158]/18 text-[#30D158]'
                  : 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
              }`}
            >
              {currentWeek.coreCount}/{currentWeek.coreTarget} Core Days
              {currentWeek.wonWeek ? ' · Week Complete' : ''}
            </span>
            {weeklyStreak > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#1C1C1E] px-3 py-1 text-[12px] font-semibold text-[#FF9F0A] tabular-nums">
                <Flame className="h-3.5 w-3.5 fill-[#FF9F0A]" />
                {weeklyStreak}w Streak
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Insights & Set Review */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {insights.length > 0 && (
            <div className="space-y-2.5">
              {insights.map((insight) => {
                const isLevelUp =
                  insight.type === 'level-up' || insight.type === 'max-dial'
                const isPR = insight.isNewPR
                return (
                  <div
                    key={insight.exerciseId}
                    className={`rounded-[18px] p-3.5 ${
                      isLevelUp
                        ? 'bg-[#30D158]/14'
                        : isPR
                          ? 'bg-[#FF9F0A]/14'
                          : 'bg-[#1C1C1E]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          isLevelUp
                            ? 'bg-[#30D158] text-black'
                            : isPR
                              ? 'bg-[#FF9F0A] text-black'
                              : 'bg-[#0A84FF]/20 text-[#64D2FF]'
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-[#8E8E93]">
                            {insight.exerciseName}
                          </span>
                          {insight.prBadges?.map((badge) => (
                            <span
                              key={badge}
                              className="rounded-full bg-[#FF9F0A]/20 px-2 py-0.5 text-[10px] font-bold text-[#FF9F0A]"
                            >
                              {badge}
                            </span>
                          ))}
                        </div>
                        <div className="mt-0.5 text-[14px] font-semibold text-white">
                          {insight.headline}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[#EBEBF5]/75">
                          {insight.detail}
                        </p>
                        {(insight.estimated1RM || insight.sessionVolume) && (
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                            {insight.estimated1RM ? (
                              <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-semibold text-white/90">
                                Est. 1RM {insight.estimated1RM} lbs
                              </span>
                            ) : null}
                            {insight.sessionVolume ? (
                              <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-medium text-[#EBEBF5]/80">
                                {insight.sessionVolume.toLocaleString()} lbs vol
                              </span>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {session.exercises.length > 0 && session.format !== 'parent' && (
            <div className="space-y-2.5">
              <div className="px-1 text-[12px] font-medium text-[#8E8E93]">
                Working Sets
              </div>
              {session.exercises.map((exSummary) => {
                const def = getExercise(exSummary.exerciseId, customExercises)
                const isSeconds = def.trackingUnit === 'seconds'
                const step = isSeconds ? 5 : 1

                return (
                  <div key={exSummary.exerciseId} className="ios-card p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[15px] font-semibold text-white">
                          {def.name}
                        </div>
                        <div className="text-[12px] text-[#8E8E93]">
                          {isBowflexEquipment(def.equipment)
                            ? formatDialWeight(def, exSummary.weight)
                            : 'Bodyweight'}
                          {' · '}
                          Total {exSummary.totalValue}
                          {isSeconds ? 's' : def.perLegSet ? ' reps/leg' : ' reps'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddQuickSet(exSummary.exerciseId)}
                        className="flex h-9 items-center gap-1 rounded-full bg-[#30D158]/18 px-3 text-[12px] font-semibold text-[#30D158] active:bg-[#30D158]/30"
                      >
                        <Plus className="h-3.5 w-3.5" /> Set
                      </button>
                    </div>

                    {exSummary.sets.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {exSummary.sets.map((val, idx) => (
                          <div
                            key={`${exSummary.exerciseId}-${idx}`}
                            className="flex items-center gap-1 rounded-full bg-[#2C2C2E] px-2.5 py-1 text-[12px] font-semibold text-white"
                          >
                            <span className="text-[#8E8E93]">S{idx + 1}</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdjustSet(exSummary.exerciseId, idx, -step)
                              }
                              className="px-1.5 text-[#8E8E93] active:text-white"
                            >
                              −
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
                              className="px-1.5 text-[#8E8E93] active:text-white"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              aria-label="Remove set"
                              onClick={() =>
                                handleRemoveSet(exSummary.exerciseId, idx)
                              }
                              className="ml-0.5 text-[#8E8E93] active:text-[#FF453A]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-[12px] text-[#8E8E93]">
                        No sets tapped during the timer — tap + Set to log reps for Level-Up tracking.
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Effort Feel & Optional 1-Line Session Note */}
          {session.sessionKind !== 'rest' && (
            <div className="ios-card space-y-3 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#8E8E93]">
                  How did it feel?
                </span>
                <div className="flex gap-1 rounded-[10px] bg-[#2C2C2E] p-0.5">
                  {FEEL_OPTIONS.map((opt) => {
                    const active = session.feel === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateSession({
                            ...session,
                            feel: active ? undefined : opt.id,
                          })
                        }
                        className={`rounded-[8px] px-3 py-1 text-[12px] font-semibold transition ${
                          active ? 'bg-[#48484A] text-white' : 'text-[#8E8E93]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <input
                type="text"
                value={session.notes ?? ''}
                onChange={(e) =>
                  onUpdateSession({
                    ...session,
                    notes: e.target.value || undefined,
                  })
                }
                maxLength={140}
                placeholder="Add a quick note (e.g. bench notch 3, shoulder felt great)"
                className="w-full rounded-[12px] bg-[#2C2C2E] px-3 py-2.5 text-[13px] text-white placeholder-[#8E8E93] outline-none focus:ring-1 focus:ring-[#FF9F0A]"
              />
            </div>
          )}
        </div>

        {/* Done Button */}
        <div className="border-t border-white/[0.08] px-4 py-3 safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="flex h-[52px] w-full items-center justify-center rounded-[16px] bg-white text-[16px] font-semibold text-black transition active:opacity-75"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

import {
  ArrowLeftRight,
  Minus,
  Plus,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react'
import {
  EQUIPMENT_SHORT_LABELS,
  formatDialWeight,
  getTotalLoadLbs,
  isAtMaxBowflexWeight,
  isAtMinBowflexWeight,
  isBowflexEquipment,
} from '../data/bowflex'
import { getExercise, WEDNESDAY_ABS_QUICK_SWAPS } from '../data/exercises'
import type {
  DayKind,
  ExerciseDefinition,
  ExerciseSessionSummary,
  LevelUpSuggestion,
} from '../types'

interface ExerciseCardProps {
  slot: 'A' | 'B'
  exercise: ExerciseDefinition
  dayKind: DayKind
  weight?: number
  lastSummary?: { dateKey: string; summary: ExerciseSessionSummary } | null
  levelUpSuggestion?: LevelUpSuggestion
  showWednesdayAbsQuickSwap?: boolean
  onStepWeight: (direction: -1 | 1) => void
  onOpenSwap: () => void
  onQuickSwapExercise?: (exerciseId: string) => void
  onDismissLevelUp?: () => void
}

const BENCH_LABELS: Record<NonNullable<ExerciseDefinition['benchRequirement']>, string> = {
  'flat-bench': 'Flat Bench',
  'incline-bench': 'Incline Bench 30–45°',
  'bench-rear-foot': 'Rear Foot on Bench',
}

export function ExerciseCard({
  slot,
  exercise,
  dayKind,
  weight,
  lastSummary,
  levelUpSuggestion,
  showWednesdayAbsQuickSwap,
  onStepWeight,
  onOpenSwap,
  onQuickSwapExercise,
  onDismissLevelUp,
}: ExerciseCardProps) {
  const bowflexEquipment = isBowflexEquipment(exercise.equipment)
    ? exercise.equipment
    : null
  const usesBowflex = bowflexEquipment !== null
  const isCore = dayKind === 'core'
  const totalLoad = getTotalLoadLbs(exercise, weight)

  const atMin =
    bowflexEquipment !== null && weight !== undefined
      ? isAtMinBowflexWeight(bowflexEquipment, weight)
      : false
  const atMax =
    bowflexEquipment !== null && weight !== undefined
      ? isAtMaxBowflexWeight(bowflexEquipment, weight)
      : false

  return (
    <div
      className={`rounded-2xl border p-4 transition ${
        isCore
          ? 'border-zinc-800 bg-zinc-900/90'
          : 'border-zinc-800/90 bg-zinc-900/70'
      }`}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-xs font-black ${
                isCore
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-sky-500/20 text-sky-300'
              }`}
            >
              {slot}
            </span>
            <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-zinc-300">
              {EQUIPMENT_SHORT_LABELS[exercise.equipment]}
            </span>
            {exercise.benchRequirement && (
              <span className="rounded-md bg-zinc-800/80 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                {BENCH_LABELS[exercise.benchRequirement]}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-lg font-extrabold tracking-tight text-zinc-50 leading-snug">
            {exercise.name}
          </h3>
        </div>

        <button
          type="button"
          onClick={onOpenSwap}
          className="btn-duo-surface flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-800/90 px-3 text-xs font-extrabold text-zinc-200 hover:bg-zinc-700"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span>Swap</span>
        </button>
      </div>

      {/* Level-Up Suggestion Banner */}
      {levelUpSuggestion && (
        <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2">
          <div className="flex items-start gap-2">
            {levelUpSuggestion.atMaxDial ? (
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <div className="text-xs">
              <p className="font-bold text-emerald-300">
                {levelUpSuggestion.atMaxDial
                  ? 'Max Dial Mastered — Push Tempo / +1 Set'
                  : `Auto-Leveled Up: ${formatDialWeight(exercise, levelUpSuggestion.previousWeight)} → ${formatDialWeight(exercise, levelUpSuggestion.suggestedWeight)}`}
              </p>
              <p className="text-emerald-200/80">{levelUpSuggestion.reason}</p>
            </div>
          </div>
          {onDismissLevelUp && (
            <button
              type="button"
              onClick={onDismissLevelUp}
              aria-label="Dismiss level-up badge"
              className="rounded-lg p-1 text-emerald-300/70 hover:bg-emerald-500/20 hover:text-emerald-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Bowflex Dial Weight Stepper */}
      {usesBowflex && weight !== undefined && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-2">
          <button
            type="button"
            disabled={atMin}
            onClick={() => {
              navigator.vibrate?.(10)
              onStepWeight(-1)
            }}
            aria-label={`Decrease ${exercise.name} dial weight`}
            className="btn-duo-surface flex h-12 w-14 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-100 disabled:opacity-30 hover:bg-zinc-700"
          >
            <Minus className="h-5 w-5 stroke-[2.75]" />
          </button>

          <div className="flex-1 text-center">
            <div className="text-xl font-black tracking-tight text-amber-300 tabular-nums">
              {formatDialWeight(exercise, weight)}
            </div>
            {exercise.equipment === 'bowflex-552' && !exercise.singleDumbbell && (
              <div className="text-[11px] font-semibold text-zinc-400 tabular-nums">
                Dial both DBs to {weight} • {totalLoad} lbs total
              </div>
            )}
            {exercise.equipment === 'bowflex-2080' && (
              <div className="text-[11px] font-semibold text-zinc-400">
                2080 Barbell Dial Setting
              </div>
            )}
            {exercise.equipment === 'bowflex-840' && (
              <div className="text-[11px] font-semibold text-zinc-400">
                840 Kettlebell Dial Setting
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={atMax}
            onClick={() => {
              navigator.vibrate?.(10)
              onStepWeight(1)
            }}
            aria-label={`Increase ${exercise.name} dial weight`}
            className="btn-duo-amber flex h-12 w-14 items-center justify-center rounded-xl disabled:opacity-30"
          >
            <Plus className="h-5 w-5 stroke-[2.75]" />
          </button>
        </div>
      )}

      {/* Wednesday Abs 1-Tap Quick Swap */}
      {showWednesdayAbsQuickSwap && onQuickSwapExercise && (
        <div className="mt-3">
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Quick Swap Abs
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {WEDNESDAY_ABS_QUICK_SWAPS.map((absId) => {
              const absDef = getExercise(absId)
              const active = absId === exercise.id
              return (
                <button
                  key={absId}
                  type="button"
                  onClick={() => onQuickSwapExercise(absId)}
                  className={`min-h-12 rounded-xl border px-2 py-1.5 text-xs font-bold leading-tight transition active:scale-95 ${
                    active
                      ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {absDef.shortName}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Form & Hold Cues */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {exercise.cues.map((cue) => (
          <span
            key={cue}
            className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-xs font-medium text-zinc-300"
          >
            {cue}
          </span>
        ))}
      </div>

      {/* Last Session Stats */}
      <div className="mt-3 flex items-center justify-between border-t border-zinc-800/80 pt-2.5 text-xs text-zinc-400">
        {lastSummary ? (
          <>
            <span className="font-semibold text-zinc-300">
              Last:{' '}
              {lastSummary.summary.sets.length > 0
                ? `${lastSummary.summary.sets.join(', ')}${exercise.trackingUnit === 'seconds' ? 's' : ''}`
                : `${lastSummary.summary.totalValue}${exercise.trackingUnit === 'seconds' ? 's' : ' reps'}`}
            </span>
            <span className="tabular-nums text-zinc-400">
              {usesBowflex
                ? formatDialWeight(exercise, lastSummary.summary.weight)
                : `${lastSummary.summary.totalValue}${exercise.trackingUnit === 'seconds' ? 's total' : ' total'}`}
            </span>
          </>
        ) : (
          <span>
            Target: {exercise.levelUpRepTarget ?? exercise.defaultRepsPerSet}
            {exercise.trackingUnit === 'seconds'
              ? 's / set'
              : exercise.perLegSet
                ? ' reps/leg per set'
                : ' reps / set'}
          </span>
        )}
      </div>
    </div>
  )
}

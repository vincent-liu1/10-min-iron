import {
  ArrowLeftRight,
  Award,
  ChevronDown,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react'
import { useState } from 'react'
import {
  EQUIPMENT_SHORT_LABELS,
  formatDialWeight,
  getIncrements,
  getTotalLoadLbs,
  isAtMaxBowflexWeight,
  isAtMinBowflexWeight,
  isBowflexEquipment,
} from '../data/bowflex'
import { getExercise, WEDNESDAY_ABS_QUICK_SWAPS } from '../data/exercises'
import type {
  DayKind,
  ExerciseDefinition,
  ExercisePR,
  ExerciseRepTargetOverride,
  ExerciseSessionSummary,
  LevelUpSuggestion,
} from '../types'
import { ExerciseAnimation } from './ExerciseAnimation'

interface ExerciseCardProps {
  slot: 'A' | 'B'
  exercise: ExerciseDefinition
  dayKind: DayKind
  weight?: number
  lastSummary?: { dateKey: string; summary: ExerciseSessionSummary } | null
  pr?: ExercisePR
  levelUpSuggestion?: LevelUpSuggestion
  hasCustomTarget?: boolean
  showWednesdayAbsQuickSwap?: boolean
  onSelectWeight: (weight: number) => void
  onStepWeight: (direction: -1 | 1) => void
  onOpenSwap: () => void
  onQuickSwapExercise?: (exerciseId: string) => void
  onDismissLevelUp?: () => void
  onUpdateRepTarget?: (override: ExerciseRepTargetOverride | null) => void
}

const BENCH_LABELS: Record<NonNullable<ExerciseDefinition['benchRequirement']>, string> = {
  'flat-bench': 'Flat Bench',
  'incline-bench': 'Incline 30–45°',
  'bench-rear-foot': 'Rear Foot on Bench',
}

export function ExerciseCard({
  slot,
  exercise,
  dayKind,
  weight,
  lastSummary,
  pr,
  levelUpSuggestion,
  hasCustomTarget,
  showWednesdayAbsQuickSwap,
  onSelectWeight,
  onStepWeight,
  onOpenSwap,
  onQuickSwapExercise,
  onDismissLevelUp,
  onUpdateRepTarget,
}: ExerciseCardProps) {
  const [dialOpen, setDialOpen] = useState(false)
  const [editingTarget, setEditingTarget] = useState(false)
  const bowflexEquipment = isBowflexEquipment(exercise.equipment)
    ? exercise.equipment
    : null
  const usesBowflex = bowflexEquipment !== null
  const isCore = dayKind === 'core'
  const totalLoad = getTotalLoadLbs(exercise, weight)
  const isSec = exercise.trackingUnit === 'seconds'
  const targetStep = isSec ? 5 : 1
  const currentTarget = exercise.levelUpRepTarget ?? exercise.defaultRepsPerSet

  const atMin =
    bowflexEquipment !== null && weight !== undefined
      ? isAtMinBowflexWeight(bowflexEquipment, weight)
      : false
  const atMax =
    bowflexEquipment !== null && weight !== undefined
      ? isAtMaxBowflexWeight(bowflexEquipment, weight)
      : false

  return (
    <div className="ios-card p-4">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium">
            <span
              className={`font-semibold ${
                isCore ? 'text-[#FF9F0A]' : 'text-[#64D2FF]'
              }`}
            >
              Exercise {slot}
            </span>
            <span className="text-[#48484A]">·</span>
            <span className="text-[#8E8E93]">
              {EQUIPMENT_SHORT_LABELS[exercise.equipment]}
            </span>
            {exercise.benchRequirement && (
              <>
                <span className="text-[#48484A]">·</span>
                <span className="text-[#8E8E93]">
                  {BENCH_LABELS[exercise.benchRequirement]}
                </span>
              </>
            )}
          </div>
          <h3 className="font-display mt-1 text-[18px] font-semibold tracking-tight text-white leading-snug">
            {exercise.name}
          </h3>
        </div>

        <button
          type="button"
          onClick={onOpenSwap}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#2C2C2E] px-3 text-[12px] font-semibold text-white/90 transition active:bg-[#3A3A3C]"
        >
          <ArrowLeftRight className="h-3.5 w-3.5 text-[#8E8E93]" />
          <span>Swap</span>
        </button>
      </div>

      {/* Looping Form Guide (Visible by Default) */}
      <div className="mt-3">
        <ExerciseAnimation exercise={exercise} />
      </div>

      {/* Level-Up Suggestion Banner */}
      {levelUpSuggestion && (
        <div className="mt-3 flex items-start justify-between gap-2 rounded-[14px] bg-[#30D158]/12 px-3 py-2.5">
          <div className="flex items-start gap-2">
            {levelUpSuggestion.atMaxDial ? (
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#30D158]" />
            ) : (
              <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-[#30D158]" />
            )}
            <div className="text-[12px] leading-snug">
              <p className="font-semibold text-[#30D158]">
                {levelUpSuggestion.atMaxDial
                  ? 'Max Dial Mastered — Push Tempo or +1 Set'
                  : `Ready to Bump: ${formatDialWeight(exercise, levelUpSuggestion.previousWeight)} → ${formatDialWeight(exercise, levelUpSuggestion.suggestedWeight)}`}
              </p>
              <p className="mt-0.5 text-[#30D158]/80">{levelUpSuggestion.reason}</p>
              {!levelUpSuggestion.atMaxDial &&
                weight !== undefined &&
                weight < levelUpSuggestion.suggestedWeight && (
                  <button
                    type="button"
                    onClick={() => onSelectWeight(levelUpSuggestion.suggestedWeight)}
                    className="mt-1.5 inline-flex items-center rounded-full bg-[#30D158] px-2.5 py-0.5 text-[11px] font-semibold text-black active:opacity-75"
                  >
                    Apply {formatDialWeight(exercise, levelUpSuggestion.suggestedWeight)}
                  </button>
                )}
            </div>
          </div>
          {onDismissLevelUp && (
            <button
              type="button"
              onClick={onDismissLevelUp}
              aria-label="Dismiss level-up badge"
              className="rounded-full p-1 text-[#30D158]/70 active:bg-[#30D158]/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Apple-Style Bowflex Dial Weight Stepper + 1-Tap Full Dial Picker */}
      {usesBowflex && bowflexEquipment && weight !== undefined && (
        <div className="mt-3.5 rounded-[16px] bg-[#2C2C2E] px-2.5 py-2">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={atMin}
              onClick={() => onStepWeight(-1)}
              aria-label={`Decrease ${exercise.name} dial weight`}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.1] text-white transition active:bg-white/[0.2] disabled:opacity-25"
            >
              <Minus className="h-5 w-5 stroke-[2.2]" />
            </button>

            <button
              type="button"
              onClick={() => setDialOpen((o) => !o)}
              aria-expanded={dialOpen}
              className="flex-1 rounded-[12px] py-0.5 text-center transition active:bg-white/[0.06]"
            >
              <div className="font-rounded inline-flex items-center justify-center gap-1 text-[21px] font-bold tracking-tight text-white tabular-nums">
                <span>{formatDialWeight(exercise, weight)}</span>
                <ChevronDown
                  className={`h-4 w-4 text-[#8E8E93] transition-transform ${
                    dialOpen ? 'rotate-180' : ''
                  }`}
                />
              </div>
              <div className="text-[11px] font-medium text-[#8E8E93] tabular-nums">
                {exercise.equipment === 'bowflex-552' && !exercise.singleDumbbell
                  ? `Dial both to ${weight} · ${totalLoad} lbs total`
                  : exercise.equipment === 'bowflex-2080'
                    ? '2080 Barbell Dial · Tap to pick'
                    : exercise.equipment === 'bowflex-840'
                      ? '840 Kettlebell Dial · Tap to pick'
                      : 'Single 552 Dumbbell · Tap to pick'}
              </div>
            </button>

            <button
              type="button"
              disabled={atMax}
              onClick={() => onStepWeight(1)}
              aria-label={`Increase ${exercise.name} dial weight`}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FF9F0A] text-black transition active:opacity-75 disabled:opacity-25"
            >
              <Plus className="h-5 w-5 stroke-[2.4]" />
            </button>
          </div>

          {dialOpen && (
            <div className="mt-2.5 border-t border-white/[0.08] pt-2.5">
              <div className="grid grid-cols-5 gap-1.5">
                {getIncrements(bowflexEquipment).map((step) => {
                  const isActive = step === weight
                  return (
                    <button
                      key={step}
                      type="button"
                      onClick={() => {
                        onSelectWeight(step)
                        setDialOpen(false)
                      }}
                      className={`min-h-9 rounded-[10px] text-[12px] font-semibold tabular-nums transition ${
                        isActive
                          ? 'bg-[#FF9F0A] text-black'
                          : 'bg-[#1C1C1E] text-white/90 active:bg-white/[0.15]'
                      }`}
                    >
                      {step}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Wednesday Abs iOS Segmented Quick Swap */}
      {showWednesdayAbsQuickSwap && onQuickSwapExercise && (
        <div className="mt-3.5">
          <div className="mb-1.5 text-[11px] font-medium text-[#8E8E93]">
            Quick Swap Abs
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
            {WEDNESDAY_ABS_QUICK_SWAPS.map((absId) => {
              const absDef = getExercise(absId)
              const active = absId === exercise.id
              return (
                <button
                  key={absId}
                  type="button"
                  onClick={() => onQuickSwapExercise(absId)}
                  className={`min-h-10 rounded-[9px] px-1.5 py-1 text-[11px] font-semibold leading-tight transition ${
                    active
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93] active:text-white'
                  }`}
                >
                  {absDef.shortName}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Subtle Form & Hold Cues */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {exercise.cues.map((cue) => (
          <span
            key={cue}
            className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-[#EBEBF5]/80"
          >
            {cue}
          </span>
        ))}
      </div>

      {/* Hairline Footer: Last Session Stats, PR Pill & Editable Rep Target */}
      <div className="mt-3.5 space-y-2 border-t border-white/[0.08] pt-2.5 text-[12px] text-[#8E8E93]">
        <div className="flex items-center justify-between gap-2">
          {lastSummary ? (
            <span className="truncate font-medium text-[#EBEBF5]/85">
              Last:{' '}
              {lastSummary.summary.sets.length > 0
                ? `${lastSummary.summary.sets.join(', ')}${isSec ? 's' : ''}`
                : `${lastSummary.summary.totalValue}${isSec ? 's' : ' reps'}`}
              {usesBowflex && lastSummary.summary.weight !== undefined
                ? ` · ${formatDialWeight(exercise, lastSummary.summary.weight)}`
                : ''}
            </span>
          ) : (
            <span>No sessions yet</span>
          )}

          {onUpdateRepTarget ? (
            <button
              type="button"
              onClick={() => setEditingTarget((v) => !v)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition ${
                editingTarget || hasCustomTarget
                  ? 'bg-[#FF9F0A]/15 text-[#FF9F0A]'
                  : 'bg-[#2C2C2E] text-[#EBEBF5]/80 active:bg-[#3A3A3C]'
              }`}
            >
              <span>
                Goal {currentTarget}
                {isSec ? 's' : exercise.perLegSet ? '/leg' : 'r'}
              </span>
              <Pencil className="h-2.5 w-2.5" />
            </button>
          ) : (
            <span className="shrink-0 tabular-nums">
              Goal {currentTarget}
              {isSec ? 's' : '/set'}
            </span>
          )}
        </div>

        {pr && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9F0A]/12 px-2 py-0.5 font-semibold text-[#FF9F0A] tabular-nums">
              <Award className="h-3 w-3" />
              {usesBowflex && pr.bestWeight !== undefined
                ? `PR ${formatDialWeight(exercise, pr.bestWeight)} × ${pr.repsAtBestWeight ?? pr.bestSingleSetValue}`
                : `PR ${pr.bestSessionTotal}${isSec ? 's' : ' reps'}`}
            </span>
            {usesBowflex && pr.bestEstimated1RM ? (
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-medium text-[#EBEBF5]/80 tabular-nums">
                Est. 1RM {pr.bestEstimated1RM} lbs
              </span>
            ) : null}
          </div>
        )}

        {editingTarget && onUpdateRepTarget && (
          <div className="flex items-center justify-between gap-2 rounded-[12px] bg-[#2C2C2E] px-3 py-2">
            <div>
              <div className="text-[11px] font-semibold text-white">
                {usesBowflex ? 'Target & Level-Up Reps' : 'Target / Set'}
              </div>
              <div className="text-[10px] text-[#8E8E93]">
                {usesBowflex
                  ? 'Hit this across all sets to bump dial'
                  : 'Pre-filled in live timer'}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const nextVal = Math.max(targetStep, currentTarget - targetStep)
                  onUpdateRepTarget({
                    defaultRepsPerSet: nextVal,
                    levelUpRepTarget: usesBowflex ? nextVal : undefined,
                  })
                }}
                aria-label="Decrease target"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1C1C1E] text-white"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-9 text-center text-[13px] font-bold text-white tabular-nums">
                {currentTarget}
                {isSec ? 's' : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextVal = Math.min(isSec ? 180 : 40, currentTarget + targetStep)
                  onUpdateRepTarget({
                    defaultRepsPerSet: nextVal,
                    levelUpRepTarget: usesBowflex ? nextVal : undefined,
                  })
                }}
                aria-label="Increase target"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1C1C1E] text-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              {hasCustomTarget && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateRepTarget(null)
                    setEditingTarget(false)
                  }}
                  title="Reset to default target"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1C1C1E] text-[#8E8E93] active:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

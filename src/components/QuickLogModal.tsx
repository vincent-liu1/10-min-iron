import { Check, Minus, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  formatDialWeight,
  getIncrements,
  isAtMaxBowflexWeight,
  isAtMinBowflexWeight,
  isBowflexEquipment,
  stepBowflexWeight,
} from '../data/bowflex'
import {
  addDays,
  formatShortDate,
  getTrainingWeekDateKeys,
  getTrainingWeekStart,
  parseDateKey,
  toDateKey,
} from '../data/schedule'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import type {
  DayDurationOverride,
  DayKind,
  DayOfWeek,
  ExerciseDefinition,
  ExerciseSessionSummary,
  SessionFeel,
  StrengthFormat,
  WorkoutSession,
} from '../types'

interface QuickLogModalProps {
  dayOfWeek: DayOfWeek
  dayTitle: string
  dayKind: DayKind
  todayKey: string
  format: StrengthFormat
  durationMinutes?: number
  dayDuration?: DayDurationOverride
  exerciseA: ExerciseDefinition
  exerciseB: ExerciseDefinition
  initialWeightA?: number
  initialWeightB?: number
  lastSummaryA?: ExerciseSessionSummary | null
  lastSummaryB?: ExerciseSessionSummary | null
  onSave: (session: WorkoutSession) => void
  onClose: () => void
}

function getInitialSets(
  ex: ExerciseDefinition,
  last?: ExerciseSessionSummary | null,
): number[] {
  if (last && last.sets.length > 0) {
    return [...last.sets]
  }
  const rep = ex.defaultRepsPerSet
  return [rep, rep, rep, rep]
}

const FEEL_OPTIONS: readonly { id: SessionFeel; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'solid', label: 'Solid' },
  { id: 'hard', label: 'Grinder' },
]

export function QuickLogModal({
  dayOfWeek,
  dayTitle,
  dayKind,
  todayKey,
  format,
  durationMinutes,
  dayDuration,
  exerciseA,
  exerciseB,
  initialWeightA,
  initialWeightB,
  lastSummaryA,
  lastSummaryB,
  onSave,
  onClose,
}: QuickLogModalProps) {
  useBodyScrollLock(true)

  const resolvedDurationMinutes =
    durationMinutes ?? dayDuration?.durationMinutes ?? 10

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const { dateOptions, defaultDateKey } = useMemo(() => {
    const todayDate = parseDateKey(todayKey)
    const yesterdayKey = toDateKey(addDays(todayDate, -1))
    const weekStart = getTrainingWeekStart(todayDate)
    const weekDays = getTrainingWeekDateKeys(weekStart)
    const slotMatch = weekDays.find((d) => d.dayOfWeek === dayOfWeek)

    const options: { key: string; label: string }[] = [
      { key: todayKey, label: `Today · ${formatShortDate(todayKey)}` },
    ]
    if (yesterdayKey !== todayKey) {
      options.push({
        key: yesterdayKey,
        label: `Yesterday · ${formatShortDate(yesterdayKey)}`,
      })
    }
    if (
      slotMatch &&
      slotMatch.dateKey !== todayKey &&
      slotMatch.dateKey !== yesterdayKey &&
      slotMatch.dateKey <= todayKey
    ) {
      options.push({
        key: slotMatch.dateKey,
        label: `${formatShortDate(slotMatch.dateKey)}`,
      })
    }

    const preferredDateKey =
      slotMatch && slotMatch.dateKey <= todayKey ? slotMatch.dateKey : todayKey

    return { dateOptions: options, defaultDateKey: preferredDateKey }
  }, [todayKey, dayOfWeek])

  // Default to matching scheduled day if already occurred this week, otherwise Today
  const [selectedDateKey, setSelectedDateKey] = useState<string>(defaultDateKey)
  const [weightA, setWeightA] = useState<number | undefined>(initialWeightA)
  const [weightB, setWeightB] = useState<number | undefined>(initialWeightB)
  const [openDialSlot, setOpenDialSlot] = useState<'A' | 'B' | null>(null)
  const [setsA, setSetsA] = useState<number[]>(() =>
    getInitialSets(exerciseA, lastSummaryA),
  )
  const [setsB, setSetsB] = useState<number[]>(() =>
    getInitialSets(exerciseB, lastSummaryB),
  )
  const [feel, setFeel] = useState<SessionFeel | undefined>('solid')
  const [notes, setNotes] = useState<string>('')

  const totalWorkingSets = setsA.length + setsB.length
  const hasAnyVolume =
    setsA.reduce((a, b) => a + b, 0) + setsB.reduce((a, b) => a + b, 0) > 0

  const handleSave = () => {
    const exercises: ExerciseSessionSummary[] = [
      {
        exerciseId: exerciseA.id,
        weight: isBowflexEquipment(exerciseA.equipment) ? weightA : undefined,
        sets: setsA,
        totalValue: setsA.reduce((a, b) => a + b, 0),
        trackingUnit: exerciseA.trackingUnit,
      },
      {
        exerciseId: exerciseB.id,
        weight: isBowflexEquipment(exerciseB.equipment) ? weightB : undefined,
        sets: setsB,
        totalValue: setsB.reduce((a, b) => a + b, 0),
        trackingUnit: exerciseB.trackingUnit,
      },
    ].filter((e) => e.totalValue > 0)

    if (exercises.length === 0) return

    const session: WorkoutSession = {
      id: `manual-${Date.now()}`,
      dateKey: selectedDateKey,
      completedAt: Date.now(),
      scheduledDay: dayOfWeek,
      sessionKind: dayKind === 'core' ? 'core' : 'bonus-strength',
      title: dayTitle,
      format,
      durationSeconds: resolvedDurationMinutes * 60,
      exercises,
      feel,
      notes: notes.trim() || undefined,
    }
    onSave(session)
  }

  const renderExerciseBlock = (
    slot: 'A' | 'B',
    ex: ExerciseDefinition,
    weight: number | undefined,
    setWeight: (w: number) => void,
    sets: number[],
    setSets: React.Dispatch<React.SetStateAction<number[]>>,
  ) => {
    const bowflexEquip = isBowflexEquipment(ex.equipment) ? ex.equipment : null
    const isSec = ex.trackingUnit === 'seconds'
    const step = isSec ? 5 : 1

    return (
      <div className="ios-card p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-[#FF9F0A]">
              Exercise {slot}
            </div>
            <div className="text-[15px] font-semibold text-white">{ex.name}</div>
          </div>
          <button
            type="button"
            onClick={() =>
              setSets((prev) => [
                ...prev,
                prev.length > 0 ? prev[prev.length - 1] : ex.defaultRepsPerSet,
              ])
            }
            className="flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-[#30D158]/18 px-3 text-[12px] font-semibold text-[#30D158] active:bg-[#30D158]/30"
          >
            <Plus className="h-3.5 w-3.5" /> Set
          </button>
        </div>

        {/* Bowflex Dial Adjuster + 1-Tap Full Dial Picker */}
        {bowflexEquip && weight !== undefined && (
          <div className="mt-2.5 rounded-[12px] bg-[#2C2C2E] px-2 py-1.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={isAtMinBowflexWeight(bowflexEquip, weight)}
                onClick={() => setWeight(stepBowflexWeight(bowflexEquip, weight, -1))}
                aria-label={`Decrease ${ex.name} weight`}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.1] text-white disabled:opacity-25"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpenDialSlot((cur) => (cur === slot ? null : slot))}
                className="font-rounded min-h-9 rounded-[8px] px-2.5 py-1 text-[15px] font-bold text-white tabular-nums active:bg-white/[0.08]"
              >
                {formatDialWeight(ex, weight)}
              </button>
              <button
                type="button"
                disabled={isAtMaxBowflexWeight(bowflexEquip, weight)}
                onClick={() => setWeight(stepBowflexWeight(bowflexEquip, weight, 1))}
                aria-label={`Increase ${ex.name} weight`}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FF9F0A] text-black disabled:opacity-25"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {openDialSlot === slot && (
              <div className="mt-2 grid grid-cols-5 gap-1 border-t border-white/[0.08] pt-2">
                {getIncrements(bowflexEquip).map((stepVal) => (
                  <button
                    key={stepVal}
                    type="button"
                    onClick={() => {
                      setWeight(stepVal)
                      setOpenDialSlot(null)
                    }}
                    className={`min-h-9 rounded-[8px] text-[12px] font-semibold tabular-nums ${
                      stepVal === weight
                        ? 'bg-[#FF9F0A] text-black'
                        : 'bg-[#1C1C1E] text-white/90'
                    }`}
                  >
                    {stepVal}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Apply to All Sets Quick Row */}
        <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px] text-[#8E8E93]">
          <span>
            {sets.length} {sets.length === 1 ? 'set' : 'sets'} ·{' '}
            {sets.reduce((a, b) => a + b, 0)}
            {isSec ? 's' : ex.perLegSet ? ' reps/leg' : ' reps'}
          </span>
          {sets.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setSets((prev) => prev.map((v) => Math.max(1, v - step)))
                }
                className="min-h-8 rounded-full bg-[#2C2C2E] px-3 py-1 text-[12px] font-semibold text-white active:bg-[#3A3A3C]"
              >
                All −{step}
              </button>
              <button
                type="button"
                onClick={() => setSets((prev) => prev.map((v) => v + step))}
                className="min-h-8 rounded-full bg-[#2C2C2E] px-3 py-1 text-[12px] font-semibold text-white active:bg-[#3A3A3C]"
              >
                All +{step}
              </button>
            </div>
          )}
        </div>

        {/* Individual Set Chips */}
        {sets.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {sets.map((val, idx) => (
              <div
                key={`${ex.id}-${idx}`}
                className="flex items-center gap-0.5 rounded-full bg-[#2C2C2E] py-0.5 pr-1 pl-2.5 text-[12px] font-semibold text-white"
              >
                <span className="mr-0.5 text-[#8E8E93]">S{idx + 1}</span>
                <button
                  type="button"
                  aria-label={`Decrease set ${idx + 1}`}
                  onClick={() =>
                    setSets((prev) =>
                      prev.map((v, i) => (i === idx ? Math.max(1, v - step) : v)),
                    )
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#EBEBF5]/80 active:bg-white/[0.1] active:text-white"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-6 text-center tabular-nums">
                  {val}
                  {isSec ? 's' : ''}
                </span>
                <button
                  type="button"
                  aria-label={`Increase set ${idx + 1}`}
                  onClick={() =>
                    setSets((prev) =>
                      prev.map((v, i) => (i === idx ? v + step : v)),
                    )
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#EBEBF5]/80 active:bg-white/[0.1] active:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove set ${idx + 1}`}
                  onClick={() =>
                    setSets((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#8E8E93] active:bg-[#FF453A]/20 active:text-[#FF453A]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 rounded-[10px] bg-[#2C2C2E]/50 px-3 py-2 text-[12px] text-[#8E8E93]">
            0 sets logged (skipped). Tap <strong className="text-white">+ Set</strong> to include.
          </p>
        )}
      </div>
    )
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Quick Log — ${dayTitle}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md md:items-center md:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up flex max-h-[90vh] w-full max-w-[500px] flex-col rounded-t-[28px] border border-white/[0.1] bg-[#141416] shadow-2xl md:max-w-2xl md:rounded-[28px]"
      >
        <div className="flex justify-center pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-white">
              Quick Log · {dayTitle}
            </h2>
            <p className="text-[12px] text-[#8E8E93]">
              Logs as {resolvedDurationMinutes}-min session without running the clock
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick log"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] active:bg-[#3A3A3C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
          {/* Date Backfill Selector */}
          <div>
            <div className="mb-1.5 px-1 text-[12px] font-medium text-[#8E8E93]">
              Date
            </div>
            <div className="flex flex-wrap gap-1.5">
              {dateOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedDateKey(opt.key)}
                  className={`min-h-9 rounded-full px-3.5 text-[12px] font-semibold transition ${
                    selectedDateKey === opt.key
                      ? 'bg-[#FF9F0A] text-black'
                      : 'bg-[#1C1C1E] text-[#8E8E93] active:bg-[#2C2C2E]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Exercise A & B Editors */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {renderExerciseBlock('A', exerciseA, weightA, setWeightA, setsA, setSetsA)}
            {renderExerciseBlock('B', exerciseB, weightB, setWeightB, setsB, setSetsB)}
          </div>

          {/* Effort Feel + Optional Note */}
          <div className="ios-card space-y-3 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[#8E8E93]">Effort</span>
              <div className="flex gap-1 rounded-[10px] bg-[#2C2C2E] p-0.5">
                {FEEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFeel(feel === opt.id ? undefined : opt.id)}
                    className={`min-h-9 rounded-[8px] px-3 py-1 text-[12px] font-semibold transition ${
                      feel === opt.id ? 'bg-[#48484A] text-white' : 'text-[#8E8E93]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={140}
              placeholder="Optional note (e.g. incline notch 3, felt strong)"
              className="w-full rounded-[12px] bg-[#2C2C2E] px-3 py-2.5 text-[13px] text-white placeholder-[#8E8E93] outline-none focus:ring-1 focus:ring-[#FF9F0A]"
            />
          </div>
        </div>

        {/* Save Footer */}
        <div className="border-t border-white/[0.08] px-4 py-3 safe-bottom">
          <button
            type="button"
            disabled={!hasAnyVolume}
            onClick={handleSave}
            className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[16px] bg-[#30D158] text-[16px] font-semibold text-black transition active:opacity-75 disabled:opacity-35"
          >
            <Check className="h-4 w-4 stroke-[2.8]" />
            <span>
              {hasAnyVolume
                ? `Save Workout (${totalWorkingSets} ${totalWorkingSets === 1 ? 'Set' : 'Sets'})`
                : 'Add at Least 1 Set to Save'}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

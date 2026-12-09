import { Minus, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  getIncrements,
  isBowflexEquipment,
  snapToBowflexWeight,
} from '../data/bowflex'
import { CATEGORY_LABELS, getDefaultAnimationPresetId } from '../data/exercises'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import type {
  EquipmentId,
  ExerciseCategory,
  ExerciseDefinition,
  TrackingUnit,
} from '../types'
import { ExerciseAnimation } from './ExerciseAnimation'

interface CustomExerciseModalProps {
  initialExercise?: ExerciseDefinition | null
  defaultCategory?: ExerciseCategory
  onSave: (exercise: ExerciseDefinition) => void
  onDelete?: (exerciseId: string) => void
  onClose: () => void
}

type EquipmentOptionKey =
  | 'bowflex-552-pair'
  | 'bowflex-552-single'
  | 'bowflex-2080'
  | 'bowflex-840'
  | 'pullup-bar'
  | 'dip-bar'
  | 'bodyweight'

type BenchOption = NonNullable<ExerciseDefinition['benchRequirement']> | 'none'

const MAX_REP_TARGET = 300

const EQUIPMENT_OPTIONS: readonly {
  key: EquipmentOptionKey
  label: string
  equipment: EquipmentId
  singleDumbbell?: boolean
  defaultWeight?: number
}[] = [
  { key: 'bowflex-552-pair', label: '552 DB Pair', equipment: 'bowflex-552', defaultWeight: 25 },
  {
    key: 'bowflex-552-single',
    label: '552 Single DB',
    equipment: 'bowflex-552',
    singleDumbbell: true,
    defaultWeight: 30,
  },
  { key: 'bowflex-2080', label: '2080 Barbell', equipment: 'bowflex-2080', defaultWeight: 50 },
  { key: 'bowflex-840', label: '840 Kettlebell', equipment: 'bowflex-840', defaultWeight: 25 },
  { key: 'pullup-bar', label: 'Pull-Up Bar', equipment: 'pullup-bar' },
  { key: 'dip-bar', label: 'Dip Bar', equipment: 'dip-bar' },
  { key: 'bodyweight', label: 'Bodyweight', equipment: 'bodyweight' },
]

const BENCH_OPTIONS: readonly { value: BenchOption; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'flat-bench', label: 'Flat Bench' },
  { value: 'incline-bench', label: 'Incline Bench' },
  { value: 'bench-rear-foot', label: 'Rear-Foot Bench' },
]

const CATEGORIES: readonly ExerciseCategory[] = [
  'upper-push',
  'upper-pull',
  'arms-shoulders',
  'lower-quad',
  'lower-hinge',
  'core',
]

function detectOptionKey(ex: ExerciseDefinition | null | undefined): EquipmentOptionKey {
  if (!ex) return 'bowflex-552-pair'
  if (ex.equipment === 'bowflex-552') {
    return ex.singleDumbbell ? 'bowflex-552-single' : 'bowflex-552-pair'
  }
  if (
    ex.equipment === 'bowflex-2080' ||
    ex.equipment === 'bowflex-840' ||
    ex.equipment === 'pullup-bar' ||
    ex.equipment === 'dip-bar' ||
    ex.equipment === 'bodyweight'
  ) {
    return ex.equipment
  }
  return 'bodyweight'
}

export function CustomExerciseModal({
  initialExercise,
  defaultCategory = 'upper-push',
  onSave,
  onDelete,
  onClose,
}: CustomExerciseModalProps) {
  useBodyScrollLock(true)

  const isEditing = Boolean(initialExercise)
  const [idSuffix] = useState(() => Date.now().toString(36).slice(-4))
  const [name, setName] = useState(initialExercise?.name ?? '')
  const [category, setCategory] = useState<ExerciseCategory>(
    initialExercise?.category ?? defaultCategory,
  )
  const [equipKey, setEquipKey] = useState<EquipmentOptionKey>(() =>
    detectOptionKey(initialExercise),
  )
  const [benchRequirement, setBenchRequirement] = useState<BenchOption>(
    initialExercise?.benchRequirement ?? 'none',
  )
  const [trackingUnit, setTrackingUnit] = useState<TrackingUnit>(
    initialExercise?.trackingUnit ?? 'reps',
  )
  const [perLegSet, setPerLegSet] = useState<boolean>(
    Boolean(initialExercise?.perLegSet),
  )
  const [defaultReps, setDefaultReps] = useState<number>(() =>
    Math.min(MAX_REP_TARGET, Math.max(1, initialExercise?.defaultRepsPerSet ?? 10)),
  )
  const [levelUpTarget, setLevelUpTarget] = useState<number>(() => {
    const baseReps = Math.min(
      MAX_REP_TARGET,
      Math.max(1, initialExercise?.defaultRepsPerSet ?? 10),
    )
    const rawTarget = initialExercise?.levelUpRepTarget ?? baseReps
    return Math.min(MAX_REP_TARGET, Math.max(baseReps, rawTarget))
  })
  const [defaultWeight, setDefaultWeight] = useState<number>(
    initialExercise?.defaultWeight ?? 25,
  )
  const [cuesText, setCuesText] = useState<string>(
    initialExercise?.cues.join(', ') ?? '',
  )
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  const selectedEquip =
    EQUIPMENT_OPTIONS.find((o) => o.key === equipKey) ?? EQUIPMENT_OPTIONS[0]
  const bowflexEquip = isBowflexEquipment(selectedEquip.equipment)
    ? selectedEquip.equipment
    : null
  const snappedWeight = bowflexEquip
    ? snapToBowflexWeight(bowflexEquip, defaultWeight)
    : undefined

  const previewExercise: ExerciseDefinition = useMemo(() => {
    const trimmed = name.trim() || 'Custom Exercise'
    const shortName =
      trimmed.length <= 22 ? trimmed : `${trimmed.slice(0, 20).trim()}…`
    const parsedCues = cuesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
    const clampedDefaultReps = Math.min(MAX_REP_TARGET, Math.max(1, defaultReps))
    const clampedLevelUpTarget = Math.min(
      MAX_REP_TARGET,
      Math.max(clampedDefaultReps, levelUpTarget),
    )

    return {
      id:
        initialExercise?.id ??
        `custom-${trimmed
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 28) || 'move'}-${idSuffix}`,
      name: trimmed,
      shortName,
      category,
      equipment: selectedEquip.equipment,
      benchRequirement: benchRequirement === 'none' ? undefined : benchRequirement,
      singleDumbbell: selectedEquip.singleDumbbell,
      perLegSet: trackingUnit === 'reps' ? perLegSet : false,
      kidSafe: !bowflexEquip,
      trackingUnit,
      defaultWeight: snappedWeight,
      defaultRepsPerSet: clampedDefaultReps,
      levelUpRepTarget:
        bowflexEquip && trackingUnit === 'reps' ? clampedLevelUpTarget : undefined,
      cues:
        parsedCues.length > 0
          ? parsedCues
          : ['Both sides together', 'Controlled tempo'],
      isCustom: true,
      animationPresetId: getDefaultAnimationPresetId(
        category,
        selectedEquip.equipment,
      ),
    }
  }, [
    initialExercise?.id,
    name,
    category,
    selectedEquip,
    benchRequirement,
    trackingUnit,
    perLegSet,
    bowflexEquip,
    snappedWeight,
    defaultReps,
    levelUpTarget,
    cuesText,
    idSuffix,
  ])

  const handleSave = () => {
    if (name.trim().length < 2) {
      setError('Enter an exercise name (at least 2 characters).')
      return
    }
    onSave(previewExercise)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Custom Exercise' : 'New Custom Exercise'}
      onClick={(event) => {
        event.stopPropagation()
        onClose()
      }}
      className="fixed inset-0 z-60 flex items-end justify-center bg-black/80 backdrop-blur-md md:items-center md:p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up flex max-h-[92vh] w-full max-w-[500px] flex-col overflow-hidden rounded-t-[28px] border border-white/[0.1] bg-[#141416] shadow-2xl md:max-w-xl md:rounded-[28px]"
      >
        <div className="flex justify-center pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-white">
              {isEditing ? 'Edit Custom Exercise' : 'New Custom Exercise'}
            </h2>
            <p className="text-[12px] text-[#8E8E93]">
              Bilateral home-gym movement · Syncs with timers &amp; PRs
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom exercise modal"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] transition active:bg-[#3A3A3C] active:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* Live SVG Animation Preview */}
          <ExerciseAnimation exercise={previewExercise} compact />

          {error && (
            <div className="rounded-[12px] bg-[#FF453A]/15 px-3 py-2 text-[12px] font-medium text-[#FF453A]">
              {error}
            </div>
          )}

          {/* Name */}
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#8E8E93]">
              Exercise Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError(null)
              }}
              maxLength={48}
              placeholder="e.g. Incline Barbell Press, Floor Press, Reverse Curls"
              className="w-full rounded-[14px] bg-[#1C1C1E] px-3.5 py-3 text-[15px] text-white placeholder-[#636366] outline-none ring-1 ring-white/[0.08] focus:ring-[#FF9F0A]"
            />
          </div>

          {/* Muscle Group */}
          <div>
            <div className="mb-1.5 text-[12px] font-medium text-[#8E8E93]">
              Muscle Group
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-10 rounded-[11px] px-2 text-[12px] font-semibold transition ${
                    category === cat
                      ? 'bg-white text-black'
                      : 'bg-[#1C1C1E] text-[#8E8E93] active:text-white'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Equipment */}
          <div>
            <div className="mb-1.5 text-[12px] font-medium text-[#8E8E93]">
              Equipment
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {EQUIPMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setEquipKey(opt.key)
                    if (opt.defaultWeight !== undefined) {
                      setDefaultWeight(opt.defaultWeight)
                    }
                  }}
                  className={`min-h-10 rounded-[11px] px-2.5 text-[12px] font-semibold transition ${
                    equipKey === opt.key
                      ? isBowflexEquipment(opt.equipment)
                        ? 'bg-[#FF9F0A] text-black'
                        : 'bg-[#0A84FF] text-white'
                      : 'bg-[#1C1C1E] text-[#8E8E93] active:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Bench Requirement */}
          <div>
            <div className="mb-1.5 text-[12px] font-medium text-[#8E8E93]">
              Bench Requirement (Optional)
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {BENCH_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setBenchRequirement(opt.value)}
                  className={`min-h-10 rounded-[11px] px-2 text-[12px] font-semibold transition ${
                    benchRequirement === opt.value
                      ? 'bg-white text-black'
                      : 'bg-[#1C1C1E] text-[#8E8E93] active:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Starting Bowflex Dial Weight */}
          {bowflexEquip && snappedWeight !== undefined && (
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-[#8E8E93]">
                <span>Starting Dial Weight</span>
                <span className="font-semibold text-[#FF9F0A] tabular-nums">
                  {snappedWeight} lbs
                  {equipKey === 'bowflex-552-pair' ? ' / hand' : ''}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 rounded-[14px] bg-[#1C1C1E] p-2">
                {getIncrements(bowflexEquip).map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setDefaultWeight(step)}
                    className={`min-h-8 rounded-[8px] text-[12px] font-semibold tabular-nums transition ${
                      snappedWeight === step
                        ? 'bg-[#FF9F0A] text-black'
                        : 'bg-[#2C2C2E] text-white/85'
                    }`}
                  >
                    {step}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tracking Unit & Targets */}
          <div className="ios-card space-y-3 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-white">Tracking Unit</span>
              <div className="flex gap-1 rounded-[10px] bg-[#2C2C2E] p-0.5">
                {(['reps', 'seconds'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => {
                      setTrackingUnit(unit)
                      if (unit === 'seconds' && defaultReps < 20) {
                        setDefaultReps(30)
                      }
                      if (unit === 'reps') {
                        const nextReps = defaultReps > 25 ? 10 : defaultReps
                        setDefaultReps(nextReps)
                        setLevelUpTarget((prev) =>
                          Math.min(MAX_REP_TARGET, Math.max(nextReps, prev)),
                        )
                      }
                    }}
                    className={`rounded-[8px] px-3 py-1 text-[12px] font-semibold capitalize ${
                      trackingUnit === unit
                        ? 'bg-[#48484A] text-white'
                        : 'text-[#8E8E93]'
                    }`}
                  >
                    {unit}
                  </button>
                ))}
              </div>
            </div>

            {trackingUnit === 'reps' && (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-medium text-white">
                    Split-Leg (L + R)
                  </div>
                  <div className="text-[11px] text-[#8E8E93]">
                    Logs reps per leg (e.g. lunges, split squats)
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={perLegSet}
                  onClick={() => setPerLegSet((v) => !v)}
                  className={`relative h-[28px] w-[46px] shrink-0 rounded-full transition-colors ${
                    perLegSet ? 'bg-[#30D158]' : 'bg-[#39393D]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] left-[2px] h-[24px] w-[24px] rounded-full bg-white shadow transition-transform ${
                      perLegSet ? 'translate-x-[18px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-white">
                Target {trackingUnit === 'seconds' ? 'Seconds' : 'Reps'} / Set
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={defaultReps <= 1}
                  aria-label={`Decrease target ${trackingUnit}`}
                  onClick={() =>
                    setDefaultReps((v) =>
                      Math.max(1, v - (trackingUnit === 'seconds' ? 5 : 1)),
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-white transition active:bg-[#3A3A3C] disabled:opacity-35"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-12 text-center text-[15px] font-bold text-white tabular-nums">
                  {defaultReps}
                  {trackingUnit === 'seconds' ? 's' : ''}
                </span>
                <button
                  type="button"
                  disabled={defaultReps >= MAX_REP_TARGET}
                  aria-label={`Increase target ${trackingUnit}`}
                  onClick={() => {
                    const step = trackingUnit === 'seconds' ? 5 : 1
                    const nextReps = Math.min(MAX_REP_TARGET, defaultReps + step)
                    setDefaultReps(nextReps)
                    if (trackingUnit === 'reps' && nextReps > levelUpTarget) {
                      setLevelUpTarget(nextReps)
                    }
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-white transition active:bg-[#3A3A3C] disabled:opacity-35"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {bowflexEquip && trackingUnit === 'reps' && (
              <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
                <div>
                  <div className="text-[13px] font-medium text-white">
                    Level-Up Rep Target
                  </div>
                  <div className="text-[11px] text-[#8E8E93]">
                    Hit this across all sets to bump dial next time
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={levelUpTarget <= defaultReps}
                    aria-label="Decrease level-up rep target"
                    onClick={() =>
                      setLevelUpTarget((v) => Math.max(defaultReps, v - 1))
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-white transition active:bg-[#3A3A3C] disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-12 text-center text-[15px] font-bold text-[#30D158] tabular-nums">
                    {levelUpTarget}
                  </span>
                  <button
                    type="button"
                    disabled={levelUpTarget >= MAX_REP_TARGET}
                    aria-label="Increase level-up rep target"
                    onClick={() =>
                      setLevelUpTarget((v) => Math.min(MAX_REP_TARGET, v + 1))
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-white transition active:bg-[#3A3A3C] disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Optional Form Cues */}
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#8E8E93]">
              Form Cues (comma-separated, optional)
            </label>
            <input
              type="text"
              value={cuesText}
              onChange={(e) => setCuesText(e.target.value)}
              maxLength={120}
              placeholder="e.g. Tuck elbows 45°, 2s controlled lower, Pause at top"
              className="w-full rounded-[14px] bg-[#1C1C1E] px-3.5 py-2.5 text-[13px] text-white placeholder-[#636366] outline-none ring-1 ring-white/[0.08] focus:ring-[#FF9F0A]"
            />
          </div>
        </div>

        {/* Footer Actions with 2-Tap Delete Confirmation */}
        <div className="flex items-center gap-2 border-t border-white/[0.08] px-4 py-3 safe-bottom">
          {isEditing && initialExercise && onDelete && (
            confirmDelete ? (
              <div className="flex flex-1 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex h-[50px] items-center justify-center rounded-[14px] bg-[#2C2C2E] px-4 text-[14px] font-semibold text-white transition active:bg-[#3A3A3C]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(initialExercise.id)}
                  className="flex h-[50px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#FF453A] px-4 text-[15px] font-semibold text-white transition active:opacity-80"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Confirm Delete?</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete custom exercise"
                className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-[14px] bg-[#FF453A]/15 text-[#FF453A] transition active:bg-[#FF453A]/25"
              >
                <Trash2 className="h-5 w-5" />
              </button>
            )
          )}
          {!confirmDelete && (
            <button
              type="button"
              onClick={handleSave}
              className="flex h-[50px] flex-1 items-center justify-center rounded-[16px] bg-[#FF9F0A] text-[16px] font-semibold text-black transition active:opacity-75"
            >
              {isEditing ? 'Save Changes' : 'Create Exercise'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

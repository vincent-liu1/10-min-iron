import {
  AlertTriangle,
  Check,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  EQUIPMENT_SHORT_LABELS,
  hasBowflexDialConflict,
  isBowflexEquipment,
} from '../data/bowflex'
import {
  getDemoPosterUrl,
  hasDemoVideo,
  STUDIO_EXPANSION_EXERCISE_IDS,
} from '../data/demoVideos'
import { CATEGORY_LABELS, getAllExercises, getExercise } from '../data/exercises'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import type {
  DayKind,
  DayOfWeek,
  ExerciseCategory,
  ExerciseDefinition,
} from '../types'
import { CustomExerciseModal } from './CustomExerciseModal'
import { FormLightboxModal } from './FormLightboxModal'

interface SwapModalProps {
  dayOfWeek: DayOfWeek
  dayKind: DayKind
  slot: 'A' | 'B'
  currentExerciseId: string
  pairedExerciseId: string
  customExercises: ExerciseDefinition[]
  isCustomized: boolean
  onSelect: (exerciseId: string) => void
  onSaveCustomExercise: (exercise: ExerciseDefinition) => void
  onDeleteCustomExercise: (exerciseId: string) => void
  onResetDayDefaults: () => void
  onClose: () => void
}

type SwapFilterId =
  | 'all'
  | 'zero-redial'
  | 'new'
  | 'bowflex-552'
  | 'bowflex-2080'
  | 'bowflex-840'
  | 'no-bench'
  | 'bodyweight'

const CATEGORY_ORDER: readonly ExerciseCategory[] = [
  'upper-push',
  'upper-pull',
  'arms-shoulders',
  'lower-quad',
  'lower-hinge',
  'core',
]

const BENCH_BADGE_LABELS: Record<
  NonNullable<ExerciseDefinition['benchRequirement']>,
  string
> = {
  'flat-bench': 'Flat Bench',
  'incline-bench': 'Incline Bench',
  'bench-rear-foot': 'Rear Foot Bench',
}

export function SwapModal({
  dayOfWeek,
  dayKind,
  slot,
  currentExerciseId,
  pairedExerciseId,
  customExercises,
  isCustomized,
  onSelect,
  onSaveCustomExercise,
  onDeleteCustomExercise,
  onResetDayDefaults,
  onClose,
}: SwapModalProps) {
  useBodyScrollLock(true)

  const currentEx = getExercise(currentExerciseId, customExercises)
  const pairedEx = getExercise(pairedExerciseId, customExercises)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<SwapFilterId>('all')
  const [showAllCategories, setShowAllCategories] = useState(false)
  const [creatingCustom, setCreatingCustom] = useState(false)
  const [editingCustom, setEditingCustom] = useState<ExerciseDefinition | null>(null)
  const [previewExercise, setPreviewExercise] = useState<ExerciseDefinition | null>(null)

  const hasChildModal = Boolean(creatingCustom || editingCustom || previewExercise)

  useEffect(() => {
    if (hasChildModal) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [hasChildModal, onClose])

  const allExercises = useMemo(
    () => getAllExercises(customExercises),
    [customExercises],
  )
  const candidates = useMemo(
    () => allExercises.filter((ex) => ex.id !== pairedExerciseId),
    [allExercises, pairedExerciseId],
  )

  const newStudioCount = useMemo(
    () =>
      candidates.filter(
        (ex) => !ex.isCustom && STUDIO_EXPANSION_EXERCISE_IDS.has(ex.id),
      ).length,
    [candidates],
  )

  const filterChips = useMemo(
    (): readonly { id: SwapFilterId; label: string; accent?: 'amber' | 'green' }[] => [
      { id: 'all', label: 'All' },
      { id: 'zero-redial', label: 'Zero Re-Dial', accent: 'green' },
      { id: 'new', label: `New (${newStudioCount})`, accent: 'amber' },
      { id: 'bowflex-552', label: '552 DB' },
      { id: 'bowflex-2080', label: '2080 BB' },
      { id: 'bowflex-840', label: '840 KB' },
      { id: 'no-bench', label: 'No Bench' },
      { id: 'bodyweight', label: 'Bodyweight' },
    ],
    [newStudioCount],
  )

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const isFiltering = normalizedQuery.length > 0 || activeFilter !== 'all'

  const filteredCandidates = useMemo(() => {
    return candidates.filter((ex) => {
      if (activeFilter === 'zero-redial' && hasBowflexDialConflict(ex, pairedEx)) {
        return false
      }
      if (
        activeFilter === 'new' &&
        (ex.isCustom || !STUDIO_EXPANSION_EXERCISE_IDS.has(ex.id))
      ) {
        return false
      }
      if (activeFilter === 'bowflex-552' && ex.equipment !== 'bowflex-552') {
        return false
      }
      if (activeFilter === 'bowflex-2080' && ex.equipment !== 'bowflex-2080') {
        return false
      }
      if (activeFilter === 'bowflex-840' && ex.equipment !== 'bowflex-840') {
        return false
      }
      if (activeFilter === 'no-bench' && ex.benchRequirement) {
        return false
      }
      if (activeFilter === 'bodyweight' && isBowflexEquipment(ex.equipment)) {
        return false
      }

      if (!normalizedQuery) return true

      const haystack = [
        ex.name,
        ex.shortName,
        CATEGORY_LABELS[ex.category],
        EQUIPMENT_SHORT_LABELS[ex.equipment],
        ex.benchRequirement ? BENCH_BADGE_LABELS[ex.benchRequirement] : '',
        ex.singleDumbbell ? 'single db' : '',
        ex.perLegSet ? 'per-leg split' : '',
        ...ex.cues,
      ]
        .join(' ')
        .toLowerCase()

      return haystack.includes(normalizedQuery)
    })
  }, [candidates, activeFilter, pairedEx, normalizedQuery])

  const matchingCategory = useMemo(
    () => candidates.filter((ex) => ex.category === currentEx.category),
    [candidates, currentEx.category],
  )
  const otherCategories = useMemo(
    () => candidates.filter((ex) => ex.category !== currentEx.category),
    [candidates, currentEx.category],
  )

  const otherCategoryGroups = useMemo(() => {
    return CATEGORY_ORDER.filter((cat) => cat !== currentEx.category)
      .map((cat) => ({
        category: cat,
        label: CATEGORY_LABELS[cat],
        exercises: otherCategories.filter((ex) => ex.category === cat),
      }))
      .filter((group) => group.exercises.length > 0)
  }, [currentEx.category, otherCategories])

  const filteredCategoryGroups = useMemo(() => {
    const ordered: ExerciseCategory[] = [
      currentEx.category,
      ...CATEGORY_ORDER.filter((cat) => cat !== currentEx.category),
    ]
    return ordered
      .map((cat) => ({
        category: cat,
        label: CATEGORY_LABELS[cat],
        exercises: filteredCandidates.filter((ex) => ex.category === cat),
      }))
      .filter((group) => group.exercises.length > 0)
  }, [currentEx.category, filteredCandidates])

  const isSundayPullSlot =
    dayOfWeek === 0 && (slot === 'B' || currentEx.category === 'upper-pull')
  const isMondayArmsShoulders =
    dayOfWeek === 1 && currentEx.category === 'arms-shoulders'

  const sundayQuickOptions = useMemo(
    () =>
      (
        [
          { id: 'chin-ups', label: 'Chin-Ups' },
          { id: 'pull-ups', label: 'Pull-Ups' },
        ] as const
      ).filter((opt) => opt.id !== pairedExerciseId),
    [pairedExerciseId],
  )

  const mondayQuickOptions = useMemo(() => {
    const raw = [
      pairedEx.equipment === 'bowflex-2080'
        ? { id: 'dip-bar-dips', label: 'Dip Bar Dips' }
        : { id: 'barbell-skullcrushers', label: 'BB Skullcrushers' },
      pairedEx.equipment === 'bowflex-840'
        ? { id: 'dip-bar-dips', label: 'Dip Bar Dips' }
        : { id: 'overhead-kb-tricep-extension', label: 'OH KB Triceps' },
    ]
    return raw.filter(
      (opt, idx, arr) =>
        opt.id !== pairedExerciseId &&
        arr.findIndex((item) => item.id === opt.id) === idx,
    )
  }, [pairedEx.equipment, pairedExerciseId])

  const renderExerciseOption = (ex: ExerciseDefinition) => {
    const isCurrent = ex.id === currentExerciseId
    const hasConflict = hasBowflexDialConflict(ex, pairedEx)
    const showPoster = hasDemoVideo(ex)
    const isStudioNew = !ex.isCustom && STUDIO_EXPANSION_EXERCISE_IDS.has(ex.id)
    const showSecondaryBodyweight =
      ex.kidSafe && !ex.isCustom && ex.equipment !== 'bodyweight'
    const hasSetupBadges = Boolean(
      ex.benchRequirement || ex.singleDumbbell || ex.perLegSet,
    )

    return (
      <div
        key={ex.id}
        className={`w-full rounded-[16px] border p-3 text-left transition ${
          isCurrent
            ? 'border-[#FF9F0A]/60 bg-[#FF9F0A]/12'
            : hasConflict
              ? 'border-[#FF9F0A]/35 bg-[#1C1C1E]'
              : 'border-white/[0.08] bg-[#1C1C1E]'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          {showPoster && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                setPreviewExercise(ex)
              }}
              aria-label={`Preview ${ex.name} form guide`}
              className="group relative mt-0.5 aspect-video w-[84px] shrink-0 overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#111113] transition active:scale-95"
            >
              <img
                src={getDemoPosterUrl(ex.id)}
                alt=""
                width={640}
                height={360}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition group-hover:bg-black/40">
                <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-black/65 text-white shadow-sm backdrop-blur-sm">
                  <Play className="ml-0.5 h-2.5 w-2.5 fill-current" />
                </span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelect(ex.id)}
            className="min-w-0 flex-1 text-left"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
              <span className="text-[#8E8E93]">
                {EQUIPMENT_SHORT_LABELS[ex.equipment]}
              </span>
              {isStudioNew && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FF9F0A]/22 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-[#FF9F0A] uppercase">
                  <Sparkles className="h-2.5 w-2.5" />
                  NEW
                </span>
              )}
              {ex.isCustom && (
                <span className="rounded-full bg-[#BF5AF2]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#BF5AF2]">
                  Custom
                </span>
              )}
              {showSecondaryBodyweight && (
                <span className="text-[#64D2FF]">· Bodyweight</span>
              )}
              {!hasConflict && isBowflexEquipment(ex.equipment) && dayKind === 'core' && (
                <span className="text-[#30D158]">· Zero Re-Dial</span>
              )}
            </div>
            <div className="mt-0.5 text-[14px] font-semibold leading-snug text-white">
              {ex.name}
            </div>
            <div className="mt-0.5 line-clamp-1 text-[11px] text-[#8E8E93]">
              {ex.cues.slice(0, 2).join(' · ')}
            </div>

            {hasSetupBadges && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {ex.benchRequirement && (
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[#EBEBF5]/80">
                    {BENCH_BADGE_LABELS[ex.benchRequirement]}
                  </span>
                )}
                {ex.singleDumbbell && (
                  <span className="rounded-full border border-[#64D2FF]/25 bg-[#64D2FF]/12 px-2 py-0.5 text-[10px] font-semibold text-[#64D2FF]">
                    Single DB
                  </span>
                )}
                {ex.perLegSet && (
                  <span className="rounded-full border border-[#BF5AF2]/25 bg-[#BF5AF2]/12 px-2 py-0.5 text-[10px] font-semibold text-[#D896FF]">
                    Per-Leg
                  </span>
                )}
              </div>
            )}
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {ex.isCustom && (
              <button
                type="button"
                onClick={() => setEditingCustom(ex)}
                aria-label={`Edit ${ex.name}`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] transition active:bg-[#3A3A3C] active:text-white"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {isCurrent && (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF9F0A] text-black">
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              </span>
            )}
          </div>
        </div>

        {hasConflict && (
          <div className="mt-2.5 flex items-start gap-2 rounded-[12px] bg-[#FF9F0A]/12 px-2.5 py-2 text-[11px] text-[#FF9F0A]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Dial conflict with {pairedEx.shortName} (
              {EQUIPMENT_SHORT_LABELS[pairedEx.equipment]}) — requires mid-workout
              re-dialing.
            </span>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Swap Exercise ${slot}`}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md md:items-center md:p-4"
      >
        <div
          onClick={(event) => event.stopPropagation()}
          className="animate-sheet-up flex max-h-[88vh] w-full max-w-[500px] flex-col overflow-hidden rounded-t-[28px] border border-white/[0.1] bg-[#141416] shadow-2xl md:max-w-2xl md:rounded-[28px]"
        >
          {/* iOS Drag Handle */}
          <div className="flex justify-center pt-2.5 md:hidden">
            <div className="h-1 w-10 rounded-full bg-white/20" />
          </div>

          {/* Sheet Header */}
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
            <div className="min-w-0 pr-2">
              <h2 className="font-display text-[17px] font-semibold text-white">
                Swap Exercise {slot}
              </h2>
              <p className="truncate text-[12px] text-[#8E8E93]">
                Paired with {pairedEx.shortName} (
                {EQUIPMENT_SHORT_LABELS[pairedEx.equipment]}) · Bilateral only
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close swap modal"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] transition active:bg-[#3A3A3C] active:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Sticky Search & Quick Filter Chips Bar */}
          <div className="space-y-2.5 border-b border-white/[0.08] bg-[#141416]/95 px-4 py-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8E8E93]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${allExercises.length} exercises…`}
                aria-label="Search exercises"
                className="w-full rounded-[12px] bg-[#1C1C1E] py-2.5 pr-9 pl-9 text-[14px] text-white placeholder-[#8E8E93] outline-none ring-1 ring-white/[0.08] focus:ring-[#FF9F0A]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] active:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4">
              {filterChips.map((chip) => {
                const active = activeFilter === chip.id
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveFilter(chip.id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
                      active
                        ? chip.accent === 'green'
                          ? 'bg-[#30D158] text-black'
                          : chip.accent === 'amber'
                            ? 'bg-[#FF9F0A] text-black'
                            : 'bg-white text-black'
                        : chip.accent === 'amber'
                          ? 'border border-[#FF9F0A]/30 bg-[#FF9F0A]/12 text-[#FF9F0A] active:bg-[#FF9F0A]/22'
                          : chip.accent === 'green'
                            ? 'border border-[#30D158]/25 bg-[#30D158]/10 text-[#30D158] active:bg-[#30D158]/20'
                            : 'bg-[#1C1C1E] text-[#EBEBF5]/80 ring-1 ring-white/[0.08] active:bg-[#2C2C2E]'
                    }`}
                  >
                    {chip.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {!isFiltering && isSundayPullSlot && sundayQuickOptions.length > 0 && (
              <div className="rounded-[18px] bg-[#30D158]/12 p-3.5">
                <div className="text-[12px] font-semibold text-[#30D158]">
                  Sunday Quick Swap · Flat Bench or Skipping Tuesday
                </div>
                <p className="mt-1 text-[12px] text-[#EBEBF5]/80">
                  Swap directly to{' '}
                  {sundayQuickOptions.map((o) => o.label).join(' or ')} for zero dial
                  conflict with {pairedEx.shortName}.
                </p>
                <div
                  className={`mt-2.5 grid gap-2 ${
                    sundayQuickOptions.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                  }`}
                >
                  {sundayQuickOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelect(opt.id)}
                      className={`min-h-11 rounded-[12px] px-3 text-[13px] font-semibold transition active:bg-[#30D158]/30 ${
                        currentExerciseId === opt.id
                          ? 'bg-[#30D158]/30 text-[#30D158] ring-1 ring-[#30D158]/60'
                          : 'bg-[#30D158]/20 text-[#30D158]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!isFiltering &&
              isMondayArmsShoulders &&
              mondayQuickOptions.length > 0 && (
                <div className="rounded-[18px] bg-[#0A84FF]/12 p-3.5">
                  <div className="text-[12px] font-semibold text-[#64D2FF]">
                    Want More Triceps Today?
                  </div>
                  <p className="mt-1 text-[12px] text-[#EBEBF5]/80">
                    {pairedEx.equipment === 'bowflex-2080'
                      ? `Pair ${pairedEx.shortName} with ${mondayQuickOptions
                          .map((o) => o.label)
                          .join(' or ')} for zero dial conflict.`
                      : `Swap directly into ${mondayQuickOptions
                          .map((o) => o.label)
                          .join(' or ')} — zero dial conflict with ${pairedEx.shortName} (${
                          EQUIPMENT_SHORT_LABELS[pairedEx.equipment]
                        }).`}
                  </p>
                  <div
                    className={`mt-2.5 grid gap-2 ${
                      mondayQuickOptions.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {mondayQuickOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSelect(opt.id)}
                        className={`min-h-11 rounded-[12px] px-3 text-[12px] font-semibold transition active:bg-[#0A84FF]/30 ${
                          currentExerciseId === opt.id
                            ? 'bg-[#0A84FF]/30 text-[#64D2FF] ring-1 ring-[#64D2FF]/60'
                            : 'bg-[#0A84FF]/20 text-[#64D2FF]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {isFiltering ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[12px] font-medium text-[#8E8E93] tabular-nums">
                    {filteredCandidates.length}{' '}
                    {filteredCandidates.length === 1 ? 'exercise' : 'exercises'} found
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingCustom(true)}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#FF9F0A] active:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Custom Exercise</span>
                  </button>
                </div>

                {filteredCategoryGroups.length > 0 ? (
                  filteredCategoryGroups.map((group) => (
                    <div key={group.category}>
                      <div className="mb-2 flex items-center justify-between px-1">
                        <span className="text-[12px] font-semibold text-[#8E8E93]">
                          {group.label}
                        </span>
                        <span className="text-[11px] font-medium text-[#636366] tabular-nums">
                          {group.exercises.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {group.exercises.map(renderExerciseOption)}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-[18px] border border-white/[0.08] bg-[#1C1C1E] px-4 py-7 text-center">
                    <p className="text-[14px] font-semibold text-white">
                      No matching exercises
                    </p>
                    <p className="mt-1 text-[12px] text-[#8E8E93]">
                      Try a different keyword or clear active equipment filters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('')
                        setActiveFilter('all')
                      }}
                      className="mt-3.5 inline-flex h-9 items-center justify-center rounded-full bg-[#2C2C2E] px-4 text-[12px] font-semibold text-[#FF9F0A] transition active:bg-[#3A3A3C]"
                    >
                      Reset Search &amp; Filters
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-[12px] font-medium text-[#8E8E93]">
                      {CATEGORY_LABELS[currentEx.category]}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCreatingCustom(true)}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#FF9F0A] active:opacity-60"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>New Custom Exercise</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {matchingCategory.map(renderExerciseOption)}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowAllCategories((v) => !v)}
                    className="flex min-h-11 w-full items-center justify-center rounded-[12px] bg-[#1C1C1E] px-3 text-[13px] font-semibold text-[#0A84FF] active:bg-[#2C2C2E]"
                  >
                    {showAllCategories
                      ? 'Hide Other Exercises'
                      : `Show All Other Exercises (${otherCategories.length})`}
                  </button>

                  {showAllCategories && (
                    <div className="mt-4 space-y-4">
                      {otherCategoryGroups.map((group) => (
                        <div key={group.category}>
                          <div className="mb-2 flex items-center justify-between px-1">
                            <span className="text-[12px] font-semibold text-[#8E8E93]">
                              {group.label}
                            </span>
                            <span className="text-[11px] font-medium text-[#636366] tabular-nums">
                              {group.exercises.length}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                            {group.exercises.map(renderExerciseOption)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {isCustomized && (
            <div className="border-t border-white/[0.08] px-4 py-3 safe-bottom">
              <button
                type="button"
                onClick={() => {
                  onResetDayDefaults()
                  onClose()
                }}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#1C1C1E] text-[13px] font-semibold text-[#EBEBF5]/85 active:bg-[#2C2C2E]"
              >
                <RotateCcw className="h-4 w-4 text-[#8E8E93]" />
                <span>Reset Day to Default</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {(creatingCustom || editingCustom) && (
        <CustomExerciseModal
          initialExercise={editingCustom}
          defaultCategory={currentEx.category}
          onSave={(saved) => {
            onSaveCustomExercise(saved)
            setCreatingCustom(false)
            setEditingCustom(null)
            if (!editingCustom) {
              onSelect(saved.id)
            }
          }}
          onDelete={(id) => {
            onDeleteCustomExercise(id)
            setEditingCustom(null)
          }}
          onClose={() => {
            setCreatingCustom(false)
            setEditingCustom(null)
          }}
        />
      )}

      {previewExercise && (
        <FormLightboxModal
          exercise={previewExercise}
          onClose={() => setPreviewExercise(null)}
        />
      )}
    </>
  )
}

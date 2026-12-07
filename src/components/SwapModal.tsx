import {
  AlertTriangle,
  Check,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react'
import { useState } from 'react'
import {
  EQUIPMENT_SHORT_LABELS,
  hasBowflexDialConflict,
  isBowflexEquipment,
} from '../data/bowflex'
import { getDemoPosterUrl, hasDemoVideo } from '../data/demoVideos'
import { CATEGORY_LABELS, getAllExercises, getExercise } from '../data/exercises'
import type { DayKind, DayOfWeek, ExerciseDefinition } from '../types'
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
  const currentEx = getExercise(currentExerciseId, customExercises)
  const pairedEx = getExercise(pairedExerciseId, customExercises)
  const [showAllCategories, setShowAllCategories] = useState(false)
  const [creatingCustom, setCreatingCustom] = useState(false)
  const [editingCustom, setEditingCustom] = useState<ExerciseDefinition | null>(null)
  const [previewExercise, setPreviewExercise] = useState<ExerciseDefinition | null>(null)

  const allExercises = getAllExercises(customExercises)
  const candidates = allExercises.filter((ex) => ex.id !== pairedExerciseId)
  const matchingCategory = candidates.filter((ex) => ex.category === currentEx.category)
  const otherCategories = candidates.filter((ex) => ex.category !== currentEx.category)
  const isSundayPullSlot = dayOfWeek === 0 && (slot === 'B' || currentEx.category === 'upper-pull')
  const isMondayArmsShoulders = dayOfWeek === 1 && currentEx.category === 'arms-shoulders'

  const renderExerciseOption = (ex: ExerciseDefinition) => {
    const isCurrent = ex.id === currentExerciseId
    const hasConflict = hasBowflexDialConflict(ex, pairedEx)
    const showPoster = hasDemoVideo(ex)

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
              className="group relative mt-0.5 w-[84px] shrink-0 aspect-video overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#111113] transition active:scale-95"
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
              {ex.isCustom && (
                <span className="rounded-full bg-[#BF5AF2]/20 px-1.5 py-0.2 text-[10px] font-semibold text-[#BF5AF2]">
                  Custom
                </span>
              )}
              {ex.kidSafe && !ex.isCustom && (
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
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {ex.isCustom && (
              <button
                type="button"
                onClick={() => setEditingCustom(ex)}
                aria-label={`Edit ${ex.name}`}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] active:text-white"
              >
                <Pencil className="h-3.5 w-3.5" />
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
              Dial conflict with {pairedEx.shortName} ({EQUIPMENT_SHORT_LABELS[pairedEx.equipment]}) — requires mid-workout re-dialing.
            </span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md md:items-center md:p-4">
      <div className="animate-sheet-up flex max-h-[88vh] w-full max-w-[500px] flex-col rounded-t-[28px] border border-white/[0.1] bg-[#141416] shadow-2xl md:max-w-2xl md:rounded-[28px]">
        {/* iOS Drag Handle */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-white">
              Swap Exercise {slot}
            </h2>
            <p className="text-[12px] text-[#8E8E93]">
              Paired with {pairedEx.shortName} ({EQUIPMENT_SHORT_LABELS[pairedEx.equipment]}) · Bilateral only
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close swap modal"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] active:bg-[#3A3A3C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {isSundayPullSlot && (
            <div className="rounded-[18px] bg-[#30D158]/12 p-3.5">
              <div className="text-[12px] font-semibold text-[#30D158]">
                Sunday Quick Swap · Flat Bench or Skipping Tuesday
              </div>
              <p className="mt-1 text-[12px] text-[#EBEBF5]/80">
                Swap directly to Chin-Ups or Pull-Ups for zero dial conflict with Barbell OHP.
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelect('chin-ups')}
                  className="min-h-11 rounded-[12px] bg-[#30D158]/20 px-3 text-[13px] font-semibold text-[#30D158] active:bg-[#30D158]/30"
                >
                  Chin-Ups
                </button>
                <button
                  type="button"
                  onClick={() => onSelect('pull-ups')}
                  className="min-h-11 rounded-[12px] bg-[#30D158]/20 px-3 text-[13px] font-semibold text-[#30D158] active:bg-[#30D158]/30"
                >
                  Pull-Ups
                </button>
              </div>
            </div>
          )}

          {isMondayArmsShoulders && (
            <div className="rounded-[18px] bg-[#0A84FF]/12 p-3.5">
              <div className="text-[12px] font-semibold text-[#64D2FF]">
                Want More Triceps Today?
              </div>
              <p className="mt-1 text-[12px] text-[#EBEBF5]/80">
                {pairedEx.equipment === 'bowflex-2080'
                  ? 'Pair Barbell work with Overhead KB Tricep Extension (840 KB) or Dip Bar Dips for zero dial conflict.'
                  : 'Swap directly into Barbell Skullcrushers (2080 Barbell) or Overhead KB Tricep Extension (840 KB) — zero dial conflict with your DBs.'}
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSelect(
                      pairedEx.equipment === 'bowflex-2080'
                        ? 'dip-bar-dips'
                        : 'barbell-skullcrushers',
                    )
                  }
                  className="min-h-11 rounded-[12px] bg-[#0A84FF]/20 px-3 text-[12px] font-semibold text-[#64D2FF] active:bg-[#0A84FF]/30"
                >
                  {pairedEx.equipment === 'bowflex-2080'
                    ? 'Dip Bar Dips'
                    : 'BB Skullcrushers'}
                </button>
                <button
                  type="button"
                  onClick={() => onSelect('overhead-kb-tricep-extension')}
                  className="min-h-11 rounded-[12px] bg-[#0A84FF]/20 px-3 text-[12px] font-semibold text-[#64D2FF] active:bg-[#0A84FF]/30"
                >
                  OH KB Triceps
                </button>
              </div>
            </div>
          )}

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
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                {otherCategories.map(renderExerciseOption)}
              </div>
            )}
          </div>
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
    </div>
  )
}

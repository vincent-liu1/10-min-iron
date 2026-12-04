import {
  AlertTriangle,
  Check,
  Info,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useState } from 'react'
import {
  EQUIPMENT_SHORT_LABELS,
  hasBowflexDialConflict,
  isBowflexEquipment,
} from '../data/bowflex'
import { CATEGORY_LABELS, EXERCISES, getExercise } from '../data/exercises'
import type { DayKind, DayOfWeek, ExerciseDefinition } from '../types'

interface SwapModalProps {
  dayOfWeek: DayOfWeek
  dayKind: DayKind
  slot: 'A' | 'B'
  currentExerciseId: string
  pairedExerciseId: string
  isCustomized: boolean
  onSelect: (exerciseId: string) => void
  onResetDayDefaults: () => void
  onClose: () => void
}

export function SwapModal({
  dayOfWeek,
  dayKind,
  slot,
  currentExerciseId,
  pairedExerciseId,
  isCustomized,
  onSelect,
  onResetDayDefaults,
  onClose,
}: SwapModalProps) {
  const currentEx = getExercise(currentExerciseId)
  const pairedEx = getExercise(pairedExerciseId)
  const [showAllCategories, setShowAllCategories] = useState(false)

  // Strictly bilateral library; filter out the paired exercise so A and B aren't identical
  const candidates = EXERCISES.filter((ex) => ex.id !== pairedExerciseId)

  const matchingCategory = candidates.filter((ex) => ex.category === currentEx.category)
  const otherCategories = candidates.filter((ex) => ex.category !== currentEx.category)

  const isSundayPullSlot = dayOfWeek === 0 && (slot === 'B' || currentEx.category === 'upper-pull')

  const renderExerciseOption = (ex: ExerciseDefinition) => {
    const isCurrent = ex.id === currentExerciseId
    const hasConflict = hasBowflexDialConflict(ex, pairedEx)
    const looseWeightOnOptional = dayKind === 'optional' && !ex.kidSafe

    return (
      <button
        key={ex.id}
        type="button"
        onClick={() => onSelect(ex.id)}
        className={`w-full rounded-2xl border p-3.5 text-left transition active:scale-[0.99] ${
          isCurrent
            ? 'border-amber-400 bg-amber-500/15'
            : hasConflict
              ? 'border-amber-500/40 bg-amber-500/5 hover:border-amber-400/70'
              : 'border-zinc-800 bg-zinc-900/90 hover:border-zinc-700'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-zinc-300">
                {EQUIPMENT_SHORT_LABELS[ex.equipment]}
              </span>
              {ex.kidSafe && (
                <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                  <ShieldCheck className="h-3 w-3" /> Kid-Safe
                </span>
              )}
              {!hasConflict && isBowflexEquipment(ex.equipment) && dayKind === 'core' && (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  Zero Re-Dial
                </span>
              )}
            </div>
            <div className="mt-1 font-extrabold text-zinc-100">{ex.name}</div>
            <div className="mt-0.5 text-xs text-zinc-400">
              {ex.cues.slice(0, 2).join(' • ')}
            </div>
          </div>

          {isCurrent && (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 text-zinc-950">
              <Check className="h-4 w-4 stroke-[3]" />
            </span>
          )}
        </div>

        {hasConflict && (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>Bowflex Dial Conflict:</strong> Paired exercise ({pairedEx.shortName}) also uses{' '}
              <strong>{EQUIPMENT_SHORT_LABELS[pairedEx.equipment]}</strong>. Picking this requires mid-workout re-dialing.
            </span>
          </div>
        )}

        {looseWeightOnOptional && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-zinc-700 bg-zinc-950/70 px-2.5 py-1.5 text-xs text-zinc-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span>Uses loose weights — consider a Kid-Safe option on Optional days.</span>
          </div>
        )}
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm md:items-center md:p-4">
      <div className="animate-sheet-up flex max-h-[88vh] w-full max-w-[500px] flex-col rounded-t-3xl border border-zinc-800 bg-zinc-950 shadow-2xl md:max-w-2xl md:rounded-3xl">
        {/* iOS Sheet Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1.5 w-11 rounded-full bg-zinc-700/90" />
        </div>

        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3.5">
          <div>
            <h2 className="text-base font-black text-zinc-50">
              Swap Exercise {slot}
            </h2>
            <p className="text-xs text-zinc-400">
              Paired with {pairedEx.shortName} ({EQUIPMENT_SHORT_LABELS[pairedEx.equipment]}) • Bilateral only
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close swap modal"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* Sunday Quick Swap Note for Chin-Ups / Pull-Ups */}
          {isSundayPullSlot && (
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Sunday Tip • Flat Bench or Skipping Tuesday?
              </div>
              <p className="mt-1 text-xs text-emerald-100/90">
                If your bench is flat-only or you might miss Tuesday calisthenics, swap right into{' '}
                <strong>Chin-Ups</strong> or <strong>Pull-Ups</strong> — zero Bowflex dial conflict with Barbell OHP.
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelect('chin-ups')}
                  className="min-h-12 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 text-xs font-extrabold text-emerald-100 transition active:scale-95 hover:bg-emerald-500/30"
                >
                  Use Chin-Ups
                </button>
                <button
                  type="button"
                  onClick={() => onSelect('pull-ups')}
                  className="min-h-12 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 text-xs font-extrabold text-emerald-100 transition active:scale-95 hover:bg-emerald-500/30"
                >
                  Use Pull-Ups
                </button>
              </div>
            </div>
          )}

          {/* Primary Compatible Group */}
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
              {CATEGORY_LABELS[currentEx.category]} Alternatives
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {matchingCategory.map(renderExerciseOption)}
            </div>
          </div>

          {/* Toggle other categories */}
          <div>
            <button
              type="button"
              onClick={() => setShowAllCategories((v) => !v)}
              className="flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs font-bold text-zinc-300 transition hover:bg-zinc-800"
            >
              {showAllCategories
                ? 'Hide Other Movement Patterns'
                : `Show All Other Exercises (${otherCategories.length})`}
            </button>

            {showAllCategories && (
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                {otherCategories.map(renderExerciseOption)}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        {isCustomized && (
          <div className="border-t border-zinc-800 px-4 py-3 safe-bottom">
            <button
              type="button"
              onClick={() => {
                onResetDayDefaults()
                onClose()
              }}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-bold text-zinc-300 transition active:scale-95 hover:bg-zinc-800"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset Today&apos;s Exercises to Default</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

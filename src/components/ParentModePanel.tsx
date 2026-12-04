import { CheckCircle2, RotateCcw, Save, ShieldCheck } from 'lucide-react'
import type { ExerciseDefinition } from '../types'
import { playTapTick, unlockAudio } from '../utils/audio'

interface ParentModePanelProps {
  exercises: ExerciseDefinition[]
  counts: Record<string, number>
  targets: Record<string, number>
  muted: boolean
  onAdjust: (exerciseId: string, delta: number) => void
  onResetDraft: () => void
  onSaveSession: () => void
}

export function ParentModePanel({
  exercises,
  counts,
  targets,
  muted,
  onAdjust,
  onResetDraft,
  onSaveSession,
}: ParentModePanelProps) {
  const totalLogged = exercises.reduce((acc, ex) => acc + (counts[ex.id] ?? 0), 0)

  const handleTap = (exerciseId: string, delta: number) => {
    unlockAudio()
    navigator.vibrate?.(12)
    playTapTick(muted)
    onAdjust(exerciseId, delta)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-sky-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-sky-400" />
          <span>
            <strong className="text-sky-100">Parent Mode:</strong> No ticking clock. Every tap saves instantly so you can chip away all day.
          </span>
        </div>
      </div>

      {exercises.map((ex) => {
        const count = counts[ex.id] ?? 0
        const isSeconds = ex.trackingUnit === 'seconds'
        const target = targets[ex.id] ?? (isSeconds ? 90 : 30)
        const pct = Math.min(100, Math.round((count / target) * 100))
        const hitGoal = count >= target
        const increments = isSeconds ? [15, 30, 60] : [1, 3, 5, 10]
        const undoStep = isSeconds ? -15 : -1

        return (
          <div
            key={ex.id}
            className={`rounded-2xl border p-4 transition ${
              hitGoal
                ? 'border-emerald-500/45 bg-emerald-500/10'
                : 'border-zinc-800 bg-zinc-900/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-base font-extrabold text-zinc-50">{ex.name}</h4>
                <p className="text-xs text-zinc-400">
                  Daily Target: {target}
                  {isSeconds ? 's' : ' reps'}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <div
                  className={`text-2xl font-black ${
                    hitGoal ? 'text-emerald-400' : 'text-sky-300'
                  }`}
                >
                  {count}
                  <span className="text-sm font-bold text-zinc-400">
                    /{target}
                    {isSeconds ? 's' : ''}
                  </span>
                </div>
                {hitGoal && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> Target Hit!
                  </span>
                )}
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  hitGoal
                    ? 'bg-gradient-to-r from-emerald-500 to-emerald-400'
                    : 'bg-gradient-to-r from-sky-500 to-indigo-400'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            {/* Big Thumb-Friendly Tactile 3D Quick-Tap Buttons */}
            <div
              className={`mt-3 grid gap-2 ${
                isSeconds ? 'grid-cols-4' : 'grid-cols-5'
              }`}
            >
              <button
                type="button"
                disabled={count <= 0}
                onClick={() => handleTap(ex.id, undoStep)}
                className="btn-duo-surface flex min-h-12 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 text-sm font-black text-zinc-400 disabled:opacity-30 hover:text-zinc-200"
              >
                {undoStep}
                {isSeconds ? 's' : ''}
              </button>
              {increments.map((inc) => (
                <button
                  key={inc}
                  type="button"
                  onClick={() => handleTap(ex.id, inc)}
                  className="btn-duo-sky flex min-h-12 items-center justify-center rounded-xl text-sm font-black"
                >
                  +{inc}
                  {isSeconds ? 's' : ''}
                </button>
              ))}
            </div>
          </div>
        )
      })}

      {/* Actions */}
      <div className="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          disabled={totalLogged === 0}
          onClick={onResetDraft}
          className="btn-duo-surface flex h-14 items-center justify-center gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900 px-4 text-xs font-extrabold text-zinc-400 disabled:opacity-30 hover:text-zinc-200"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Clear</span>
        </button>

        <button
          type="button"
          disabled={totalLogged === 0}
          onClick={onSaveSession}
          className="btn-duo-emerald flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-base font-black disabled:opacity-40"
        >
          <Save className="h-5 w-5" />
          <span>Log Bonus Session</span>
        </button>
      </div>
    </div>
  )
}

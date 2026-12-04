import { CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react'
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
    playTapTick(muted)
    onAdjust(exerciseId, delta)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5 rounded-[16px] bg-[#0A84FF]/12 px-3.5 py-2.5 text-[12px] text-[#64D2FF]">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        <span>
          <strong className="font-semibold text-white">Parent Mode:</strong> No ticking clock. Every tap saves instantly so you can chip away all day.
        </span>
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
          <div key={ex.id} className="ios-card p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-[17px] font-semibold text-white">
                  {ex.name}
                </h4>
                <p className="text-[12px] text-[#8E8E93]">
                  Daily Goal · {target}
                  {isSeconds ? 's' : ' reps'}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <div
                  className={`font-rounded text-[24px] font-bold leading-none ${
                    hitGoal ? 'text-[#30D158]' : 'text-white'
                  }`}
                >
                  {count}
                  <span className="text-[14px] font-semibold text-[#8E8E93]">
                    /{target}
                    {isSeconds ? 's' : ''}
                  </span>
                </div>
                {hitGoal && (
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#30D158]">
                    <CheckCircle2 className="h-3 w-3" /> Goal Complete
                  </span>
                )}
              </div>
            </div>

            {/* Clean Apple Health Progress Bar */}
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#2C2C2E]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  hitGoal ? 'bg-[#30D158]' : 'bg-[#0A84FF]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            {/* Clean Apple Quick-Tap Buttons */}
            <div
              className={`mt-3.5 grid gap-2 ${
                isSeconds ? 'grid-cols-4' : 'grid-cols-5'
              }`}
            >
              <button
                type="button"
                disabled={count <= 0}
                onClick={() => handleTap(ex.id, undoStep)}
                className="flex min-h-12 items-center justify-center rounded-[12px] bg-[#2C2C2E] text-[14px] font-semibold text-[#8E8E93] transition active:bg-[#3A3A3C] disabled:opacity-30"
              >
                {undoStep}
                {isSeconds ? 's' : ''}
              </button>
              {increments.map((inc) => (
                <button
                  key={inc}
                  type="button"
                  onClick={() => handleTap(ex.id, inc)}
                  className="flex min-h-12 items-center justify-center rounded-[12px] bg-[#0A84FF]/18 text-[14px] font-semibold text-[#64D2FF] transition active:bg-[#0A84FF]/30"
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
          className="flex h-[52px] items-center justify-center gap-1.5 rounded-[16px] bg-[#1C1C1E] px-4 text-[13px] font-semibold text-[#8E8E93] transition active:bg-[#2C2C2E] disabled:opacity-30"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Clear</span>
        </button>

        <button
          type="button"
          disabled={totalLogged === 0}
          onClick={onSaveSession}
          className="flex h-[52px] flex-1 items-center justify-center rounded-[16px] bg-[#0A84FF] px-5 text-[16px] font-semibold text-white transition active:opacity-75 disabled:opacity-35"
        >
          Log Bonus Session
        </button>
      </div>
    </div>
  )
}

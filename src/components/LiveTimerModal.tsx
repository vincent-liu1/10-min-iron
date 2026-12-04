import {
  Check,
  FastForward,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDialWeight, isBowflexEquipment } from '../data/bowflex'
import { formatDuration } from '../data/schedule'
import { useWakeLock } from '../hooks/useWakeLock'
import type {
  DayKind,
  DayOfWeek,
  ExerciseDefinition,
  ExerciseSessionSummary,
  StrengthFormat,
  WorkoutSession,
} from '../types'
import {
  playCompletionFanfare,
  playCountdownBeep,
  playRestComplete,
  playTapTick,
  playTransitionChime,
  unlockAudio,
} from '../utils/audio'

interface LiveTimerModalProps {
  dayOfWeek: DayOfWeek
  dayTitle: string
  dayKind: DayKind
  dateKey: string
  exerciseA: ExerciseDefinition
  exerciseB: ExerciseDefinition
  weightA?: number
  weightB?: number
  format: StrengthFormat
  durationMinutes: 5 | 10
  includeRampUp: boolean
  restTimerSeconds: number
  muted: boolean
  onToggleMute: () => void
  onComplete: (session: WorkoutSession) => void
  onCancel: () => void
}

type Phase = 'ramp-up' | 'work' | 'finished'

interface LoggedEntry {
  id: string
  slot: 'A' | 'B'
  value: number
}

function getQuickPicks(ex: ExerciseDefinition): number[] {
  if (ex.trackingUnit === 'seconds') return [20, 30, 45, 60]
  if (ex.id === 'kettlebell-swings') return [10, 12, 15, 20]
  if (ex.equipment === 'bodyweight') return [10, 12, 15, 20]
  if (ex.equipment === 'pullup-bar' || ex.equipment === 'dip-bar') return [4, 6, 8, 10]
  return [6, 8, 10, 12]
}

export function LiveTimerModal({
  dayOfWeek,
  dayTitle,
  dayKind,
  dateKey,
  exerciseA,
  exerciseB,
  weightA,
  weightB,
  format,
  durationMinutes,
  includeRampUp,
  restTimerSeconds,
  muted,
  onToggleMute,
  onComplete,
  onCancel,
}: LiveTimerModalProps) {
  const rampUpTotal = includeRampUp ? 120 : 0
  const workTotal = includeRampUp ? (durationMinutes - 2) * 60 : durationMinutes * 60

  const [phase, setPhase] = useState<Phase>(includeRampUp ? 'ramp-up' : 'work')
  const [phaseRemainingMs, setPhaseRemainingMs] = useState<number>(
    (includeRampUp ? rampUpTotal : workTotal) * 1000,
  )
  const [isRunning, setIsRunning] = useState<boolean>(true)
  const [totalElapsedSec, setTotalElapsedSec] = useState<number>(0)

  // Density rest timer state
  const [restRemainingMs, setRestRemainingMs] = useState<number>(0)
  const [manualSlot, setManualSlot] = useState<'A' | 'B'>('A')

  // Live logged sets
  const [loggedEntries, setLoggedEntries] = useState<LoggedEntry[]>([])
  const [repInputBySlot, setRepInputBySlot] = useState<{ A: number; B: number }>({
    A: exerciseA.defaultRepsPerSet,
    B: exerciseB.defaultRepsPerSet,
  })
  const [confirmExit, setConfirmExit] = useState(false)

  const lastTickRef = useRef<number>(0)
  const lastCueRef = useRef<string>('')
  const lastEmomMinRef = useRef<number>(0)
  const lastRestCueRef = useRef<string>('')
  const mutedRef = useRef<boolean>(muted)
  const completedOnceRef = useRef<boolean>(false)

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  // Keep screen awake during active timer
  const { isLocked } = useWakeLock(isRunning && phase !== 'finished')

  // Core timestamp-accurate timer loop
  useEffect(() => {
    if (!isRunning || phase === 'finished') return
    lastTickRef.current = Date.now()

    const id = window.setInterval(() => {
      const now = Date.now()
      const delta = now - lastTickRef.current
      lastTickRef.current = now

      setTotalElapsedSec((prev) => prev + delta / 1000)

      setPhaseRemainingMs((prev) => {
        const next = Math.max(0, prev - delta)
        const secLeft = Math.ceil(next / 1000)

        if (phase === 'ramp-up') {
          if (secLeft >= 1 && secLeft <= 3) {
            const cueKey = `ramp-${secLeft}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
          if (next === 0) {
            const cueKey = 'ramp-done'
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playTransitionChime(mutedRef.current)
            }
            setPhase('work')
            return workTotal * 1000
          }
          return next
        }

        // phase === 'work'
        if (format === 'emom') {
          const totalWorkSec = workTotal
          const elapsedWorkSec = Math.max(0, totalWorkSec - next / 1000)
          const currentMinIdx = Math.min(
            Math.floor(totalWorkSec / 60) - 1,
            Math.floor(elapsedWorkSec / 60),
          )
          const secInMinuteRemaining = Math.ceil(
            (currentMinIdx + 1) * 60 - elapsedWorkSec,
          )

          if (currentMinIdx > lastEmomMinRef.current) {
            lastEmomMinRef.current = currentMinIdx
            playTransitionChime(mutedRef.current)
          } else if (secInMinuteRemaining >= 1 && secInMinuteRemaining <= 3 && next > 0) {
            const cueKey = `emom-${currentMinIdx}-${secInMinuteRemaining}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
        } else {
          // Density mode final 3-2-1 countdown
          if (secLeft >= 1 && secLeft <= 3) {
            const cueKey = `density-end-${secLeft}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
        }

        if (next === 0) {
          const cueKey = 'work-done'
          if (lastCueRef.current !== cueKey) {
            lastCueRef.current = cueKey
            playCompletionFanfare(mutedRef.current)
          }
          setPhase('finished')
          setIsRunning(false)
        }
        return next
      })

      // Update Density rest timer alongside main clock
      setRestRemainingMs((prevRest) => {
        if (prevRest <= 0) return 0
        const nextRest = Math.max(0, prevRest - delta)
        const restSec = Math.ceil(nextRest / 1000)
        if (restSec >= 1 && restSec <= 3) {
          const cueKey = `rest-${restSec}`
          if (lastRestCueRef.current !== cueKey) {
            lastRestCueRef.current = cueKey
            playCountdownBeep(mutedRef.current)
          }
        }
        if (nextRest === 0 && prevRest > 0) {
          const cueKey = `rest-done-${Math.floor(now / 1000)}`
          if (lastRestCueRef.current !== cueKey) {
            lastRestCueRef.current = cueKey
            playRestComplete(mutedRef.current)
          }
        }
        return nextRest
      })
    }, 100)

    return () => window.clearInterval(id)
  }, [isRunning, phase, workTotal, format])

  const buildSession = (): WorkoutSession => {
    const setsA = loggedEntries.filter((e) => e.slot === 'A').map((e) => e.value)
    const setsB = loggedEntries.filter((e) => e.slot === 'B').map((e) => e.value)

    const exercises: ExerciseSessionSummary[] = [
      {
        exerciseId: exerciseA.id,
        weight: isBowflexEquipment(exerciseA.equipment) ? weightA : undefined,
        sets: setsA,
        totalValue: setsA.reduce((acc, v) => acc + v, 0),
        trackingUnit: exerciseA.trackingUnit,
      },
      {
        exerciseId: exerciseB.id,
        weight: isBowflexEquipment(exerciseB.equipment) ? weightB : undefined,
        sets: setsB,
        totalValue: setsB.reduce((acc, v) => acc + v, 0),
        trackingUnit: exerciseB.trackingUnit,
      },
    ]

    return {
      id: `session-${Date.now()}`,
      dateKey,
      completedAt: Date.now(),
      scheduledDay: dayOfWeek,
      sessionKind: dayKind === 'core' ? 'core' : 'bonus-strength',
      title: dayTitle,
      format,
      durationSeconds: Math.max(1, Math.round(totalElapsedSec)),
      exercises,
    }
  }

  // Automatically emit completed session when timer reaches finished
  useEffect(() => {
    if (phase === 'finished' && !completedOnceRef.current) {
      completedOnceRef.current = true
      onComplete(buildSession())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  // Derived EMOM timing
  const totalWorkMinutes = Math.round(workTotal / 60)
  const workRemainingSec = Math.ceil(phaseRemainingMs / 1000)
  const workElapsedSec = Math.max(0, workTotal - phaseRemainingMs / 1000)
  const emomMinuteIndex = Math.min(
    totalWorkMinutes - 1,
    Math.floor(workElapsedSec / 60),
  )
  const emomMinuteNumber = emomMinuteIndex + 1
  const emomMinuteSecLeft = Math.max(
    0,
    Math.ceil((emomMinuteIndex + 1) * 60 - workElapsedSec),
  )

  const activeSlot: 'A' | 'B' =
    phase === 'work' && format === 'emom'
      ? emomMinuteNumber % 2 === 1
        ? 'A'
        : 'B'
      : manualSlot

  const activeExercise = activeSlot === 'A' ? exerciseA : exerciseB
  const activeWeight = activeSlot === 'A' ? weightA : weightB
  const nextExercise = activeSlot === 'A' ? exerciseB : exerciseA
  const activeInputValue = repInputBySlot[activeSlot]

  const setsA = useMemo(
    () => loggedEntries.filter((e) => e.slot === 'A'),
    [loggedEntries],
  )
  const setsB = useMemo(
    () => loggedEntries.filter((e) => e.slot === 'B'),
    [loggedEntries],
  )

  const handleSkipRampUp = () => {
    unlockAudio()
    playTransitionChime(muted)
    lastCueRef.current = 'ramp-skipped'
    setPhase('work')
    setPhaseRemainingMs(workTotal * 1000)
  }

  const handleLogSet = () => {
    unlockAudio()
    playTapTick(muted)
    setLoggedEntries((prev) => [
      ...prev,
      {
        id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        slot: activeSlot,
        value: activeInputValue,
      },
    ])
    // In Density mode, automatically flip to the paired exercise so alternating is zero-friction
    if (format === 'density' && phase === 'work') {
      setManualSlot((s) => (s === 'A' ? 'B' : 'A'))
    }
  }

  const handleStartRest = () => {
    unlockAudio()
    playTapTick(muted)
    lastRestCueRef.current = ''
    setRestRemainingMs(restTimerSeconds * 1000)
  }

  const handleFinishEarly = () => {
    if (completedOnceRef.current) return
    completedOnceRef.current = true
    unlockAudio()
    playCompletionFanfare(muted)
    setIsRunning(false)
    onComplete(buildSession())
  }

  const isCore = dayKind === 'core'
  const progressPct =
    phase === 'ramp-up'
      ? ((rampUpTotal * 1000 - phaseRemainingMs) / Math.max(1, rampUpTotal * 1000)) * 100
      : ((workTotal * 1000 - phaseRemainingMs) / Math.max(1, workTotal * 1000)) * 100

  const restSecondsLeft = Math.ceil(restRemainingMs / 1000)

  // Circular SVG ring sweeps current minute in EMOM, or active phase in Density/Ramp-Up
  const ringRatio =
    phase === 'work' && format === 'emom'
      ? Math.min(1, Math.max(0, emomMinuteSecLeft / 60))
      : Math.min(1, Math.max(0, 1 - progressPct / 100))
  const ringRadius = 92
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringStrokeDashoffset = ringCircumference * (1 - ringRatio)
  const ringStrokeColor =
    phase === 'ramp-up'
      ? '#38bdf8'
      : phase === 'work' && format === 'emom' && emomMinuteSecLeft <= 3
        ? '#f59e0b'
        : activeSlot === 'A'
          ? isCore
            ? '#fbbf24'
            : '#38bdf8'
          : isCore
            ? '#34d399'
            : '#818cf8'

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950 text-zinc-50">
      {/* Top Bar */}
      <div className="duo-shell safe-x flex items-center justify-between gap-2 border-b border-zinc-800/80 py-2.5 safe-top">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                phase === 'ramp-up'
                  ? 'bg-sky-500/20 text-sky-300'
                  : isCore
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-sky-500/20 text-sky-300'
              }`}
            >
              {phase === 'ramp-up'
                ? 'Phase 1 • Ramp-Up'
                : format === 'emom'
                  ? `EMOM • Min ${emomMinuteNumber}/${totalWorkMinutes}`
                  : 'Alternating Density'}
            </span>
            {isLocked && (
              <span
                title="Screen Wake Lock active"
                className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
              >
                <Sun className="h-2.5 w-2.5" /> Awake
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-sm font-extrabold text-zinc-100">
            {dayTitle}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              onToggleMute()
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className={`flex h-12 w-12 items-center justify-center rounded-xl border active:scale-95 ${
              muted
                ? 'border-zinc-700 bg-zinc-900 text-zinc-400'
                : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            aria-label="Exit workout"
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full bg-zinc-900">
        <div
          className={`h-full transition-all duration-200 ${
            phase === 'ramp-up'
              ? 'bg-sky-400'
              : isCore
                ? 'bg-gradient-to-r from-amber-400 to-emerald-400'
                : 'bg-gradient-to-r from-sky-400 to-indigo-400'
          }`}
          style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
        />
      </div>

      {/* Scrollable Main Area: 1-Col on 466x678 Folded, 2-Pane Gym Console on 890x626 Unfolded */}
      <div className="duo-shell safe-x flex-1 overflow-y-auto py-3 md:flex md:items-center">
        <div className="duo-book-grid w-full md:items-center">
          {/* LEFT PANE: HUGE HIGH-CONTRAST CIRCULAR RING TIMER */}
          <div className="flex flex-col items-center justify-center">
            <div className="duo-timer-ring relative flex items-center justify-center">
              <svg
                className="absolute inset-0 h-full w-full -rotate-90"
                viewBox="0 0 208 208"
                aria-hidden="true"
              >
                <circle
                  cx="104"
                  cy="104"
                  r={ringRadius}
                  fill="none"
                  stroke="#27272a"
                  strokeWidth="12"
                />
                <circle
                  cx="104"
                  cy="104"
                  r={ringRadius}
                  fill="none"
                  stroke={ringStrokeColor}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringStrokeDashoffset}
                  className="transition-[stroke-dashoffset,stroke] duration-150"
                />
              </svg>

              <div className="relative text-center">
                <div
                  className={`text-5xl font-black leading-none tracking-tighter tabular-nums sm:text-6xl ${
                    phase === 'work' && format === 'emom' && emomMinuteSecLeft <= 3
                      ? 'text-amber-400'
                      : phase === 'ramp-up'
                        ? 'text-sky-300'
                        : 'text-zinc-50'
                  }`}
                >
                  {phase === 'work' && format === 'emom'
                    ? formatDuration(emomMinuteSecLeft)
                    : formatDuration(workRemainingSec)}
                </div>
                <div className="mt-1 text-xs font-extrabold uppercase tracking-wider text-zinc-400 tabular-nums">
                  {phase === 'ramp-up'
                    ? 'Ramp-Up'
                    : format === 'emom'
                      ? `Left ${formatDuration(workRemainingSec)}`
                      : 'Work Block'}
                </div>
              </div>
            </div>

            {phase === 'work' && format === 'emom' && (
              <div className="mt-2 rounded-full border border-zinc-800 bg-zinc-900/90 px-3.5 py-1 text-xs font-bold text-zinc-300">
                Next Up: <span className="text-zinc-50">{nextExercise.shortName}</span>
              </div>
            )}

            {phase === 'ramp-up' && (
              <div className="mt-3 w-full space-y-2.5 text-center">
                <p className="text-xs font-semibold text-zinc-400">
                  Confirm Bowflex dials are locked and hit 3–5 light prep reps.
                </p>
                <button
                  type="button"
                  onClick={handleSkipRampUp}
                  className="btn-duo-amber inline-flex min-h-12 items-center gap-2 rounded-2xl px-5 text-sm font-black"
                >
                  <FastForward className="h-4 w-4" />
                  <span>Skip Ramp-Up → Start 8:00 Work</span>
                </button>
              </div>
            )}
          </div>

          {/* RIGHT PANE: ACTIVE EXERCISE + REST TIMER + LIVE SET LOGGER */}
          <div className="space-y-3">
            {/* ACTIVE EXERCISE BANNER */}
        <div
          className={`rounded-2xl border p-4 ${
            phase === 'ramp-up'
              ? 'border-zinc-800 bg-zinc-900/70'
              : activeSlot === 'A'
                ? isCore
                  ? 'border-amber-400/60 bg-amber-500/15'
                  : 'border-sky-400/60 bg-sky-500/15'
                : isCore
                  ? 'border-emerald-400/60 bg-emerald-500/15'
                  : 'border-indigo-400/60 bg-indigo-500/15'
          }`}
        >
          {/* In Density or Ramp-Up, let user tap A / B directly */}
          {(format === 'density' || phase === 'ramp-up') && (
            <div className="mb-3 grid grid-cols-2 gap-2">
              {(['A', 'B'] as const).map((slot) => {
                const ex = slot === 'A' ? exerciseA : exerciseB
                const active = activeSlot === slot
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setManualSlot(slot)}
                    className={`min-h-11 rounded-xl border px-2.5 text-xs font-extrabold transition ${
                      active
                        ? isCore
                          ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                          : 'border-sky-400 bg-sky-500/25 text-sky-100'
                        : 'border-zinc-800 bg-zinc-950/70 text-zinc-400'
                    }`}
                  >
                    {slot}: {ex.shortName}
                  </button>
                )
              })}
            </div>
          )}

          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-zinc-300">
                {phase === 'ramp-up'
                  ? `Up First • Exercise ${activeSlot}`
                  : `Active Now • Exercise ${activeSlot}`}
              </div>
              <h2 className="mt-0.5 text-2xl font-black leading-tight text-zinc-50">
                {activeExercise.name}
              </h2>
            </div>
            {isBowflexEquipment(activeExercise.equipment) && activeWeight !== undefined && (
              <span className="shrink-0 rounded-xl bg-zinc-950/90 px-3 py-1.5 text-sm font-black text-amber-300 tabular-nums">
                {formatDialWeight(activeExercise, activeWeight)}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {activeExercise.cues.map((cue) => (
              <span
                key={cue}
                className="rounded-lg bg-zinc-950/75 px-2.5 py-1 text-xs font-semibold text-zinc-200"
              >
                {cue}
              </span>
            ))}
          </div>
        </div>

        {/* DENSITY ONE-TAP 25s REST TIMER */}
        {phase === 'work' && format === 'density' && (
          <div
            className={`rounded-2xl border p-3 transition ${
              restSecondsLeft > 0
                ? 'border-emerald-400/60 bg-emerald-500/15'
                : 'border-zinc-800 bg-zinc-900/80'
            }`}
          >
            {restSecondsLeft > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Timer className="h-5 w-5 text-emerald-400" />
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      Rest Timer
                    </div>
                    <div className="text-2xl font-black text-emerald-200 tabular-nums">
                      0:{String(restSecondsLeft).padStart(2, '0')}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleStartRest}
                    className="flex h-12 items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-bold text-zinc-200 active:scale-95"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestRemainingMs(0)}
                    className="flex h-12 items-center rounded-xl bg-emerald-400 px-4 text-xs font-black text-zinc-950 active:scale-95"
                  >
                    Go Now
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartRest}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-sm font-black text-emerald-300 transition active:scale-[0.98] hover:bg-emerald-500/20"
              >
                <Timer className="h-4 w-4" />
                <span>Start {restTimerSeconds}s Rest Timer</span>
              </button>
            )}
          </div>
        )}

        {/* QUICK-TAP LIVE SET LOGGER */}
        {phase === 'work' && (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-zinc-400">
                Log Set ({activeExercise.shortName})
              </span>
              <span className="font-semibold text-zinc-400">
                {activeExercise.trackingUnit === 'seconds'
                  ? 'Seconds'
                  : activeExercise.perLegSet
                    ? 'Reps / Leg'
                    : 'Reps'}
              </span>
            </div>

            {/* Quick-pick pills */}
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {getQuickPicks(activeExercise).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    setRepInputBySlot((prev) => ({ ...prev, [activeSlot]: val }))
                  }
                  className={`min-h-11 rounded-xl border text-xs font-extrabold tabular-nums transition active:scale-95 ${
                    activeInputValue === val
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                  }`}
                >
                  {val}
                  {activeExercise.trackingUnit === 'seconds' ? 's' : ''}
                </button>
              ))}
            </div>

            {/* Stepper + Big Log Button */}
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setRepInputBySlot((prev) => ({
                    ...prev,
                    [activeSlot]: Math.max(
                      1,
                      prev[activeSlot] - (activeExercise.trackingUnit === 'seconds' ? 5 : 1),
                    ),
                  }))
                }
                aria-label="Decrease reps"
                className="flex h-13 w-13 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-200 active:scale-95"
              >
                <Minus className="h-5 w-5" />
              </button>

              <div className="w-16 text-center text-2xl font-black text-zinc-50 tabular-nums">
                {activeInputValue}
                {activeExercise.trackingUnit === 'seconds' ? 's' : ''}
              </div>

              <button
                type="button"
                onClick={() =>
                  setRepInputBySlot((prev) => ({
                    ...prev,
                    [activeSlot]:
                      prev[activeSlot] + (activeExercise.trackingUnit === 'seconds' ? 5 : 1),
                  }))
                }
                aria-label="Increase reps"
                className="flex h-13 w-13 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-200 active:scale-95"
              >
                <Plus className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(15)
                  handleLogSet()
                }}
                className="btn-duo-emerald flex h-13 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-black"
              >
                <Check className="h-5 w-5 stroke-[3]" />
                <span>Log Set</span>
              </button>
            </div>

            {/* Logged Set Chips */}
            {(setsA.length > 0 || setsB.length > 0) && (
              <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-2.5 text-xs">
                {(['A', 'B'] as const).map((slot) => {
                  const list = slot === 'A' ? setsA : setsB
                  const ex = slot === 'A' ? exerciseA : exerciseB
                  if (list.length === 0) return null
                  return (
                    <div key={slot} className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-zinc-400">
                        {slot} ({ex.shortName}):
                      </span>
                      {list.map((entry, idx) => (
                        <button
                          key={entry.id}
                          type="button"
                          title="Tap to remove set"
                          onClick={() =>
                            setLoggedEntries((prev) =>
                              prev.filter((item) => item.id !== entry.id),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2 py-0.5 font-bold text-zinc-200 hover:bg-rose-500/20 hover:text-rose-200"
                        >
                          <span>
                            S{idx + 1}: {entry.value}
                            {ex.trackingUnit === 'seconds' ? 's' : ''}
                          </span>
                          <Trash2 className="h-2.5 w-2.5 opacity-60" />
                        </button>
                      ))}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
          </div>
        </div>
      </div>

      {/* Bottom Playback Controls */}
      <div className="border-t border-zinc-800/80 bg-zinc-950/95 py-2.5 safe-bottom">
        <div className="duo-shell safe-x flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              setIsRunning((r) => !r)
            }}
            className={`flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-base font-black transition active:scale-[0.98] ${
              isRunning
                ? 'border border-zinc-700 bg-zinc-900 text-zinc-100'
                : 'bg-amber-400 text-zinc-950'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="h-5 w-5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-5 w-5 fill-current" />
                <span>Resume</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleFinishEarly}
            className="flex h-14 items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-5 text-sm font-black text-emerald-300 transition active:scale-[0.98]"
          >
            <Check className="h-5 w-5" />
            <span>Finish</span>
          </button>
        </div>
      </div>

      {/* Confirm Exit Overlay */}
      {confirmExit && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900 p-5">
            <h3 className="text-lg font-black text-zinc-50">Leave active workout?</h3>
            <p className="mt-1 text-sm text-zinc-400">
              You can save your progress so far or discard this session.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleFinishEarly}
                className="flex min-h-12 items-center justify-center rounded-xl bg-emerald-400 text-sm font-black text-zinc-950"
              >
                Finish &amp; Save Session
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="flex min-h-12 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-sm font-bold text-rose-200"
              >
                Discard Workout
              </button>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="flex min-h-12 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-sm font-bold text-zinc-200"
              >
                Keep Going
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

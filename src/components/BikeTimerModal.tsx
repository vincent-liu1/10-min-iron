import {
  Bike,
  Check,
  Flame,
  Pause,
  Play,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { THURSDAY_ABS_FINISHERS } from '../data/exercises'
import { formatDuration } from '../data/schedule'
import { useWakeLock } from '../hooks/useWakeLock'
import type { AbsFinisherId, BikeMode, DayOfWeek, WorkoutSession } from '../types'
import {
  playCompletionFanfare,
  playCountdownBeep,
  playRecoverCue,
  playSprintCue,
  playTransitionChime,
  unlockAudio,
} from '../utils/audio'

interface BikeSegment {
  id: string
  kind: 'warmup' | 'sprint' | 'recover' | 'cooldown'
  label: string
  cue: string
  durationSec: number
  roundNumber?: number
}

function buildHiitSegments(): BikeSegment[] {
  const segments: BikeSegment[] = [
    {
      id: 'warmup',
      kind: 'warmup',
      label: 'Warm-Up',
      cue: 'Easy cadence • Build warmth in legs',
      durationSec: 120,
    },
  ]

  for (let round = 1; round <= 6; round += 1) {
    segments.push({
      id: `sprint-${round}`,
      kind: 'sprint',
      label: `Sprint ${round} of 6`,
      cue: 'HARD EFFORT • Push resistance & cadence!',
      durationSec: 20,
      roundNumber: round,
    })
    segments.push({
      id: `recover-${round}`,
      kind: 'recover',
      label: `Easy Spin ${round} of 6`,
      cue: 'Dial back & catch breath • Keep legs moving',
      durationSec: 40,
      roundNumber: round,
    })
  }

  segments.push({
    id: 'cooldown',
    kind: 'cooldown',
    label: 'Cool-Down',
    cue: 'Flush legs • Slow nasal breathing',
    durationSec: 120,
  })

  return segments
}

interface BikeTimerModalProps {
  scheduledDay: DayOfWeek
  dateKey: string
  initialMode: BikeMode
  standaloneAbsOnly?: boolean
  defaultAbsFinisher: AbsFinisherId
  muted: boolean
  onToggleMute: () => void
  onComplete: (session: WorkoutSession) => void
  onCancel: () => void
}

type Stage = 'bike' | 'bike-done' | 'abs-finisher' | 'abs-done'

export function BikeTimerModal({
  scheduledDay,
  dateKey,
  initialMode,
  standaloneAbsOnly = false,
  defaultAbsFinisher,
  muted,
  onToggleMute,
  onComplete,
  onCancel,
}: BikeTimerModalProps) {
  const [stage, setStage] = useState<Stage>(standaloneAbsOnly ? 'abs-finisher' : 'bike')
  const [bikeMode] = useState<BikeMode>(initialMode)
  const [selectedFinisher, setSelectedFinisher] =
    useState<AbsFinisherId>(defaultAbsFinisher)

  const segments = useMemo(() => buildHiitSegments(), [])
  const totalBikeSec = 600 // 10:00 exact
  const absTotalSec = 120 // 2:00 exact

  const [elapsedMs, setElapsedMs] = useState<number>(0)
  const [absRemainingMs, setAbsRemainingMs] = useState<number>(absTotalSec * 1000)
  const [bikeCompletedSec, setBikeCompletedSec] = useState<number>(0)
  const [isRunning, setIsRunning] = useState<boolean>(true)
  const [confirmExit, setConfirmExit] = useState<boolean>(false)

  const lastTickRef = useRef<number>(0)
  const lastCueRef = useRef<string>('')
  const lastSegmentRef = useRef<string>('warmup')
  const mutedRef = useRef<boolean>(muted)
  const finishedOnceRef = useRef<boolean>(false)

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  const { isLocked } = useWakeLock(isRunning && stage !== 'bike-done' && stage !== 'abs-done')

  // Helper to locate current HIIT segment from elapsed seconds
  const getCurrentHiitSegment = (elapsedSec: number) => {
    let cursor = 0
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i]
      if (elapsedSec < cursor + seg.durationSec) {
        return {
          index: i,
          segment: seg,
          segElapsed: elapsedSec - cursor,
          segRemaining: cursor + seg.durationSec - elapsedSec,
        }
      }
      cursor += seg.durationSec
    }
    const last = segments[segments.length - 1]
    return {
      index: segments.length - 1,
      segment: last,
      segElapsed: last.durationSec,
      segRemaining: 0,
    }
  }

  // Main timestamp-accurate loop for Bike & 2-Min Abs Finisher
  useEffect(() => {
    if (!isRunning || stage === 'bike-done' || stage === 'abs-done') return
    lastTickRef.current = Date.now()

    const id = window.setInterval(() => {
      const now = Date.now()
      const delta = now - lastTickRef.current
      lastTickRef.current = now

      if (stage === 'bike') {
        setElapsedMs((prev) => {
          const next = Math.min(totalBikeSec * 1000, prev + delta)
          const elapsedSec = next / 1000

          if (bikeMode === 'hiit') {
            const current = getCurrentHiitSegment(elapsedSec)
            const segRemCeil = Math.ceil(current.segRemaining)

            if (lastSegmentRef.current !== current.segment.id) {
              lastSegmentRef.current = current.segment.id
              if (current.segment.kind === 'sprint') {
                playSprintCue(mutedRef.current)
              } else if (
                current.segment.kind === 'recover' ||
                current.segment.kind === 'cooldown'
              ) {
                playRecoverCue(mutedRef.current)
              }
            } else if (segRemCeil >= 1 && segRemCeil <= 3 && next < totalBikeSec * 1000) {
              const cueKey = `hiit-${current.segment.id}-${segRemCeil}`
              if (lastCueRef.current !== cueKey) {
                lastCueRef.current = cueKey
                playCountdownBeep(mutedRef.current)
              }
            }
          } else {
            // Steady spin final 3-2-1
            const remCeil = Math.ceil((totalBikeSec * 1000 - next) / 1000)
            if (remCeil >= 1 && remCeil <= 3) {
              const cueKey = `steady-${remCeil}`
              if (lastCueRef.current !== cueKey) {
                lastCueRef.current = cueKey
                playCountdownBeep(mutedRef.current)
              }
            }
          }

          if (next >= totalBikeSec * 1000) {
            const cueKey = 'bike-complete'
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCompletionFanfare(mutedRef.current)
            }
            setBikeCompletedSec(totalBikeSec)
            setIsRunning(false)
            setStage('bike-done')
          }
          return next
        })
      } else if (stage === 'abs-finisher') {
        setAbsRemainingMs((prev) => {
          const next = Math.max(0, prev - delta)
          const remSec = Math.ceil(next / 1000)

          if (remSec === 90 || remSec === 60 || remSec === 30) {
            const cueKey = `abs-mark-${remSec}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playTransitionChime(mutedRef.current)
            }
          }
          if (remSec >= 1 && remSec <= 3) {
            const cueKey = `abs-end-${remSec}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
          if (next === 0) {
            playCompletionFanfare(mutedRef.current)
            setIsRunning(false)
            setStage('abs-done')
          }
          return next
        })
      }
    }, 100)

    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, stage, bikeMode, segments])

  const saveSession = (withAbsFinisher: boolean, absDurationOverride?: number) => {
    const absSec = withAbsFinisher
      ? absDurationOverride ?? Math.max(1, Math.round(absTotalSec - absRemainingMs / 1000))
      : 0
    const bikeSec = standaloneAbsOnly
      ? 0
      : Math.max(bikeCompletedSec, Math.round(elapsedMs / 1000))

    const finisherMeta = THURSDAY_ABS_FINISHERS.find((f) => f.id === selectedFinisher)

    const session: WorkoutSession = {
      id: `bike-${Date.now()}`,
      dateKey,
      completedAt: Date.now(),
      scheduledDay,
      sessionKind: standaloneAbsOnly ? 'bonus-strength' : 'bonus-bike',
      title: standaloneAbsOnly
        ? `2-Min Abs Finisher (${finisherMeta?.label ?? 'Core'})`
        : bikeMode === 'hiit'
          ? '10-Min Bike HIIT'
          : '10-Min Steady Spin',
      format: standaloneAbsOnly
        ? 'density'
        : bikeMode === 'hiit'
          ? 'bike-hiit'
          : 'bike-steady',
      durationSeconds: bikeSec + absSec,
      bikeMode: standaloneAbsOnly ? undefined : bikeMode,
      absFinisherId: withAbsFinisher ? selectedFinisher : undefined,
      absFinisherSeconds: withAbsFinisher ? absSec : undefined,
      exercises: withAbsFinisher
        ? [
            {
              exerciseId: selectedFinisher,
              sets: [absSec],
              totalValue: absSec,
              trackingUnit: selectedFinisher === 'dead-bugs' ? 'reps' : 'seconds',
            },
          ]
        : [],
    }

    // For Dead Bugs, estimate/record clean timed seconds in absFinisherSeconds while keeping exercise summary accurate
    if (withAbsFinisher && selectedFinisher === 'dead-bugs') {
      session.exercises = [
        {
          exerciseId: 'dead-bugs',
          sets: [Math.max(1, Math.round(absSec / 4))],
          totalValue: Math.max(1, Math.round(absSec / 4)),
          trackingUnit: 'reps',
        },
      ]
    }

    onComplete(session)
  }

  useEffect(() => {
    if (stage === 'abs-done' && !finishedOnceRef.current) {
      finishedOnceRef.current = true
      saveSession(true, absTotalSec)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])

  const handleLaunchAbsFinisher = () => {
    unlockAudio()
    playTransitionChime(muted)
    lastCueRef.current = ''
    setAbsRemainingMs(absTotalSec * 1000)
    setStage('abs-finisher')
    setIsRunning(true)
  }

  const elapsedSec = elapsedMs / 1000
  const remainingBikeSec = Math.ceil(totalBikeSec - elapsedSec)
  const hiitState = getCurrentHiitSegment(elapsedSec)
  const finisherMeta =
    THURSDAY_ABS_FINISHERS.find((f) => f.id === selectedFinisher) ??
    THURSDAY_ABS_FINISHERS[0]

  const segmentBannerStyles: Record<BikeSegment['kind'], string> = {
    warmup: 'border-sky-500/50 bg-sky-500/15 text-sky-200',
    sprint: 'border-amber-400 bg-amber-500/25 text-amber-100',
    recover: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200',
    cooldown: 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200',
  }

  const bikeRingRadius = 96
  const bikeRingCirc = 2 * Math.PI * bikeRingRadius
  const bikeRingRatio =
    stage === 'abs-finisher'
      ? Math.min(1, Math.max(0, absRemainingMs / (absTotalSec * 1000)))
      : bikeMode === 'hiit'
        ? Math.min(1, Math.max(0, hiitState.segRemaining / hiitState.segment.durationSec))
        : Math.min(1, Math.max(0, (totalBikeSec - elapsedSec) / totalBikeSec))
  const bikeRingOffset = bikeRingCirc * (1 - bikeRingRatio)
  const bikeRingStroke =
    stage === 'abs-finisher'
      ? '#34d399'
      : bikeMode === 'hiit'
        ? hiitState.segment.kind === 'sprint'
          ? '#fbbf24'
          : hiitState.segment.kind === 'recover'
            ? '#34d399'
            : hiitState.segment.kind === 'warmup'
              ? '#38bdf8'
              : '#818cf8'
        : '#38bdf8'

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950 text-zinc-50">
      {/* Top Bar */}
      <div className="duo-shell safe-x flex items-center justify-between gap-2 border-b border-zinc-800/80 py-2.5 safe-top">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-sky-300">
              {stage === 'abs-finisher' ? (
                <>
                  <Timer className="h-3 w-3" /> 2-Min Abs Finisher
                </>
              ) : (
                <>
                  <Bike className="h-3 w-3" />{' '}
                  {bikeMode === 'hiit' ? 'Bike HIIT' : 'Steady Spin'}
                </>
              )}
            </span>
            {isLocked && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                <Sun className="h-2.5 w-2.5" /> Awake
              </span>
            )}
          </div>
          <div className="mt-0.5 text-sm font-extrabold text-zinc-100">
            {stage === 'abs-finisher'
              ? finisherMeta.label
              : bikeMode === 'hiit'
                ? '2m Warm • 6× (20s/40s) • 2m Cool'
                : '10-Min Zone 2 Spin'}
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
            aria-label="Close bike timer"
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Content: 1-Col on 466x678 Folded, 2-Pane Split on 890x626 Unfolded */}
      <div className="duo-shell safe-x flex flex-1 flex-col justify-center gap-4 overflow-y-auto py-4">
        {stage === 'bike' && (
          <div className="duo-book-grid w-full md:items-center">
            {/* LEFT PANE: Progress Bar + Circular Ring Countdown */}
            <div className="space-y-4">
              {bikeMode === 'hiit' ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-zinc-400 tabular-nums">
                    <span>Elapsed {formatDuration(elapsedSec)}</span>
                    <span>Left {formatDuration(remainingBikeSec)}</span>
                  </div>
                  <div className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-full bg-zinc-900 p-0.5">
                    {segments.map((seg, idx) => {
                      const widthPct = (seg.durationSec / totalBikeSec) * 100
                      const isPast = idx < hiitState.index
                      const isCurrent = idx === hiitState.index
                      const fillPct = isPast
                        ? 100
                        : isCurrent
                          ? (hiitState.segElapsed / seg.durationSec) * 100
                          : 0
                      const barColor =
                        seg.kind === 'sprint'
                          ? 'bg-amber-400'
                          : seg.kind === 'recover'
                            ? 'bg-emerald-400'
                            : seg.kind === 'warmup'
                              ? 'bg-sky-400'
                              : 'bg-indigo-400'

                      return (
                        <div
                          key={seg.id}
                          style={{ width: `${widthPct}%` }}
                          className="relative h-full overflow-hidden rounded-sm bg-zinc-800"
                        >
                          <div
                            className={`h-full transition-all duration-150 ${barColor}`}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-zinc-400 tabular-nums">
                    <span>Steady Spin</span>
                    <span>{Math.round((elapsedSec / totalBikeSec) * 100)}%</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-900">
                    <div
                      className="h-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-150"
                      style={{ width: `${(elapsedSec / totalBikeSec) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Huge Circular Ring Countdown */}
              <div className="flex flex-col items-center">
                <div className="duo-timer-ring relative flex items-center justify-center">
                  <svg
                    className="absolute inset-0 h-full w-full -rotate-90"
                    viewBox="0 0 216 216"
                    aria-hidden="true"
                  >
                    <circle
                      cx="108"
                      cy="108"
                      r={bikeRingRadius}
                      fill="none"
                      stroke="#27272a"
                      strokeWidth="12"
                    />
                    <circle
                      cx="108"
                      cy="108"
                      r={bikeRingRadius}
                      fill="none"
                      stroke={bikeRingStroke}
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={bikeRingCirc}
                      strokeDashoffset={bikeRingOffset}
                      className="transition-[stroke-dashoffset,stroke] duration-150"
                    />
                  </svg>

                  <div className="relative text-center">
                    <div
                      className={`text-5xl font-black leading-none tracking-tighter tabular-nums sm:text-6xl ${
                        bikeMode === 'hiit' && hiitState.segment.kind === 'sprint'
                          ? 'text-amber-400'
                          : 'text-zinc-50'
                      }`}
                    >
                      {bikeMode === 'hiit'
                        ? formatDuration(Math.ceil(hiitState.segRemaining))
                        : formatDuration(remainingBikeSec)}
                    </div>
                    <div className="mt-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-400 tabular-nums">
                      {bikeMode === 'hiit'
                        ? `Total Left ${formatDuration(remainingBikeSec)}`
                        : 'Zone 2 Spin'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT PANE: High-Contrast Phase Banner */}
            <div>
              {bikeMode === 'hiit' ? (
                <div
                  className={`rounded-3xl border p-6 text-center transition ${
                    segmentBannerStyles[hiitState.segment.kind]
                  }`}
                >
                  <div className="flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest">
                    {hiitState.segment.kind === 'sprint' && (
                      <Flame className="h-4 w-4 fill-current" />
                    )}
                    <span>{hiitState.segment.label}</span>
                  </div>
                  <p className="mt-2 text-xl font-black text-zinc-50">
                    {hiitState.segment.cue}
                  </p>
                  {hiitState.index < segments.length - 1 && (
                    <p className="mt-3 text-xs font-semibold opacity-80">
                      Up Next: {segments[hiitState.index + 1].label} (
                      {formatDuration(segments[hiitState.index + 1].durationSec)})
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-3xl border border-sky-500/40 bg-sky-500/10 p-6 text-center">
                  <div className="text-xs font-black uppercase tracking-widest text-sky-300">
                    Zone 2 Steady Spin
                  </div>
                  <p className="mt-2 text-xl font-black text-zinc-50">
                    Conversational pace • Smooth 75–90 RPM cadence
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* BIKE COMPLETE -> 1-TAP LAUNCH INTO 2-MIN ABS FINISHER */}
        {stage === 'bike-done' && (
          <div className="my-auto space-y-5 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <Check className="h-9 w-9 stroke-[3]" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-zinc-50">
                10-Min Ride Crushed!
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Want to stack the optional 2-Min Abs Finisher right now?
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 text-left">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Choose 2-Min Abs Finisher
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                {THURSDAY_ABS_FINISHERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFinisher(f.id)}
                    className={`min-h-12 rounded-xl border px-2 text-xs font-bold leading-tight ${
                      selectedFinisher === f.id
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-zinc-400">{finisherMeta.cue}</p>

              <button
                type="button"
                onClick={handleLaunchAbsFinisher}
                className="mt-3.5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-400 to-indigo-500 text-base font-black text-zinc-950 active:scale-[0.98]"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Launch 2-Min {finisherMeta.label}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => saveSession(false)}
              className="flex h-14 w-full items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-base font-black text-emerald-300 active:scale-[0.98]"
            >
              Skip Abs &amp; Save Bike Session
            </button>
          </div>
        )}

        {/* 2-MIN ABS FINISHER STAGE */}
        {stage === 'abs-finisher' && (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-zinc-400">
                <span>2-Min Abs Finisher</span>
                <span>Chimes every 30s</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-900">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-150"
                  style={{
                    width: `${((absTotalSec * 1000 - absRemainingMs) / (absTotalSec * 1000)) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div className="text-center">
              <div
                className="font-black leading-none tracking-tighter text-emerald-300 tabular-nums"
                style={{ fontSize: 'clamp(4.75rem, 22vw, 6.75rem)' }}
              >
                {formatDuration(Math.ceil(absRemainingMs / 1000))}
              </div>
            </div>

            <div className="rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center">
              <div className="text-xs font-black uppercase tracking-widest text-emerald-300">
                Core Finisher
              </div>
              <h2 className="mt-1 text-2xl font-black text-zinc-50">
                {finisherMeta.label}
              </h2>
              <p className="mt-1.5 text-sm font-semibold text-zinc-300">
                {finisherMeta.cue}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Bottom Controls (hidden on bike-done chooser) */}
      {stage !== 'bike-done' && (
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
                  : 'bg-sky-400 text-zinc-950'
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
              onClick={() => {
                unlockAudio()
                if (stage === 'bike') {
                  setBikeCompletedSec(Math.max(1, Math.round(elapsedMs / 1000)))
                  setIsRunning(false)
                  setStage('bike-done')
                } else {
                  if (finishedOnceRef.current) return
                  finishedOnceRef.current = true
                  playCompletionFanfare(muted)
                  saveSession(true)
                }
              }}
              className="flex h-14 items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-5 text-sm font-black text-emerald-300 active:scale-[0.98]"
            >
              <Check className="h-5 w-5" />
              <span>Finish</span>
            </button>
          </div>
        </div>
      )}

      {confirmExit && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900 p-5">
            <h3 className="text-lg font-black text-zinc-50">Leave bike session?</h3>
            <p className="mt-1 text-sm text-zinc-400">
              You can save what you completed or discard it.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => saveSession(stage === 'abs-finisher')}
                className="flex min-h-12 items-center justify-center rounded-xl bg-emerald-400 text-sm font-black text-zinc-950"
              >
                Save &amp; Exit
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="flex min-h-12 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-sm font-bold text-rose-200"
              >
                Discard Session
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

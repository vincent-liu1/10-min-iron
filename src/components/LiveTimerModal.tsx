import {
  AudioLines,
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
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDialWeight, isBowflexEquipment } from '../data/bowflex'
import {
  getCoachVideoId,
  getDemoPosterUrl,
  getDemoVideoUrl,
} from '../data/demoVideos'
import { formatDuration } from '../data/schedule'
import { useWakeLock } from '../hooks/useWakeLock'
import type {
  ActiveWorkoutCheckpoint,
  DayKind,
  DayOfWeek,
  ExerciseDefinition,
  ExerciseSessionSummary,
  SessionDurationMinutes,
  StrengthFormat,
  TrainerTheme,
  WorkoutSession,
} from '../types'
import {
  playCompletionFanfare,
  playCountdownBeep,
  playRestComplete,
  playTapTick,
  playTransitionChime,
  speakCue,
  stopVoice,
  unlockAudio,
  unlockVoice,
} from '../utils/audio'
import { clearActiveCheckpoint, saveActiveCheckpoint } from '../utils/storage'
import { ExerciseAnimation } from './ExerciseAnimation'

interface LiveTimerModalProps {
  dayOfWeek: DayOfWeek
  dayTitle: string
  dayKind: DayKind
  dateKey: string
  exerciseA: ExerciseDefinition
  exerciseB: ExerciseDefinition
  weightA?: number
  weightB?: number
  lastSummaryA?: ExerciseSessionSummary | null
  lastSummaryB?: ExerciseSessionSummary | null
  format: StrengthFormat
  durationMinutes: SessionDurationMinutes
  includeRampUp: boolean
  restTimerSeconds: number
  autoRestOnLog: boolean
  onToggleAutoRest: () => void
  initialCheckpoint?: ActiveWorkoutCheckpoint | null
  muted: boolean
  onToggleMute: () => void
  voiceCuesEnabled: boolean
  onToggleVoiceCues: () => void
  trainerTheme?: TrainerTheme
  onComplete: (session: WorkoutSession) => void
  onCancel: () => void
}

function CoachMomentVideo({
  videoId,
  ariaLabel,
  onError,
}: {
  videoId: string
  ariaLabel: string
  onError: (id: string) => void
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    el.muted = true
    const playPromise = el.play()
    if (playPromise) {
      playPromise.catch(() => {
        // Autoplay may wait for user gesture in low-power mode; poster stays visible
      })
    }
  }, [videoId])

  return (
    <video
      key={videoId}
      ref={videoRef}
      src={getDemoVideoUrl(videoId)}
      poster={getDemoPosterUrl(videoId)}
      autoPlay
      loop
      muted
      playsInline
      preload="auto"
      aria-label={ariaLabel}
      onError={() => onError(videoId)}
      className="pointer-events-none h-full w-full object-cover"
    />
  )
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

function getSmartInitialReps(
  ex: ExerciseDefinition,
  lastSummary?: ExerciseSessionSummary | null,
): number {
  if (lastSummary && lastSummary.sets.length > 0) {
    const avg = Math.round(
      lastSummary.sets.reduce((a, b) => a + b, 0) / lastSummary.sets.length,
    )
    if (avg > 0) return avg
  }
  return ex.defaultRepsPerSet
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
  lastSummaryA,
  lastSummaryB,
  format,
  durationMinutes,
  includeRampUp,
  restTimerSeconds,
  autoRestOnLog,
  onToggleAutoRest,
  initialCheckpoint,
  muted,
  onToggleMute,
  voiceCuesEnabled,
  onToggleVoiceCues,
  trainerTheme = 'wine-burgundy',
  onComplete,
  onCancel,
}: LiveTimerModalProps) {
  const rampUpTotal = includeRampUp ? 120 : 0
  const workTotal = includeRampUp
    ? Math.max(3, durationMinutes - 2) * 60
    : durationMinutes * 60

  const [phase, setPhase] = useState<Phase>(
    initialCheckpoint ? initialCheckpoint.phase : includeRampUp ? 'ramp-up' : 'work',
  )
  const [phaseRemainingMs, setPhaseRemainingMs] = useState<number>(
    initialCheckpoint
      ? initialCheckpoint.phaseRemainingMs
      : (includeRampUp ? rampUpTotal : workTotal) * 1000,
  )
  // Start paused when resuming from an interruption so user can get into position
  const [isRunning, setIsRunning] = useState<boolean>(!initialCheckpoint)
  const [totalElapsedSec, setTotalElapsedSec] = useState<number>(
    initialCheckpoint ? initialCheckpoint.totalElapsedSec : 0,
  )

  const [restRemainingMs, setRestRemainingMs] = useState<number>(0)
  const [manualSlot, setManualSlot] = useState<'A' | 'B'>(
    initialCheckpoint ? initialCheckpoint.manualSlot : 'A',
  )

  const [loggedEntries, setLoggedEntries] = useState<LoggedEntry[]>(
    initialCheckpoint ? initialCheckpoint.loggedEntries : [],
  )
  const [repInputBySlot, setRepInputBySlot] = useState<{ A: number; B: number }>({
    A: getSmartInitialReps(exerciseA, lastSummaryA),
    B: getSmartInitialReps(exerciseB, lastSummaryB),
  })
  const [confirmExit, setConfirmExit] = useState(false)
  const [showMobileCoachVideo, setShowMobileCoachVideo] = useState(true)
  const [failedCoachVideoIds, setFailedCoachVideoIds] = useState<Record<string, boolean>>({})

  const markCoachVideoFailed = (id: string) => {
    setFailedCoachVideoIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }))
  }

  const lastTickRef = useRef<number>(0)
  const lastCueRef = useRef<string>('')
  const lastVoiceCueRef = useRef<string>('')
  const lastEmomMinRef = useRef<number>(0)
  const lastRestCueRef = useRef<string>('')
  const mutedRef = useRef<boolean>(muted)
  const voiceRef = useRef<boolean>(voiceCuesEnabled)
  const manualSlotRef = useRef<'A' | 'B'>(manualSlot)
  const completedOnceRef = useRef<boolean>(false)

  // Continuously persist active workout checkpoint for mid-workout interruption recovery
  const roundedRemainingSec = Math.ceil(phaseRemainingMs / 1000)
  useEffect(() => {
    if (phase === 'finished') return
    saveActiveCheckpoint({
      dayOfWeek,
      dateKey,
      format,
      durationMinutes,
      includeRampUp,
      phase,
      phaseRemainingMs,
      totalElapsedSec,
      manualSlot,
      loggedEntries,
      weightA,
      weightB,
      savedAt: Date.now(),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dayOfWeek,
    dateKey,
    format,
    durationMinutes,
    includeRampUp,
    phase,
    roundedRemainingSec,
    manualSlot,
    loggedEntries,
    weightA,
    weightB,
  ])

  useEffect(() => {
    mutedRef.current = muted
    if (muted) stopVoice()
  }, [muted])

  useEffect(() => {
    voiceRef.current = voiceCuesEnabled
    if (!voiceCuesEnabled) stopVoice()
  }, [voiceCuesEnabled])

  useEffect(() => {
    manualSlotRef.current = manualSlot
  }, [manualSlot])

  useEffect(() => {
    return () => stopVoice()
  }, [])

  const { isLocked } = useWakeLock(isRunning && phase !== 'finished')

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
          if (secLeft === 10) {
            const voiceKey = 'ramp-10'
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              speakCue(
                `10 seconds. Starting with ${exerciseA.shortName}`,
                mutedRef.current,
                voiceRef.current,
              )
            }
          }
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
              speakCue(
                `Go! ${exerciseA.shortName}`,
                mutedRef.current,
                voiceRef.current,
              )
            }
            setPhase('work')
            return workTotal * 1000
          }
          return next
        }

        if (format === 'emom') {
          const totalWorkSec = workTotal
          const totalMins = Math.max(1, Math.floor(totalWorkSec / 60))
          const elapsedWorkSec = Math.max(0, totalWorkSec - next / 1000)
          const currentMinIdx = Math.min(
            totalMins - 1,
            Math.floor(elapsedWorkSec / 60),
          )
          const secInMinuteRemaining = Math.ceil(
            (currentMinIdx + 1) * 60 - elapsedWorkSec,
          )

          if (currentMinIdx > lastEmomMinRef.current) {
            lastEmomMinRef.current = currentMinIdx
            const nextMinNum = currentMinIdx + 1
            const activeExName =
              nextMinNum % 2 === 1 ? exerciseA.shortName : exerciseB.shortName
            playTransitionChime(mutedRef.current)
            speakCue(
              `Minute ${nextMinNum}. ${activeExName}`,
              mutedRef.current,
              voiceRef.current,
            )
          } else if (secInMinuteRemaining === 10 && next > 12000) {
            const voiceKey = `emom-10-${currentMinIdx}`
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              const upcomingMin = currentMinIdx + 2
              const upcomingName =
                upcomingMin % 2 === 1 ? exerciseA.shortName : exerciseB.shortName
              speakCue(
                `10 seconds. Next up, ${upcomingName}`,
                mutedRef.current,
                voiceRef.current,
              )
            }
          } else if (secLeft === 10 && currentMinIdx === totalMins - 1) {
            const voiceKey = 'emom-final-10'
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              speakCue('Final 10 seconds', mutedRef.current, voiceRef.current)
            }
          } else if (secInMinuteRemaining >= 1 && secInMinuteRemaining <= 3 && next > 0) {
            const cueKey = `emom-${currentMinIdx}-${secInMinuteRemaining}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
        } else {
          const halfwaySec = Math.floor(workTotal / 2)
          if (secLeft === halfwaySec && halfwaySec >= 60) {
            const voiceKey = 'density-halfway'
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              speakCue('Halfway there', mutedRef.current, voiceRef.current)
            }
          } else if (secLeft === 10) {
            const voiceKey = 'density-final-10'
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              speakCue('Final 10 seconds', mutedRef.current, voiceRef.current)
            }
          }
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
            speakCue('Workout complete. Great job.', mutedRef.current, voiceRef.current)
          }
          setPhase('finished')
          setIsRunning(false)
        }
        return next
      })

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
            const nextExName =
              manualSlotRef.current === 'A' ? exerciseA.shortName : exerciseB.shortName
            speakCue(`Rest done. ${nextExName}`, mutedRef.current, voiceRef.current)
          }
        }
        return nextRest
      })
    }, 100)

    return () => window.clearInterval(id)
  }, [isRunning, phase, workTotal, format, exerciseA.shortName, exerciseB.shortName])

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

  useEffect(() => {
    if (phase === 'finished' && !completedOnceRef.current) {
      completedOnceRef.current = true
      clearActiveCheckpoint()
      onComplete(buildSession())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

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
    unlockVoice()
    playTransitionChime(muted)
    speakCue(`Go! ${exerciseA.shortName}`, muted, voiceCuesEnabled)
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
    if (format === 'density' && phase === 'work') {
      setManualSlot((s) => (s === 'A' ? 'B' : 'A'))
      if (autoRestOnLog) {
        lastRestCueRef.current = ''
        setRestRemainingMs(restTimerSeconds * 1000)
      }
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
    clearActiveCheckpoint()
    onComplete(buildSession())
  }

  const handleDiscard = () => {
    clearActiveCheckpoint()
    onCancel()
  }

  const activeLastSummary = activeSlot === 'A' ? lastSummaryA : lastSummaryB
  const activeLastBest =
    activeLastSummary && activeLastSummary.sets.length > 0
      ? Math.max(...activeLastSummary.sets)
      : null

  const isCore = dayKind === 'core'
  const progressPct =
    phase === 'ramp-up'
      ? ((rampUpTotal * 1000 - phaseRemainingMs) / Math.max(1, rampUpTotal * 1000)) * 100
      : ((workTotal * 1000 - phaseRemainingMs) / Math.max(1, workTotal * 1000)) * 100

  const restSecondsLeft = Math.ceil(restRemainingMs / 1000)

  const restCoachVideoId = getCoachVideoId('rest-recover', trainerTheme)
  const readyCoachVideoId = getCoachVideoId('ready', trainerTheme)
  const showRestCoachVideo =
    phase === 'work' &&
    format === 'density' &&
    restSecondsLeft > 0 &&
    !failedCoachVideoIds[restCoachVideoId]
  const showReadyCoachVideo =
    phase === 'ramp-up' && !failedCoachVideoIds[readyCoachVideoId]

  const ringRatio =
    phase === 'work' && format === 'emom'
      ? Math.min(1, Math.max(0, emomMinuteSecLeft / 60))
      : Math.min(1, Math.max(0, 1 - progressPct / 100))
  const ringRadius = 92
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringStrokeDashoffset = ringCircumference * (1 - ringRatio)
  const ringStrokeColor =
    phase === 'ramp-up'
      ? '#64D2FF'
      : activeSlot === 'A'
        ? isCore
          ? '#FF9F0A'
          : '#0A84FF'
        : isCore
          ? '#30D158'
          : '#64D2FF'

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Apple-Clean Top Navigation Bar */}
      <div className="duo-shell safe-x flex items-center justify-between gap-2 border-b border-white/[0.08] py-2.5 safe-top">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[12px] font-semibold">
            <span
              className={
                phase === 'ramp-up'
                  ? 'text-[#64D2FF]'
                  : isCore
                    ? 'text-[#FF9F0A]'
                    : 'text-[#64D2FF]'
              }
            >
              {phase === 'ramp-up'
                ? 'Ramp-Up'
                : format === 'emom'
                  ? `EMOM · Min ${emomMinuteNumber}/${totalWorkMinutes}`
                  : 'Density'}
            </span>
            {isLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#30D158]">
                <Sun className="h-3 w-3" /> Awake
              </span>
            )}
          </div>
          <div className="truncate text-[15px] font-semibold text-white">
            {dayTitle}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              unlockVoice()
              onToggleVoiceCues()
            }}
            aria-label={voiceCuesEnabled ? 'Disable spoken voice cues' : 'Enable spoken voice cues'}
            title={voiceCuesEnabled ? 'Voice Cues On' : 'Voice Cues Off'}
            className={`flex h-10 items-center gap-1.5 rounded-full bg-[#1C1C1E] px-3 text-[12px] font-semibold transition active:bg-[#2C2C2E] ${
              voiceCuesEnabled && !muted ? 'text-[#64D2FF]' : 'text-[#8E8E93]'
            }`}
          >
            <AudioLines className="h-4 w-4" />
            <span className="hidden sm:inline">Voice</span>
          </button>

          <button
            type="button"
            onClick={() => {
              unlockAudio()
              onToggleMute()
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className={`flex h-10 w-10 items-center justify-center rounded-full bg-[#1C1C1E] transition active:bg-[#2C2C2E] ${
              muted ? 'text-[#8E8E93]' : 'text-[#30D158]'
            }`}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            aria-label="Exit workout"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1C1C1E] text-[#8E8E93] transition active:bg-[#2C2C2E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Content: 1-Col Folded (466x678), 2-Pane Split Unfolded (890x626) */}
      <div
        className={`duo-shell safe-x flex-1 overflow-y-auto md:flex md:items-center md:py-2.5 ${
          phase === 'ramp-up' ? 'py-2' : 'py-2.5'
        }`}
      >
        <div className="duo-book-grid w-full md:items-center">
          {/* LEFT PANE: Apple Activity Circular Ring Timer + Unfolded Live Coach Stage */}
          <div className="flex flex-col items-center justify-center md:w-full md:gap-3">
            <div className="flex w-full flex-col items-center md:flex-row md:items-center md:gap-4">
              <div
                className={`relative flex shrink-0 items-center justify-center md:h-40 md:w-40 ${
                  phase === 'ramp-up'
                    ? 'h-[120px] w-[120px]'
                    : 'h-[152px] w-[152px] [@media(max-height:700px)]:h-[138px] [@media(max-height:700px)]:w-[138px]'
                }`}
              >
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
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="104"
                    cy="104"
                    r={ringRadius}
                    fill="none"
                    stroke={ringStrokeColor}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringStrokeDashoffset}
                    className="transition-[stroke-dashoffset,stroke] duration-150"
                  />
                </svg>

                <div className="relative text-center">
                  <div
                    className={`font-rounded font-bold leading-none tracking-tight tabular-nums ${
                      phase === 'ramp-up'
                        ? 'text-[34px] md:text-[42px]'
                        : 'text-[42px] md:text-[42px]'
                    } ${
                      phase === 'work' && format === 'emom' && emomMinuteSecLeft <= 3
                        ? 'text-[#FF9F0A]'
                        : 'text-white'
                    }`}
                  >
                    {phase === 'work' && format === 'emom'
                      ? formatDuration(emomMinuteSecLeft)
                      : formatDuration(workRemainingSec)}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-[#8E8E93] tabular-nums md:text-[12px]">
                    {phase === 'ramp-up'
                      ? 'Warm-Up'
                      : format === 'emom'
                        ? `${formatDuration(workRemainingSec)} left`
                        : 'Remaining'}
                  </div>
                </div>
              </div>

              {/* Unfolded / Desktop Side Status Column (Beside Compact Ring) */}
              <div className="hidden min-w-0 flex-1 flex-col items-start justify-center md:flex">
                {phase === 'ramp-up' ? (
                  <div className="space-y-2 text-left">
                    <span className="inline-flex items-center rounded-full bg-[#64D2FF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#64D2FF]">
                      Warm-Up · Up First {activeSlot}
                    </span>
                    <p className="text-[12px] leading-snug text-[#8E8E93]">
                      Confirm dials are locked and complete 3–5 light prep reps.
                    </p>
                    <button
                      type="button"
                      onClick={handleSkipRampUp}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-[#FF9F0A] px-4 text-[13px] font-semibold text-black transition active:opacity-75"
                    >
                      <FastForward className="h-4 w-4" />
                      <span>Skip Ramp-Up</span>
                    </button>
                  </div>
                ) : (
                  <div className="w-full space-y-1.5 text-left">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] font-semibold text-white/90">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: ringStrokeColor }}
                      />
                      <span>Active · {activeSlot}</span>
                      {format === 'emom' && (
                        <span className="text-[#8E8E93] tabular-nums">
                          · Min {emomMinuteNumber}/{totalWorkMinutes}
                        </span>
                      )}
                    </div>
                    <div className="font-display truncate text-[18px] font-bold leading-tight text-white">
                      {activeExercise.shortName}
                    </div>
                    <div
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium transition ${
                        format === 'emom' && emomMinuteSecLeft <= 10
                          ? 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
                          : 'bg-[#1C1C1E] text-[#8E8E93]'
                      }`}
                    >
                      <span className="shrink-0">
                        {format === 'emom' ? 'Next:' : 'Paired:'}
                      </span>
                      <span className="truncate font-semibold text-white">
                        {nextExercise.shortName}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Folded / Mobile Under-Ring Status */}
              {phase === 'work' && format === 'emom' && (
                <div className="mt-2 rounded-full bg-[#1C1C1E] px-3.5 py-1 text-[12px] font-medium text-[#8E8E93] md:hidden">
                  Next: <span className="text-white">{nextExercise.shortName}</span>
                </div>
              )}

              {phase === 'ramp-up' && (
                <div className="mt-1.5 w-full space-y-1.5 text-center md:hidden">
                  <p className="text-[11px] leading-tight text-[#8E8E93]">
                    Confirm dials are locked and complete 3–5 light prep reps.
                  </p>
                  <button
                    type="button"
                    onClick={handleSkipRampUp}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FF9F0A] px-4 text-[13px] font-semibold text-black transition active:opacity-75"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    <span>Skip Ramp-Up</span>
                  </button>
                </div>
              )}
            </div>

            {/* Unfolded / Desktop Live Coach Looping Video Stage (Both Ramp-Up & Work) */}
            <div className="relative hidden w-full md:block">
              {showRestCoachVideo ? (
                <div className="relative aspect-video w-full overflow-hidden rounded-[16px] border border-[#30D158]/35 bg-[#111113] shadow-[0_0_24px_rgba(48,209,88,0.14)] transition-all duration-300">
                  <CoachMomentVideo
                    videoId={restCoachVideoId}
                    ariaLabel="Active recovery studio coach breathing guide"
                    onError={markCoachVideoFailed}
                  />
                  <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex items-center gap-1.5 rounded-full border border-[#30D158]/35 bg-black/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#30D158] backdrop-blur-md">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#30D158]" />
                    <span>Active Recovery · Breathe</span>
                  </div>
                  <div className="font-rounded pointer-events-none absolute top-2 right-2.5 z-10 inline-flex items-center gap-1 rounded-full border border-[#30D158]/40 bg-[#30D158]/20 px-2.5 py-0.5 text-[12px] font-bold text-[#30D158] tabular-nums backdrop-blur-md">
                    <Timer className="h-3 w-3" />
                    <span>0:{String(restSecondsLeft).padStart(2, '0')}</span>
                  </div>
                  <div className="pointer-events-none absolute bottom-2 left-2.5 z-10 max-w-[70%] truncate rounded-full border border-white/[0.1] bg-black/55 px-2.5 py-0.5 text-[10px] font-medium text-white/80 backdrop-blur-md">
                    Up Next:{' '}
                    <span className="font-semibold text-white">
                      {activeExercise.shortName}
                    </span>
                  </div>
                </div>
              ) : showReadyCoachVideo ? (
                <div className="relative aspect-video w-full overflow-hidden rounded-[16px] border border-[#FF9F0A]/30 bg-[#111113] transition-all duration-300">
                  <CoachMomentVideo
                    videoId={readyCoachVideoId}
                    ariaLabel="Studio coach ready for ramp-up"
                    onError={markCoachVideoFailed}
                  />
                  <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex items-center gap-1.5 rounded-full border border-[#FF9F0A]/40 bg-[#FF9F0A]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF9F0A] backdrop-blur-md">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF9F0A]" />
                    <span>Coach Ready · Ramp-Up</span>
                  </div>
                  <div className="pointer-events-none absolute bottom-2 left-2.5 z-10 max-w-[70%] truncate rounded-full border border-white/[0.1] bg-black/55 px-2.5 py-0.5 text-[10px] font-medium text-white/80 backdrop-blur-md">
                    Up First · {activeSlot}:{' '}
                    <span className="font-semibold text-white">
                      {activeExercise.shortName}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <ExerciseAnimation exercise={activeExercise} liveCoach />
                  <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex max-w-[64%] items-center gap-1.5 rounded-full border border-white/[0.12] bg-black/60 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: ringStrokeColor }}
                    />
                    <span className="shrink-0 text-white/75">
                      {phase === 'ramp-up'
                        ? `Up First · ${activeSlot}`
                        : `Active · ${activeSlot}`}
                    </span>
                    <span className="truncate text-white">
                      {activeExercise.shortName}
                    </span>
                  </div>
                  {phase === 'work' && (
                    <div className="pointer-events-none absolute bottom-2 left-2.5 z-10 max-w-[64%] truncate rounded-full border border-white/[0.1] bg-black/55 px-2.5 py-0.5 text-[10px] font-medium text-white/75 backdrop-blur-md">
                      Next:{' '}
                      <span className="font-semibold text-white">
                        {nextExercise.shortName}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* RIGHT PANE: Active Exercise + Rest Timer + Quick-Tap Set Logger */}
          <div className="space-y-3">
            {/* Active Exercise Card */}
            <div
              className={`ios-card ${
                phase === 'ramp-up' ? 'p-3 md:p-4' : 'p-3.5 md:p-4'
              }`}
            >
              {(format === 'density' || phase === 'ramp-up') && (
                <div
                  className={`grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1 ${
                    phase === 'ramp-up' ? 'mb-2 md:mb-3' : 'mb-2.5 md:mb-3'
                  }`}
                >
                  {(['A', 'B'] as const).map((slot) => {
                    const ex = slot === 'A' ? exerciseA : exerciseB
                    const active = activeSlot === slot
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setManualSlot(slot)}
                        className={`rounded-[9px] px-2 text-[12px] font-semibold transition ${
                          phase === 'ramp-up' ? 'min-h-9 md:min-h-10' : 'min-h-10'
                        } ${active ? 'bg-[#48484A] text-white' : 'text-[#8E8E93]'}`}
                      >
                        {slot} · {ex.shortName}
                      </button>
                    )
                  })}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div
                  className={`text-[12px] font-semibold ${
                    activeSlot === 'A'
                      ? isCore
                        ? 'text-[#FF9F0A]'
                        : 'text-[#64D2FF]'
                      : isCore
                        ? 'text-[#30D158]'
                        : 'text-[#0A84FF]'
                  }`}
                >
                  {phase === 'ramp-up'
                    ? `Up First · Exercise ${activeSlot}`
                    : `Active · Exercise ${activeSlot}`}
                </div>

                {phase === 'work' && (
                  <button
                    type="button"
                    onClick={() => setShowMobileCoachVideo((v) => !v)}
                    aria-pressed={showMobileCoachVideo}
                    aria-label={
                      showMobileCoachVideo ? 'Hide coach video' : 'Show coach video'
                    }
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition active:opacity-75 md:hidden ${
                      showMobileCoachVideo
                        ? 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
                        : 'bg-[#2C2C2E] text-[#8E8E93]'
                    }`}
                  >
                    {showMobileCoachVideo ? (
                      <Video className="h-3 w-3" />
                    ) : (
                      <VideoOff className="h-3 w-3" />
                    )}
                    <span>Coach Video</span>
                  </button>
                )}
              </div>

              <div className="mt-0.5 flex items-start justify-between gap-2">
                <h2
                  className={`font-display font-bold leading-tight text-white ${
                    phase === 'ramp-up'
                      ? 'text-[19px] md:text-[22px]'
                      : 'text-[20px] md:text-[22px]'
                  }`}
                >
                  {activeExercise.name}
                </h2>
                {isBowflexEquipment(activeExercise.equipment) &&
                  activeWeight !== undefined && (
                    <span className="font-rounded shrink-0 rounded-full bg-[#2C2C2E] px-3 py-1 text-[13px] font-semibold text-[#FF9F0A] tabular-nums">
                      {formatDialWeight(activeExercise, activeWeight)}
                    </span>
                  )}
              </div>

              {phase === 'ramp-up' && showReadyCoachVideo && (
                <div className="mt-2.5 hidden md:block">
                  <ExerciseAnimation
                    exercise={activeExercise}
                    compact
                    mediaHeightClass="h-[132px]"
                  />
                </div>
              )}

              {phase === 'ramp-up' && (
                <div className="mt-2 md:hidden">
                  {showReadyCoachVideo ? (
                    <div className="grid grid-cols-2 items-center gap-2">
                      <div className="relative aspect-video w-full overflow-hidden rounded-[14px] border border-[#FF9F0A]/30 bg-[#111113]">
                        <CoachMomentVideo
                          videoId={readyCoachVideoId}
                          ariaLabel="Studio coach ready for ramp-up"
                          onError={markCoachVideoFailed}
                        />
                        <span className="pointer-events-none absolute top-1.5 left-1.5 inline-flex max-w-[calc(100%-12px)] items-center gap-1 truncate rounded-full border border-[#FF9F0A]/40 bg-black/60 px-2 py-0.5 text-[9px] font-semibold text-[#FF9F0A] backdrop-blur-md">
                          <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#FF9F0A]" />
                          <span className="truncate">Coach Ready · Ramp-Up</span>
                        </span>
                      </div>
                      <ExerciseAnimation exercise={activeExercise} />
                    </div>
                  ) : (
                    <ExerciseAnimation
                      exercise={activeExercise}
                      compact
                      mediaHeightClass="h-[124px]"
                    />
                  )}
                </div>
              )}

              {phase === 'work' && showMobileCoachVideo && (
                <div className="mt-2.5 md:hidden">
                  {showRestCoachVideo ? (
                    <div className="relative h-[116px] w-full overflow-hidden rounded-[14px] border border-[#30D158]/35 bg-[#111113] transition-all duration-300">
                      <CoachMomentVideo
                        videoId={restCoachVideoId}
                        ariaLabel="Active recovery studio coach breathing guide"
                        onError={markCoachVideoFailed}
                      />
                      <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-full border border-[#30D158]/35 bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-[#30D158] backdrop-blur-md">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#30D158]" />
                        <span>Active Recovery · Breathe</span>
                      </span>
                      <span className="font-rounded pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded-full border border-[#30D158]/40 bg-[#30D158]/20 px-2 py-0.5 text-[11px] font-bold text-[#30D158] tabular-nums backdrop-blur-md">
                        <Timer className="h-3 w-3" />
                        <span>0:{String(restSecondsLeft).padStart(2, '0')}</span>
                      </span>
                    </div>
                  ) : (
                    <ExerciseAnimation
                      exercise={activeExercise}
                      compact
                      mediaHeightClass="h-[116px]"
                    />
                  )}
                </div>
              )}

              <div
                className={`flex flex-wrap gap-1.5 ${
                  phase === 'ramp-up' ? 'mt-2 md:mt-2.5' : 'mt-2.5'
                }`}
              >
                {activeExercise.cues.map((cue) => (
                  <span
                    key={cue}
                    className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#EBEBF5]/80 md:py-1"
                  >
                    {cue}
                  </span>
                ))}
              </div>
            </div>

            {/* Density One-Tap Rest Timer + Auto-Rest Toggle */}
            {phase === 'work' && format === 'density' && (
              <div className="ios-card p-3">
                {restSecondsLeft > 0 ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Timer className="h-5 w-5 text-[#30D158]" />
                      <div>
                        <div className="text-[11px] font-medium text-[#8E8E93]">
                          Rest
                        </div>
                        <div className="font-rounded text-[22px] font-bold leading-none text-[#30D158] tabular-nums">
                          0:{String(restSecondsLeft).padStart(2, '0')}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleStartRest}
                        className="flex h-10 items-center gap-1 rounded-full bg-[#2C2C2E] px-3 text-[12px] font-semibold text-white active:bg-[#3A3A3C]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setRestRemainingMs(0)}
                        className="flex h-10 items-center rounded-full bg-[#30D158] px-4 text-[13px] font-semibold text-black active:opacity-75"
                      >
                        Go
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleStartRest}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[12px] bg-[#30D158]/15 text-[14px] font-semibold text-[#30D158] transition active:bg-[#30D158]/25"
                    >
                      <Timer className="h-4 w-4" />
                      <span>Start {restTimerSeconds}s Rest</span>
                    </button>
                    <button
                      type="button"
                      onClick={onToggleAutoRest}
                      title="Automatically start rest timer when tapping Log Set"
                      className={`flex h-11 shrink-0 items-center rounded-[12px] px-3 text-[12px] font-semibold transition ${
                        autoRestOnLog
                          ? 'bg-[#30D158]/18 text-[#30D158]'
                          : 'bg-[#2C2C2E] text-[#8E8E93]'
                      }`}
                    >
                      Auto {autoRestOnLog ? 'On' : 'Off'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Quick-Tap Live Set Logger */}
            {phase === 'work' && (
              <div className="ios-card p-3.5">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate font-semibold text-white">
                    Log Set · {activeExercise.shortName}
                  </span>
                  <span className="shrink-0 font-medium text-[#8E8E93]">
                    {activeLastBest !== null ? (
                      <span className="text-[#FF9F0A]">
                        Last: {activeLastBest}
                        {activeExercise.trackingUnit === 'seconds' ? 's' : ''}
                      </span>
                    ) : activeExercise.trackingUnit === 'seconds' ? (
                      'Seconds'
                    ) : activeExercise.perLegSet ? (
                      'Reps / Leg'
                    ) : (
                      'Reps'
                    )}
                  </span>
                </div>

                {/* Quick-pick pills */}
                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  {getQuickPicks(activeExercise).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        setRepInputBySlot((prev) => ({ ...prev, [activeSlot]: val }))
                      }
                      className={`min-h-10 rounded-[10px] text-[13px] font-semibold tabular-nums transition ${
                        activeInputValue === val
                          ? 'bg-white text-black'
                          : 'bg-[#2C2C2E] text-white/90 active:bg-[#3A3A3C]'
                      }`}
                    >
                      {val}
                      {activeExercise.trackingUnit === 'seconds' ? 's' : ''}
                    </button>
                  ))}
                </div>

                {/* Stepper + Log Button */}
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setRepInputBySlot((prev) => ({
                        ...prev,
                        [activeSlot]: Math.max(
                          1,
                          prev[activeSlot] -
                            (activeExercise.trackingUnit === 'seconds' ? 5 : 1),
                        ),
                      }))
                    }
                    aria-label="Decrease reps"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-[#2C2C2E] text-white active:bg-[#3A3A3C]"
                  >
                    <Minus className="h-5 w-5" />
                  </button>

                  <div className="font-rounded w-14 text-center text-[24px] font-bold text-white tabular-nums">
                    {activeInputValue}
                    {activeExercise.trackingUnit === 'seconds' ? 's' : ''}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setRepInputBySlot((prev) => ({
                        ...prev,
                        [activeSlot]:
                          prev[activeSlot] +
                          (activeExercise.trackingUnit === 'seconds' ? 5 : 1),
                      }))
                    }
                    aria-label="Increase reps"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-[#2C2C2E] text-white active:bg-[#3A3A3C]"
                  >
                    <Plus className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleLogSet}
                    className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#30D158] px-3 text-[15px] font-semibold text-black transition active:opacity-75"
                  >
                    <Check className="h-4 w-4 stroke-[2.8]" />
                    <span>Log Set</span>
                  </button>
                </div>

                {/* Logged Set Chips */}
                {(setsA.length > 0 || setsB.length > 0) && (
                  <div className="mt-3 space-y-1.5 border-t border-white/[0.08] pt-2.5 text-[12px]">
                    {(['A', 'B'] as const).map((slot) => {
                      const list = slot === 'A' ? setsA : setsB
                      const ex = slot === 'A' ? exerciseA : exerciseB
                      if (list.length === 0) return null
                      return (
                        <div key={slot} className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-[#8E8E93]">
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
                              className="inline-flex items-center gap-1 rounded-full bg-[#2C2C2E] px-2.5 py-0.5 font-medium text-white active:bg-[#FF453A]/20"
                            >
                              <span>
                                S{idx + 1}: {entry.value}
                                {ex.trackingUnit === 'seconds' ? 's' : ''}
                              </span>
                              <Trash2 className="h-2.5 w-2.5 text-[#8E8E93]" />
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

      {/* Bottom Playback Bar */}
      <div className="ios-glass border-t border-white/[0.08] py-2.5 safe-bottom">
        <div className="duo-shell safe-x flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              setIsRunning((r) => !r)
            }}
            className={`flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[16px] text-[16px] font-semibold transition active:opacity-75 ${
              isRunning
                ? 'bg-[#1C1C1E] text-white'
                : 'bg-[#FF9F0A] text-black'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="h-4 w-4 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleFinishEarly}
            className="flex h-[52px] items-center justify-center gap-1.5 rounded-[16px] bg-[#30D158]/18 px-6 text-[15px] font-semibold text-[#30D158] transition active:bg-[#30D158]/30"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>End</span>
          </button>
        </div>
      </div>

      {/* iOS Alert Dialog for Exit */}
      {confirmExit && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-[24px] border border-white/[0.1] bg-[#1C1C1E] p-5 text-center">
            <h3 className="font-display text-[18px] font-semibold text-white">
              End Workout?
            </h3>
            <p className="mt-1 text-[13px] text-[#8E8E93]">
              Save your sets so far or discard this session.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleFinishEarly}
                className="flex h-12 items-center justify-center rounded-[14px] bg-[#30D158] text-[15px] font-semibold text-black"
              >
                Save &amp; Finish
              </button>
              <button
                type="button"
                onClick={handleDiscard}
                className="flex h-12 items-center justify-center rounded-[14px] bg-[#FF453A]/15 text-[15px] font-semibold text-[#FF453A]"
              >
                Discard Workout
              </button>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="flex h-12 items-center justify-center rounded-[14px] bg-[#2C2C2E] text-[15px] font-semibold text-white"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

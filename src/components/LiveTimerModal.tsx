import {
  AudioLines,
  BookmarkCheck,
  Check,
  FastForward,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
  Timer,
  Undo2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  formatDialShort,
  formatDialWeight,
  isAtMaxBowflexWeight,
  isAtMinBowflexWeight,
  isBowflexEquipment,
  stepBowflexWeight,
} from '../data/bowflex'
import type { CoachVoiceClipId } from '../data/coachVoiceClips'
import {
  getCoachVideoId,
  getDemoPosterUrl,
  getDemoVideoUrl,
} from '../data/demoVideos'
import { formatDuration } from '../data/schedule'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { useIsDesktop } from '../hooks/useIsDesktop'
import { useWakeLock } from '../hooks/useWakeLock'
import type {
  ActiveWorkoutCheckpoint,
  DayKind,
  DayOfWeek,
  ExerciseDefinition,
  ExerciseSessionSummary,
  SessionDurationMinutes,
  StrengthFormat,
  WorkoutSession,
} from '../types'
import {
  playCompletionFanfare,
  playCountdownBeep,
  playDialClick,
  playRestComplete,
  playTapTick,
  playTransitionChime,
  unlockAudio,
} from '../utils/audio'
import { clearActiveCheckpoint, saveActiveCheckpoint } from '../utils/storage'
import { CoachVoiceCallout } from './CoachVoiceCallout'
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
  onSelectWeight?: (exerciseId: string, weight: number) => void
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
  onComplete: (session: WorkoutSession) => void
  onSaveAndPause?: () => void
  onCancel: () => void
}

function CoachMomentVideo({
  videoId,
  ariaLabel,
  paused = false,
  onError,
}: {
  videoId: string
  ariaLabel: string
  paused?: boolean
  onError: (id: string) => void
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    el.muted = true
    if (paused) {
      el.pause()
      return
    }
    const playPromise = el.play()
    if (playPromise) {
      playPromise.catch(() => {
        // Autoplay may wait for user gesture in low-power mode; poster stays visible
      })
    }
  }, [videoId, paused])

  return (
    <video
      key={videoId}
      ref={videoRef}
      src={getDemoVideoUrl(videoId)}
      poster={getDemoPosterUrl(videoId)}
      autoPlay={!paused}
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
  onSelectWeight,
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
  onComplete,
  onSaveAndPause,
  onCancel,
}: LiveTimerModalProps) {
  useBodyScrollLock(true)
  const isDesktop = useIsDesktop()

  const rampUpTotal = includeRampUp ? 120 : 0
  const workTotal = includeRampUp
    ? Math.max(3, durationMinutes - 2) * 60
    : durationMinutes * 60
  const totalPlannedSec = rampUpTotal + workTotal

  const initialPhase: Phase = initialCheckpoint
    ? initialCheckpoint.phase
    : includeRampUp
      ? 'ramp-up'
      : 'work'
  const initialRemainingMs = initialCheckpoint
    ? initialCheckpoint.phaseRemainingMs
    : (includeRampUp ? rampUpTotal : workTotal) * 1000
  const initialElapsedSec = initialCheckpoint
    ? Math.min(totalPlannedSec, Math.max(0, initialCheckpoint.totalElapsedSec))
    : 0
  const initialRestMs = Math.max(0, initialCheckpoint?.restRemainingMs ?? 0)
  const initialEmomMinIdx =
    initialCheckpoint && initialCheckpoint.phase === 'work' && format === 'emom'
      ? Math.min(
          Math.max(1, Math.floor(workTotal / 60)) - 1,
          Math.floor(Math.max(0, workTotal - initialRemainingMs / 1000) / 60),
        )
      : 0

  const [phase, setPhase] = useState<Phase>(initialPhase)
  const [phaseRemainingMs, setPhaseRemainingMs] = useState<number>(initialRemainingMs)
  // Start paused when resuming from an interruption so user can get into position
  const [isRunning, setIsRunning] = useState<boolean>(!initialCheckpoint)
  const [totalElapsedSec, setTotalElapsedSec] = useState<number>(initialElapsedSec)

  const [restRemainingMs, setRestRemainingMs] = useState<number>(initialRestMs)
  const [manualSlot, setManualSlot] = useState<'A' | 'B'>(
    initialCheckpoint ? initialCheckpoint.manualSlot : 'A',
  )
  const [currentWeightA, setCurrentWeightA] = useState<number | undefined>(
    initialCheckpoint?.weightA ?? weightA,
  )
  const [currentWeightB, setCurrentWeightB] = useState<number | undefined>(
    initialCheckpoint?.weightB ?? weightB,
  )

  const [loggedEntries, setLoggedEntries] = useState<LoggedEntry[]>(
    initialCheckpoint ? initialCheckpoint.loggedEntries : [],
  )
  const [emomLoggedMinByEntry, setEmomLoggedMinByEntry] = useState<
    Record<string, number>
  >({})
  const [repInputBySlot, setRepInputBySlot] = useState<{ A: number; B: number }>({
    A: getSmartInitialReps(exerciseA, lastSummaryA),
    B: getSmartInitialReps(exerciseB, lastSummaryB),
  })
  const [confirmExit, setConfirmExit] = useState(false)
  // Default false on mobile during Work so Quick-Picks + Stepper + Log Set sit 100% above the fold
  const [showMobileCoachVideo, setShowMobileCoachVideo] = useState(false)
  const [failedCoachVideoIds, setFailedCoachVideoIds] = useState<Record<string, boolean>>(
    {},
  )
  const [coachCallout, setCoachCallout] = useState<{
    clipId: CoachVoiceClipId
    key: number
    context?: string
  } | null>(() =>
    !initialCheckpoint && includeRampUp && !muted && voiceCuesEnabled
      ? {
          clipId: 'voice-ramp-intro',
          key: 1,
          context: 'Check dials · 2m Ramp-Up',
        }
      : null,
  )

  const markCoachVideoFailed = (id: string) => {
    setFailedCoachVideoIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }))
  }

  // Refs as source of truth for tick handler (zero side effects inside setState updaters)
  const phaseRef = useRef<Phase>(initialPhase)
  const phaseRemainingMsRef = useRef<number>(initialRemainingMs)
  const totalElapsedSecRef = useRef<number>(initialElapsedSec)
  const restRemainingMsRef = useRef<number>(initialRestMs)
  const lastTickRef = useRef<number>(0)
  const lastCueRef = useRef<string>('')
  const lastVoiceCueRef = useRef<string>('')
  const lastEmomMinRef = useRef<number>(initialEmomMinIdx)
  const lastRestCueRef = useRef<string>('')
  const mutedRef = useRef<boolean>(muted)
  const voiceRef = useRef<boolean>(voiceCuesEnabled)
  const coachTriggerSeqRef = useRef<number>(1)
  const manualSlotRef = useRef<'A' | 'B'>(manualSlot)
  const wasRunningBeforeExitRef = useRef<boolean>(!initialCheckpoint)
  const completedOnceRef = useRef<boolean>(false)
  const loggedEntriesRef = useRef<LoggedEntry[]>(loggedEntries)
  const currentWeightARef = useRef<number | undefined>(currentWeightA)
  const currentWeightBRef = useRef<number | undefined>(currentWeightB)

  const triggerCoachClip = useCallback(
    (clipId: CoachVoiceClipId, context?: string) => {
      if (mutedRef.current || !voiceRef.current) return
      coachTriggerSeqRef.current += 1
      setCoachCallout({ clipId, key: coachTriggerSeqRef.current, context })
    },
    [],
  )

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    voiceRef.current = voiceCuesEnabled
  }, [voiceCuesEnabled])

  useEffect(() => {
    manualSlotRef.current = manualSlot
  }, [manualSlot])

  useEffect(() => {
    loggedEntriesRef.current = loggedEntries
  }, [loggedEntries])

  useEffect(() => {
    currentWeightARef.current = currentWeightA
  }, [currentWeightA])

  useEffect(() => {
    currentWeightBRef.current = currentWeightB
  }, [currentWeightB])

  const persistCheckpoint = useCallback(() => {
    const activePhase = phaseRef.current
    if (activePhase === 'finished') return
    saveActiveCheckpoint({
      dayOfWeek,
      dateKey,
      format,
      durationMinutes,
      includeRampUp,
      phase: activePhase,
      phaseRemainingMs: phaseRemainingMsRef.current,
      totalElapsedSec: totalElapsedSecRef.current,
      manualSlot: manualSlotRef.current,
      loggedEntries: loggedEntriesRef.current,
      exerciseAId: exerciseA.id,
      exerciseBId: exerciseB.id,
      weightA: currentWeightARef.current,
      weightB: currentWeightBRef.current,
      restRemainingMs: restRemainingMsRef.current,
      savedAt: Date.now(),
    })
  }, [
    dateKey,
    dayOfWeek,
    durationMinutes,
    exerciseA.id,
    exerciseB.id,
    format,
    includeRampUp,
  ])

  // Continuously persist active workout checkpoint for mid-workout interruption recovery
  const roundedRemainingSec = Math.ceil(phaseRemainingMs / 1000)
  const roundedRestSec = Math.ceil(restRemainingMs / 1000)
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
      exerciseAId: exerciseA.id,
      exerciseBId: exerciseB.id,
      weightA: currentWeightA,
      weightB: currentWeightB,
      restRemainingMs,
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
    roundedRestSec,
    manualSlot,
    loggedEntries,
    exerciseA.id,
    exerciseB.id,
    currentWeightA,
    currentWeightB,
  ])

  const buildSession = useCallback((): WorkoutSession => {
    const entries = loggedEntriesRef.current
    const setsA = entries.filter((e) => e.slot === 'A').map((e) => e.value)
    const setsB = entries.filter((e) => e.slot === 'B').map((e) => e.value)

    const exercises: ExerciseSessionSummary[] = [
      {
        exerciseId: exerciseA.id,
        weight: isBowflexEquipment(exerciseA.equipment)
          ? currentWeightARef.current
          : undefined,
        sets: setsA,
        totalValue: setsA.reduce((acc, v) => acc + v, 0),
        trackingUnit: exerciseA.trackingUnit,
      },
      {
        exerciseId: exerciseB.id,
        weight: isBowflexEquipment(exerciseB.equipment)
          ? currentWeightBRef.current
          : undefined,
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
      durationSeconds: Math.min(
        totalPlannedSec,
        Math.max(1, Math.round(totalElapsedSecRef.current)),
      ),
      exercises,
    }
  }, [
    dateKey,
    dayKind,
    dayOfWeek,
    dayTitle,
    exerciseA.equipment,
    exerciseA.id,
    exerciseA.trackingUnit,
    exerciseB.equipment,
    exerciseB.id,
    exerciseB.trackingUnit,
    format,
    totalPlannedSec,
  ])

  const openExitDialog = useCallback(() => {
    wasRunningBeforeExitRef.current = isRunning
    setIsRunning(false)
    setCoachCallout(null)
    setConfirmExit(true)
  }, [isRunning])

  const closeExitDialog = useCallback(() => {
    setConfirmExit(false)
    if (phaseRef.current !== 'finished') {
      setIsRunning(wasRunningBeforeExitRef.current)
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (confirmExit) {
        closeExitDialog()
      } else {
        openExitDialog()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [confirmExit, closeExitDialog, openExitDialog])

  const { isLocked } = useWakeLock(isRunning && phase !== 'finished')

  // Pure ref-driven interval tick — zero audio/voice/phase side effects inside setState updaters
  useEffect(() => {
    if (!isRunning || phase === 'finished') return
    lastTickRef.current = Date.now()

    const id = window.setInterval(() => {
      const now = Date.now()
      const rawDelta = Math.max(0, now - lastTickRef.current)
      lastTickRef.current = now

      const curPhase = phaseRef.current
      if (curPhase === 'finished') return

      const maxRemainingWorkoutMs =
        curPhase === 'ramp-up'
          ? phaseRemainingMsRef.current + workTotal * 1000
          : phaseRemainingMsRef.current
      const clampedDelta = Math.max(0, Math.min(rawDelta, maxRemainingWorkoutMs))

      if (curPhase === 'ramp-up') {
        const prevMs = phaseRemainingMsRef.current
        const prevSec = Math.ceil(prevMs / 1000)
        const nextMs = Math.max(0, prevMs - clampedDelta)
        const nextSec = Math.ceil(nextMs / 1000)
        const consumedMs = Math.min(prevMs, clampedDelta)
        totalElapsedSecRef.current = Math.min(
          totalPlannedSec,
          totalElapsedSecRef.current + consumedMs / 1000,
        )

        const startExName =
          format === 'density' && manualSlotRef.current === 'B'
            ? exerciseB.shortName
            : exerciseA.shortName

        if (prevSec > 10 && nextSec <= 10 && nextMs > 0) {
          const voiceKey = 'ramp-10'
          if (lastVoiceCueRef.current !== voiceKey) {
            lastVoiceCueRef.current = voiceKey
            triggerCoachClip('voice-ten-seconds', `Up First: ${startExName}`)
          }
        }
        if (nextSec >= 1 && nextSec <= 3 && nextMs > 0) {
          const cueKey = `ramp-${nextSec}`
          if (lastCueRef.current !== cueKey) {
            lastCueRef.current = cueKey
            playCountdownBeep(mutedRef.current)
          }
        }

        if (nextMs === 0) {
          const cueKey = 'ramp-done'
          if (lastCueRef.current !== cueKey) {
            lastCueRef.current = cueKey
            playTransitionChime(mutedRef.current)
            triggerCoachClip('voice-go-work', `Go! ${startExName}`)
          }
          phaseRef.current = 'work'
          phaseRemainingMsRef.current = workTotal * 1000
          setPhase('work')
          setPhaseRemainingMs(workTotal * 1000)
        } else {
          phaseRemainingMsRef.current = nextMs
          setPhaseRemainingMs(nextMs)
        }

        setTotalElapsedSec(totalElapsedSecRef.current)
        return
      }

      // WORK PHASE
      const prevMs = phaseRemainingMsRef.current
      const prevSec = Math.ceil(prevMs / 1000)
      const nextMs = Math.max(0, prevMs - clampedDelta)
      const nextSec = Math.ceil(nextMs / 1000)
      const consumedMs = Math.min(prevMs, clampedDelta)
      totalElapsedSecRef.current = Math.min(
        totalPlannedSec,
        totalElapsedSecRef.current + consumedMs / 1000,
      )

      if (format === 'emom') {
        const totalMins = Math.max(1, Math.floor(workTotal / 60))
        const prevElapsedWorkSec = Math.max(0, workTotal - prevMs / 1000)
        const nextElapsedWorkSec = Math.max(0, workTotal - nextMs / 1000)
        const prevMinIdx = Math.min(
          totalMins - 1,
          Math.floor(prevElapsedWorkSec / 60),
        )
        const currentMinIdx = Math.min(
          totalMins - 1,
          Math.floor(nextElapsedWorkSec / 60),
        )
        const prevSecInMin = Math.ceil((prevMinIdx + 1) * 60 - prevElapsedWorkSec)
        const secInMinuteRemaining = Math.ceil(
          (currentMinIdx + 1) * 60 - nextElapsedWorkSec,
        )

        if (nextMs > 0) {
          if (currentMinIdx > lastEmomMinRef.current) {
            lastEmomMinRef.current = currentMinIdx
            const nextMinNum = currentMinIdx + 1
            const activeExName =
              nextMinNum % 2 === 1 ? exerciseA.shortName : exerciseB.shortName
            playTransitionChime(mutedRef.current)
            triggerCoachClip(
              'voice-switch-minute',
              `Min ${nextMinNum} · ${activeExName}`,
            )
          } else if (
            prevMinIdx === currentMinIdx &&
            prevSecInMin > 10 &&
            secInMinuteRemaining <= 10 &&
            nextMs > 12000 &&
            currentMinIdx < totalMins - 1
          ) {
            const voiceKey = `emom-10-${currentMinIdx}`
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              const upcomingMin = currentMinIdx + 2
              const upcomingName =
                upcomingMin % 2 === 1 ? exerciseA.shortName : exerciseB.shortName
              triggerCoachClip('voice-ten-seconds', `Up Next: ${upcomingName}`)
            }
          } else if (
            currentMinIdx === totalMins - 1 &&
            prevSec > 10 &&
            nextSec <= 10
          ) {
            const voiceKey = 'emom-final-10'
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              triggerCoachClip('voice-final-ten', 'Final 10 seconds!')
            }
          } else if (secInMinuteRemaining >= 1 && secInMinuteRemaining <= 3) {
            const cueKey = `emom-${currentMinIdx}-${secInMinuteRemaining}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
        }
      } else {
        const halfwaySec = Math.floor(workTotal / 2)
        if (nextMs > 0) {
          if (halfwaySec >= 60 && prevSec > halfwaySec && nextSec <= halfwaySec) {
            const voiceKey = 'density-halfway'
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              triggerCoachClip('voice-halfway', 'Halfway · Keep form crisp')
            }
          } else if (prevSec > 10 && nextSec <= 10) {
            const voiceKey = 'density-final-10'
            if (lastVoiceCueRef.current !== voiceKey) {
              lastVoiceCueRef.current = voiceKey
              triggerCoachClip('voice-final-ten', 'Final 10 seconds!')
            }
          }
          if (nextSec >= 1 && nextSec <= 3) {
            const cueKey = `density-end-${nextSec}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
        }
      }

      if (nextMs === 0) {
        phaseRemainingMsRef.current = 0
        phaseRef.current = 'finished'
        setPhaseRemainingMs(0)
        setPhase('finished')
        setIsRunning(false)
        setCoachCallout(null)
        setTotalElapsedSec(totalElapsedSecRef.current)

        const cueKey = 'work-done'
        if (lastCueRef.current !== cueKey) {
          lastCueRef.current = cueKey
          playCompletionFanfare(mutedRef.current)
        }

        if (!completedOnceRef.current) {
          completedOnceRef.current = true
          clearActiveCheckpoint()
          onComplete(buildSession())
        }
        return
      }

      phaseRemainingMsRef.current = nextMs
      setPhaseRemainingMs(nextMs)
      setTotalElapsedSec(totalElapsedSecRef.current)

      // Density Rest countdown (ref-driven)
      if (restRemainingMsRef.current > 0) {
        const prevRest = restRemainingMsRef.current
        const nextRest = Math.max(0, prevRest - clampedDelta)
        restRemainingMsRef.current = nextRest
        const restSec = Math.ceil(nextRest / 1000)

        if (restSec >= 1 && restSec <= 3 && nextRest > 0) {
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
            triggerCoachClip('voice-rest-done', `Next Set: ${nextExName}`)
          }
        }
        setRestRemainingMs(nextRest)
      }
    }, 100)

    return () => window.clearInterval(id)
  }, [
    buildSession,
    exerciseA.shortName,
    exerciseB.shortName,
    format,
    isRunning,
    onComplete,
    phase,
    totalPlannedSec,
    triggerCoachClip,
    workTotal,
  ])

  const totalWorkMinutes = Math.max(1, Math.round(workTotal / 60))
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
  const activeWeight = activeSlot === 'A' ? currentWeightA : currentWeightB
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

  const initialResumedSetsA = useMemo(
    () =>
      initialCheckpoint
        ? initialCheckpoint.loggedEntries.filter((e) => e.slot === 'A').length
        : 0,
    [initialCheckpoint],
  )
  const initialResumedSetsB = useMemo(
    () =>
      initialCheckpoint
        ? initialCheckpoint.loggedEntries.filter((e) => e.slot === 'B').length
        : 0,
    [initialCheckpoint],
  )

  // Determine which EMOM minutes have a logged set (tracks live sets cleanly + restores checkpoint minutes)
  const loggedEmomMinuteSet = useMemo(() => {
    const mins = new Set<number>(Object.values(emomLoggedMinByEntry))
    const resumedMaxMin = initialEmomMinIdx + 1
    const restoredA = Math.min(setsA.length, initialResumedSetsA)
    const restoredB = Math.min(setsB.length, initialResumedSetsB)
    for (let i = 0; i < restoredA; i += 1) {
      const m = i * 2 + 1
      if (m <= resumedMaxMin && m <= totalWorkMinutes) mins.add(m)
    }
    for (let i = 0; i < restoredB; i += 1) {
      const m = i * 2 + 2
      if (m <= resumedMaxMin && m <= totalWorkMinutes) mins.add(m)
    }
    return mins
  }, [
    emomLoggedMinByEntry,
    initialEmomMinIdx,
    initialResumedSetsA,
    initialResumedSetsB,
    setsA.length,
    setsB.length,
    totalWorkMinutes,
  ])

  const currentEmomMinLogged =
    phase === 'work' && format === 'emom' && loggedEmomMinuteSet.has(emomMinuteNumber)

  const handleSkipRampUp = () => {
    unlockAudio()
    const startExName =
      format === 'density' && manualSlotRef.current === 'B'
        ? exerciseB.shortName
        : exerciseA.shortName
    playTransitionChime(muted)
    triggerCoachClip('voice-go-work', `Go! ${startExName}`)
    lastCueRef.current = 'ramp-skipped'
    phaseRef.current = 'work'
    phaseRemainingMsRef.current = workTotal * 1000
    setPhase('work')
    setPhaseRemainingMs(workTotal * 1000)
  }

  const handleLogSet = () => {
    unlockAudio()
    playTapTick(muted)
    const entryId = `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const nextEntry: LoggedEntry = {
      id: entryId,
      slot: activeSlot,
      value: activeInputValue,
    }
    loggedEntriesRef.current = [...loggedEntriesRef.current, nextEntry]
    setLoggedEntries(loggedEntriesRef.current)

    if (format === 'emom' && phase === 'work') {
      setEmomLoggedMinByEntry((prev) => ({
        ...prev,
        [entryId]: emomMinuteNumber,
      }))
    }

    if (format === 'density' && phase === 'work') {
      const nextSlot = manualSlotRef.current === 'A' ? 'B' : 'A'
      manualSlotRef.current = nextSlot
      setManualSlot(nextSlot)
      if (autoRestOnLog) {
        lastRestCueRef.current = ''
        restRemainingMsRef.current = restTimerSeconds * 1000
        setRestRemainingMs(restTimerSeconds * 1000)
      }
    }
  }

  const handleUndoLastSet = () => {
    if (loggedEntriesRef.current.length === 0) return
    unlockAudio()
    playTapTick(muted)
    const removed = loggedEntriesRef.current[loggedEntriesRef.current.length - 1]
    const nextEntries = loggedEntriesRef.current.slice(0, -1)
    loggedEntriesRef.current = nextEntries
    setLoggedEntries(nextEntries)
    if (removed) {
      setEmomLoggedMinByEntry((prev) => {
        if (!(removed.id in prev)) return prev
        const copy = { ...prev }
        delete copy[removed.id]
        return copy
      })
    }
  }

  const handleStepActiveWeight = (direction: -1 | 1) => {
    if (!isBowflexEquipment(activeExercise.equipment) || activeWeight === undefined) return
    const next = stepBowflexWeight(activeExercise.equipment, activeWeight, direction)
    if (next === activeWeight) return
    playDialClick(muted)
    if (activeSlot === 'A') {
      currentWeightARef.current = next
      setCurrentWeightA(next)
    } else {
      currentWeightBRef.current = next
      setCurrentWeightB(next)
    }
    onSelectWeight?.(activeExercise.id, next)
  }

  const handleStartRest = () => {
    unlockAudio()
    playTapTick(muted)
    lastRestCueRef.current = ''
    restRemainingMsRef.current = restTimerSeconds * 1000
    setRestRemainingMs(restTimerSeconds * 1000)
  }

  const handleAddRest15s = () => {
    unlockAudio()
    playTapTick(muted)
    lastRestCueRef.current = ''
    const next = Math.min(180_000, restRemainingMsRef.current + 15_000)
    restRemainingMsRef.current = next
    setRestRemainingMs(next)
  }

  const handleSkipRest = () => {
    unlockAudio()
    playTapTick(muted)
    restRemainingMsRef.current = 0
    setRestRemainingMs(0)
  }

  const handleFinishEarly = () => {
    if (completedOnceRef.current) return
    completedOnceRef.current = true
    unlockAudio()
    playCompletionFanfare(muted)
    phaseRef.current = 'finished'
    setIsRunning(false)
    setCoachCallout(null)
    clearActiveCheckpoint()
    onComplete(buildSession())
  }

  const handleSaveAndPause = () => {
    setCoachCallout(null)
    setIsRunning(false)
    persistCheckpoint()
    if (onSaveAndPause) {
      onSaveAndPause()
    } else {
      onCancel()
    }
  }

  const handleDiscard = () => {
    setCoachCallout(null)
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

  const restCoachVideoId = getCoachVideoId('rest-recover')
  const readyCoachVideoId = getCoachVideoId('ready')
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

  const rampUpStartSlot: 'A' | 'B' =
    format === 'density' ? manualSlot : 'A'
  const rampUpStartExercise = rampUpStartSlot === 'A' ? exerciseA : exerciseB

  const activeBowflexEquip = isBowflexEquipment(activeExercise.equipment)
    ? activeExercise.equipment
    : null
  const activeAtMinWeight =
    activeBowflexEquip !== null && activeWeight !== undefined
      ? isAtMinBowflexWeight(activeBowflexEquip, activeWeight)
      : false
  const activeAtMaxWeight =
    activeBowflexEquip !== null && activeWeight !== undefined
      ? isAtMaxBowflexWeight(activeBowflexEquip, activeWeight)
      : false

  const weightStepperPill =
    activeBowflexEquip && activeWeight !== undefined ? (
      <div className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#2C2C2E] p-0.5">
        <button
          type="button"
          disabled={activeAtMinWeight}
          onClick={() => handleStepActiveWeight(-1)}
          aria-label={`Decrease ${activeExercise.shortName} dial weight`}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-white transition active:bg-white/[0.2] disabled:opacity-25"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="font-rounded px-1.5 text-[12px] font-semibold text-[#FF9F0A] tabular-nums">
          {isDesktop
            ? formatDialWeight(activeExercise, activeWeight)
            : formatDialShort(activeExercise, activeWeight)}
        </span>
        <button
          type="button"
          disabled={activeAtMaxWeight}
          onClick={() => handleStepActiveWeight(1)}
          aria-label={`Increase ${activeExercise.shortName} dial weight`}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF9F0A] text-black transition active:opacity-75 disabled:opacity-25"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
        </button>
      </div>
    ) : null

  const emomMinuteStrip =
    phase === 'work' && format === 'emom' ? (
      <div className="ios-card px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex flex-1 items-center gap-1"
            aria-label={`EMOM minute ${emomMinuteNumber} of ${totalWorkMinutes}`}
          >
            {Array.from({ length: totalWorkMinutes }, (_, i) => {
              const minNum = i + 1
              const isCurrent = minNum === emomMinuteNumber
              const isPast = minNum < emomMinuteNumber
              const isLogged = loggedEmomMinuteSet.has(minNum)
              const isSlotA = minNum % 2 === 1
              return (
                <div
                  key={minNum}
                  className={`flex h-6 flex-1 items-center justify-center rounded-full text-[10px] font-bold tabular-nums transition ${
                    isCurrent
                      ? isLogged
                        ? 'bg-[#30D158] text-black ring-2 ring-[#30D158]/40'
                        : isSlotA
                          ? 'bg-[#FF9F0A] text-black ring-2 ring-[#FF9F0A]/40'
                          : 'bg-[#64D2FF] text-black ring-2 ring-[#64D2FF]/40'
                      : isLogged
                        ? 'bg-[#30D158]/22 text-[#30D158]'
                        : isPast
                          ? 'bg-white/[0.08] text-[#8E8E93]'
                          : 'bg-[#2C2C2E] text-[#8E8E93]/70'
                  }`}
                >
                  {isLogged && !isCurrent ? (
                    <Check className="h-3 w-3 stroke-[3]" />
                  ) : (
                    minNum
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {currentEmomMinLogged && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-[10px] bg-[#30D158]/14 px-2.5 py-1.5 text-[12px] font-semibold text-[#30D158]">
            <span className="truncate">
              {emomMinuteNumber < totalWorkMinutes
                ? `Set Logged ✓ · Rest ${formatDuration(emomMinuteSecLeft)} until ${nextExercise.shortName}`
                : `Set Logged ✓ · ${formatDuration(emomMinuteSecLeft)} to finish`}
            </span>
          </div>
        )}
      </div>
    ) : null

  const densityRestCard =
    phase === 'work' && format === 'density' ? (
      <div className="ios-card p-3">
        {restSecondsLeft > 0 ? (
          <div className="space-y-2.5">
            {!isDesktop && showRestCoachVideo && (
              <div className="relative h-[92px] w-full overflow-hidden rounded-[12px] border border-[#30D158]/35 bg-[#111113]">
                <CoachMomentVideo
                  videoId={restCoachVideoId}
                  ariaLabel="Active recovery studio coach breathing guide"
                  paused={!isRunning}
                  onError={markCoachVideoFailed}
                />
                <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-full border border-[#30D158]/35 bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-[#30D158] backdrop-blur-md">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#30D158]" />
                  <span>Active Recovery · Breathe</span>
                </span>
                <span className="font-rounded pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded-full border border-[#30D158]/40 bg-[#30D158]/20 px-2 py-0.5 text-[11px] font-bold text-[#30D158] tabular-nums backdrop-blur-md">
                  <Timer className="h-3 w-3" />
                  <span>{formatDuration(restSecondsLeft)}</span>
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Timer className="h-5 w-5 text-[#30D158]" />
                <div>
                  <div className="text-[11px] font-medium text-[#8E8E93]">
                    Rest · Next: {activeExercise.shortName}
                  </div>
                  <div className="font-rounded text-[22px] font-bold leading-none text-[#30D158] tabular-nums">
                    {formatDuration(restSecondsLeft)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddRest15s}
                  className="flex h-10 items-center rounded-full bg-[#2C2C2E] px-3 text-[12px] font-semibold text-[#64D2FF] tabular-nums active:bg-[#3A3A3C]"
                >
                  +15s
                </button>
                <button
                  type="button"
                  onClick={handleStartRest}
                  aria-label="Reset rest timer"
                  className="flex h-10 items-center gap-1 rounded-full bg-[#2C2C2E] px-3 text-[12px] font-semibold text-white active:bg-[#3A3A3C]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
                <button
                  type="button"
                  onClick={handleSkipRest}
                  className="flex h-10 items-center rounded-full bg-[#30D158] px-4 text-[13px] font-semibold text-black active:opacity-75"
                >
                  Go
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleStartRest}
              className="flex h-10 flex-1 items-center justify-center gap-2 rounded-[12px] bg-[#30D158]/15 text-[13px] font-semibold text-[#30D158] transition active:bg-[#30D158]/25 md:h-11 md:text-[14px]"
            >
              <Timer className="h-4 w-4" />
              <span>Start {restTimerSeconds}s Rest</span>
            </button>
            <button
              type="button"
              onClick={onToggleAutoRest}
              title="Automatically start rest timer when tapping Log Set"
              className={`flex h-10 shrink-0 items-center rounded-[12px] px-3 text-[12px] font-semibold transition md:h-11 ${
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
    ) : null

  const quickTapLoggerCard =
    phase === 'work' ? (
      <div className="ios-card p-3 md:p-3.5">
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
        <div className="mt-2 grid grid-cols-4 gap-1.5 md:mt-2.5">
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
        <div className="mt-2 flex items-center gap-2 md:mt-2.5">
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

        {/* Non-Destructive Logged Set Chips + Dedicated Undo Last */}
        {loggedEntries.length > 0 && (
          <div className="mt-2.5 space-y-1.5 border-t border-white/[0.08] pt-2.5 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#8E8E93]">
                Logged ({loggedEntries.length}{' '}
                {loggedEntries.length === 1 ? 'set' : 'sets'})
              </span>
              <button
                type="button"
                onClick={handleUndoLastSet}
                className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[#2C2C2E] px-3 py-1 text-[11px] font-semibold text-[#FF9F0A] transition active:bg-[#3A3A3C]"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Undo Last</span>
              </button>
            </div>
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
                    <span
                      key={entry.id}
                      className="inline-flex items-center rounded-full bg-[#2C2C2E] px-2.5 py-0.5 font-medium text-white tabular-nums"
                    >
                      S{idx + 1}: {entry.value}
                      {ex.trackingUnit === 'seconds' ? 's' : ''}
                    </span>
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </div>
    ) : null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Live Workout Timer — ${dayTitle}`}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      {/* Apple-Clean Top Navigation Bar */}
      <div className="duo-shell safe-x flex items-center justify-between gap-2 border-b border-white/[0.08] py-2 safe-top md:py-2.5">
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
          <div className="truncate text-[14px] font-semibold text-white md:text-[15px]">
            {dayTitle}
          </div>
        </div>

        <div className="flex items-center gap-1.5 md:gap-2">
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              if (voiceCuesEnabled) setCoachCallout(null)
              onToggleVoiceCues()
            }}
            aria-label={
              voiceCuesEnabled
                ? 'Disable Live Coach video cues'
                : 'Enable Live Coach video cues'
            }
            title={voiceCuesEnabled ? 'Coach Video On' : 'Coach Video Off'}
            className={`flex h-9 items-center gap-1.5 rounded-full bg-[#1C1C1E] px-2.5 text-[12px] font-semibold transition active:bg-[#2C2C2E] md:h-10 md:px-3 ${
              voiceCuesEnabled && !muted ? 'text-[#64D2FF]' : 'text-[#8E8E93]'
            }`}
          >
            <AudioLines className="h-4 w-4" />
            <span className="hidden sm:inline">Voice</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!muted) {
                setCoachCallout(null)
              } else {
                unlockAudio()
              }
              onToggleMute()
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className={`flex h-9 w-9 items-center justify-center rounded-full bg-[#1C1C1E] transition active:bg-[#2C2C2E] md:h-10 md:w-10 ${
              muted ? 'text-[#8E8E93]' : 'text-[#30D158]'
            }`}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={openExitDialog}
            aria-label="Exit workout"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1C1C1E] text-[#8E8E93] transition active:bg-[#2C2C2E] md:h-10 md:w-10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Content: Conditionally mount ONLY Desktop OR Mobile tree (1 video decoder max!) */}
      <div className="duo-shell safe-x flex-1 overflow-y-auto py-2.5 md:flex md:items-center">
        {isDesktop ? (
          /* ==================== DESKTOP / UNFOLDED 2-PANE SPLIT ==================== */
          <div className="duo-book-grid w-full items-center">
            {/* LEFT PANE: Circular Ring Timer + Live Coach Video Stage */}
            <div className="flex w-full flex-col items-center justify-center gap-3">
              <div className="flex w-full items-center gap-4">
                <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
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
                      className={`font-rounded text-[42px] font-bold leading-none tracking-tight tabular-nums ${
                        phase === 'work' && format === 'emom' && emomMinuteSecLeft <= 3
                          ? 'text-[#FF9F0A]'
                          : 'text-white'
                      }`}
                    >
                      {phase === 'work' && format === 'emom'
                        ? formatDuration(emomMinuteSecLeft)
                        : formatDuration(workRemainingSec)}
                    </div>
                    <div className="mt-1 text-[12px] font-medium text-[#8E8E93] tabular-nums">
                      {phase === 'ramp-up'
                        ? 'Warm-Up'
                        : format === 'emom'
                          ? `${formatDuration(workRemainingSec)} left`
                          : 'Remaining'}
                    </div>
                  </div>
                </div>

                {/* Desktop Side Status Column */}
                <div className="flex min-w-0 flex-1 flex-col items-start justify-center">
                  {phase === 'ramp-up' ? (
                    <div className="space-y-2 text-left">
                      <span className="inline-flex items-center rounded-full bg-[#64D2FF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#64D2FF]">
                        Warm-Up · Up First {rampUpStartSlot}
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
              </div>

              {/* Desktop Live Coach Looping Video Stage */}
              <div className="relative w-full">
                {showRestCoachVideo ? (
                  <div className="relative aspect-video w-full overflow-hidden rounded-[16px] border border-[#30D158]/35 bg-[#111113] shadow-[0_0_24px_rgba(48,209,88,0.14)] transition-all duration-300">
                    <CoachMomentVideo
                      videoId={restCoachVideoId}
                      ariaLabel="Active recovery studio coach breathing guide"
                      paused={!isRunning}
                      onError={markCoachVideoFailed}
                    />
                    <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex items-center gap-1.5 rounded-full border border-[#30D158]/35 bg-black/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#30D158] backdrop-blur-md">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#30D158]" />
                      <span>Active Recovery · Breathe</span>
                    </div>
                    <div className="font-rounded pointer-events-none absolute top-2 right-2.5 z-10 inline-flex items-center gap-1 rounded-full border border-[#30D158]/40 bg-[#30D158]/20 px-2.5 py-0.5 text-[12px] font-bold text-[#30D158] tabular-nums backdrop-blur-md">
                      <Timer className="h-3 w-3" />
                      <span>{formatDuration(restSecondsLeft)}</span>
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
                      paused={!isRunning}
                      onError={markCoachVideoFailed}
                    />
                    <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex items-center gap-1.5 rounded-full border border-[#FF9F0A]/40 bg-[#FF9F0A]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF9F0A] backdrop-blur-md">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF9F0A]" />
                      <span>Coach Ready · Ramp-Up</span>
                    </div>
                    <div className="pointer-events-none absolute bottom-2 left-2.5 z-10 max-w-[70%] truncate rounded-full border border-white/[0.1] bg-black/55 px-2.5 py-0.5 text-[10px] font-medium text-white/80 backdrop-blur-md">
                      Up First · {rampUpStartSlot}:{' '}
                      <span className="font-semibold text-white">
                        {rampUpStartExercise.shortName}
                      </span>
                    </div>
                  </div>
                ) : (
                  <>
                    <ExerciseAnimation
                      exercise={activeExercise}
                      liveCoach
                      expandable={false}
                    />
                    <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex max-w-[64%] items-center gap-1.5 rounded-full border border-white/[0.12] bg-black/60 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: ringStrokeColor }}
                      />
                      <span className="shrink-0 text-white/75">
                        {phase === 'ramp-up'
                          ? `Up First · ${rampUpStartSlot}`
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

            {/* RIGHT PANE: Active Exercise + Weight Stepper + EMOM Strip / Rest + Quick-Tap Logger */}
            <div className="space-y-3">
              <div className="ios-card p-4">
                {(format === 'density' || phase === 'ramp-up') && (
                  <div className="mb-3 grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                    {(['A', 'B'] as const).map((slot) => {
                      const ex = slot === 'A' ? exerciseA : exerciseB
                      const active = activeSlot === slot
                      const slotPrefix =
                        phase === 'ramp-up' && format === 'emom'
                          ? `Preview ${slot}`
                          : slot
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            manualSlotRef.current = slot
                            setManualSlot(slot)
                          }}
                          className={`min-h-10 rounded-[9px] px-2 text-[12px] font-semibold transition ${
                            active ? 'bg-[#48484A] text-white' : 'text-[#8E8E93]'
                          }`}
                        >
                          {slotPrefix} · {ex.shortName}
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
                      ? format === 'emom' && activeSlot === 'B'
                        ? 'Preview · Exercise B (Starts Min 2)'
                        : `Up First · Exercise ${activeSlot}`
                      : `Active · Exercise ${activeSlot}`}
                  </div>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <h2 className="font-display truncate text-[22px] font-bold leading-tight text-white">
                    {activeExercise.name}
                  </h2>
                  {weightStepperPill}
                </div>

                {phase === 'ramp-up' && showReadyCoachVideo && (
                  <div className="mt-2.5">
                    <ExerciseAnimation
                      exercise={activeExercise}
                      compact
                      expandable={false}
                      mediaHeightClass="h-[132px]"
                    />
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {activeExercise.cues.map((cue) => (
                    <span
                      key={cue}
                      className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-[#EBEBF5]/80"
                    >
                      {cue}
                    </span>
                  ))}
                </div>
              </div>

              {emomMinuteStrip}
              {densityRestCard}
              {quickTapLoggerCard}
            </div>
          </div>
        ) : (
          /* ==================== MOBILE / FOLDED ABOVE-THE-FOLD LAYOUT ==================== */
          <div className="space-y-2.5">
            {phase === 'ramp-up' ? (
              /* Ramp-Up Mobile Layout */
              <>
                <div className="ios-card flex items-center gap-3.5 p-3">
                  <div className="relative flex h-[108px] w-[108px] shrink-0 items-center justify-center">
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
                      <div className="font-rounded text-[28px] font-bold leading-none tracking-tight text-white tabular-nums">
                        {formatDuration(workRemainingSec)}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#8E8E93]">
                        Warm-Up
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <span className="inline-flex items-center rounded-full bg-[#64D2FF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#64D2FF]">
                      Up First · {rampUpStartSlot} ({rampUpStartExercise.shortName})
                    </span>
                    <p className="text-[12px] leading-snug text-[#8E8E93]">
                      Confirm dials are locked and complete 3–5 light prep reps.
                    </p>
                    <button
                      type="button"
                      onClick={handleSkipRampUp}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FF9F0A] px-3.5 text-[12px] font-semibold text-black transition active:opacity-75"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      <span>Skip Ramp-Up</span>
                    </button>
                  </div>
                </div>

                <div className="ios-card p-3">
                  <div className="mb-2 grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                    {(['A', 'B'] as const).map((slot) => {
                      const ex = slot === 'A' ? exerciseA : exerciseB
                      const active = activeSlot === slot
                      const slotPrefix = format === 'emom' ? `Preview ${slot}` : slot
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            manualSlotRef.current = slot
                            setManualSlot(slot)
                          }}
                          className={`min-h-9 rounded-[9px] px-2 text-[12px] font-semibold transition ${
                            active ? 'bg-[#48484A] text-white' : 'text-[#8E8E93]'
                          }`}
                        >
                          {slotPrefix} · {ex.shortName}
                        </button>
                      )
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        className={`text-[11px] font-semibold ${
                          activeSlot === 'A' ? 'text-[#FF9F0A]' : 'text-[#30D158]'
                        }`}
                      >
                        {format === 'emom' && activeSlot === 'B'
                          ? 'Preview · Exercise B (Min 2)'
                          : `Up First · Exercise ${activeSlot}`}
                      </div>
                      <h2 className="font-display truncate text-[18px] font-bold leading-tight text-white">
                        {activeExercise.name}
                      </h2>
                    </div>
                    {weightStepperPill}
                  </div>

                  <div className="mt-2">
                    <ExerciseAnimation
                      exercise={activeExercise}
                      compact
                      expandable={false}
                      mediaHeightClass="h-[132px]"
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeExercise.cues.map((cue) => (
                      <span
                        key={cue}
                        className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#EBEBF5]/80"
                      >
                        {cue}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              /* Work Phase Mobile Layout — Engineered 100% Above-the-Fold for 466x678 */
              <>
                <div className="ios-card p-3">
                  {format === 'density' && (
                    <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                      {(['A', 'B'] as const).map((slot) => {
                        const ex = slot === 'A' ? exerciseA : exerciseB
                        const active = activeSlot === slot
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => {
                              manualSlotRef.current = slot
                              setManualSlot(slot)
                            }}
                            className={`min-h-9 rounded-[9px] px-2 text-[12px] font-semibold transition ${
                              active ? 'bg-[#48484A] text-white' : 'text-[#8E8E93]'
                            }`}
                          >
                            {slot} · {ex.shortName}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {/* Compact Ring + Active Exercise Header Side-by-Side */}
                  <div className="flex items-center gap-3">
                    <div className="relative flex h-[92px] w-[92px] shrink-0 items-center justify-center">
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
                          strokeWidth="13"
                        />
                        <circle
                          cx="104"
                          cy="104"
                          r={ringRadius}
                          fill="none"
                          stroke={ringStrokeColor}
                          strokeWidth="13"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringStrokeDashoffset}
                          className="transition-[stroke-dashoffset,stroke] duration-150"
                        />
                      </svg>
                      <div className="relative text-center">
                        <div
                          className={`font-rounded text-[24px] font-bold leading-none tracking-tight tabular-nums ${
                            format === 'emom' && emomMinuteSecLeft <= 3
                              ? 'text-[#FF9F0A]'
                              : 'text-white'
                          }`}
                        >
                          {format === 'emom'
                            ? formatDuration(emomMinuteSecLeft)
                            : formatDuration(workRemainingSec)}
                        </div>
                        <div className="mt-0.5 text-[9px] font-medium text-[#8E8E93] tabular-nums">
                          {format === 'emom'
                            ? `${formatDuration(workRemainingSec)} left`
                            : 'Left'}
                        </div>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`truncate text-[11px] font-semibold ${
                            activeSlot === 'A'
                              ? isCore
                                ? 'text-[#FF9F0A]'
                                : 'text-[#64D2FF]'
                              : isCore
                                ? 'text-[#30D158]'
                                : 'text-[#0A84FF]'
                          }`}
                        >
                          Active · {activeSlot}
                          {format === 'emom'
                            ? ` · Next: ${nextExercise.shortName}`
                            : ''}
                        </span>
                      </div>

                      <h2 className="font-display truncate text-[18px] font-bold leading-tight text-white">
                        {activeExercise.name}
                      </h2>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {weightStepperPill}
                        <button
                          type="button"
                          onClick={() => setShowMobileCoachVideo((v) => !v)}
                          aria-pressed={showMobileCoachVideo}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition active:opacity-75 ${
                            showMobileCoachVideo
                              ? 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
                              : 'bg-[#2C2C2E] text-[#EBEBF5]/85'
                          }`}
                        >
                          {showMobileCoachVideo ? (
                            <>
                              <VideoOff className="h-3.5 w-3.5" />
                              <span>Hide Video</span>
                            </>
                          ) : (
                            <>
                              <Video className="h-3.5 w-3.5 text-[#FF9F0A]" />
                              <span>Show Form Video</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Optional 1-Tap Form Video Drawer (Off by Default on Mobile Work) */}
                  {showMobileCoachVideo && !showRestCoachVideo && (
                    <div className="mt-2.5">
                      <ExerciseAnimation
                        exercise={activeExercise}
                        compact
                        expandable={false}
                        mediaHeightClass="h-[116px]"
                      />
                    </div>
                  )}
                </div>

                {emomMinuteStrip}
                {densityRestCard}
                {quickTapLoggerCard}
              </>
            )}
          </div>
        )}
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

      <CoachVoiceCallout
        clipId={coachCallout?.clipId ?? null}
        triggerKey={coachCallout?.key ?? 0}
        contextLabel={coachCallout?.context}
        muted={muted}
        voiceCuesEnabled={voiceCuesEnabled}
        mobilePosition="bottom"
        onDismiss={() => setCoachCallout(null)}
      />

      {/* iOS Alert Dialog for Exit (Timer Paused While Open) */}
      {confirmExit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="End Workout"
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-xs rounded-[24px] border border-white/[0.1] bg-[#1C1C1E] p-5 text-center">
            <h3 className="font-display text-[18px] font-semibold text-white">
              Workout Paused
            </h3>
            <p className="mt-1 text-[13px] text-[#8E8E93]">
              Pause and resume later from Today, finish early, or discard.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleSaveAndPause}
                className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[#FF9F0A] text-[15px] font-semibold text-black active:opacity-80"
              >
                <BookmarkCheck className="h-4 w-4" />
                <span>Save &amp; Pause for Later</span>
              </button>
              <button
                type="button"
                onClick={handleFinishEarly}
                className="flex h-12 items-center justify-center rounded-[14px] bg-[#30D158] text-[15px] font-semibold text-black active:opacity-80"
              >
                Save &amp; Finish
              </button>
              <button
                type="button"
                onClick={handleDiscard}
                className="flex h-12 items-center justify-center rounded-[14px] bg-[#FF453A]/15 text-[15px] font-semibold text-[#FF453A] active:bg-[#FF453A]/25"
              >
                Discard Workout
              </button>
              <button
                type="button"
                onClick={closeExitDialog}
                className="flex h-12 items-center justify-center rounded-[14px] bg-[#2C2C2E] text-[15px] font-semibold text-white active:bg-[#3A3A3C]"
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

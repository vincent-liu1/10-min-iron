import {
  AudioLines,
  Bike,
  Check,
  FastForward,
  Flame,
  Pause,
  Play,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CoachVoiceClipId } from '../data/coachVoiceClips'
import { getDemoPosterUrl, getDemoVideoUrl } from '../data/demoVideos'
import { getExercise, THURSDAY_ABS_FINISHERS } from '../data/exercises'
import { formatDuration } from '../data/schedule'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { useWakeLock } from '../hooks/useWakeLock'
import type {
  AbsFinisherId,
  BikeMode,
  DayKind,
  DayOfWeek,
  WorkoutSession,
} from '../types'
import {
  playCompletionFanfare,
  playCountdownBeep,
  playRecoverCue,
  playSprintCue,
  playTransitionChime,
  unlockAudio,
} from '../utils/audio'
import { CoachVoiceCallout } from './CoachVoiceCallout'
import { ExerciseAnimation } from './ExerciseAnimation'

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
      cue: 'Easy cadence · Build warmth in legs',
      durationSec: 120,
    },
  ]

  for (let round = 1; round <= 6; round += 1) {
    segments.push({
      id: `sprint-${round}`,
      kind: 'sprint',
      label: `Sprint ${round} of 6`,
      cue: 'Hard effort · Push resistance & cadence',
      durationSec: 20,
      roundNumber: round,
    })
    segments.push({
      id: `recover-${round}`,
      kind: 'recover',
      label: `Easy Spin ${round} of 6`,
      cue: 'Dial back & catch your breath',
      durationSec: 40,
      roundNumber: round,
    })
  }

  segments.push({
    id: 'cooldown',
    kind: 'cooldown',
    label: 'Cool-Down',
    cue: 'Flush legs · Slow nasal breathing',
    durationSec: 120,
  })

  return segments
}

interface BikeTimerModalProps {
  scheduledDay: DayOfWeek
  dateKey: string
  initialMode: BikeMode
  includeAbsFinisher?: boolean
  dayKind?: DayKind
  standaloneAbsOnly?: boolean
  defaultAbsFinisher: AbsFinisherId
  muted: boolean
  onToggleMute: () => void
  voiceCuesEnabled: boolean
  onToggleVoiceCues: () => void
  onComplete: (session: WorkoutSession) => void
  onCancel: () => void
}

type Stage = 'bike' | 'bike-done' | 'abs-finisher' | 'abs-done'

export function BikeTimerModal({
  scheduledDay,
  dateKey,
  initialMode,
  includeAbsFinisher = true,
  dayKind = 'optional',
  standaloneAbsOnly = false,
  defaultAbsFinisher,
  muted,
  onToggleMute,
  voiceCuesEnabled,
  onToggleVoiceCues,
  onComplete,
  onCancel,
}: BikeTimerModalProps) {
  useBodyScrollLock(true)

  const [stage, setStage] = useState<Stage>(standaloneAbsOnly ? 'abs-finisher' : 'bike')
  const [bikeMode] = useState<BikeMode>(initialMode)
  const [selectedFinisher, setSelectedFinisher] =
    useState<AbsFinisherId>(defaultAbsFinisher)

  const segments = useMemo(() => buildHiitSegments(), [])
  const totalBikeSec = 600
  const absTotalSec = 120

  const [elapsedMs, setElapsedMs] = useState<number>(0)
  const [absRemainingMs, setAbsRemainingMs] = useState<number>(absTotalSec * 1000)
  const [bikeCompletedSec, setBikeCompletedSec] = useState<number>(0)
  const [skippedWarmupSec, setSkippedWarmupSec] = useState<number>(0)
  const [isRunning, setIsRunning] = useState<boolean>(true)
  const [confirmExit, setConfirmExit] = useState<boolean>(false)
  const [failedBikeVideoIds, setFailedBikeVideoIds] = useState<Record<string, boolean>>({})
  const [coachCallout, setCoachCallout] = useState<{
    clipId: CoachVoiceClipId
    key: number
    context?: string
  } | null>(null)

  const bikeVideoRef = useRef<HTMLVideoElement | null>(null)
  const stageRef = useRef<Stage>(standaloneAbsOnly ? 'abs-finisher' : 'bike')
  const elapsedMsRef = useRef<number>(0)
  const absRemainingMsRef = useRef<number>(absTotalSec * 1000)
  const bikeCompletedSecRef = useRef<number>(0)
  const skippedWarmupSecRef = useRef<number>(0)
  const wasRunningBeforeExitRef = useRef<boolean>(true)
  const selectedFinisherRef = useRef<AbsFinisherId>(defaultAbsFinisher)
  const lastTickRef = useRef<number>(0)
  const lastCueRef = useRef<string>('')
  const lastVoiceCueRef = useRef<string>('')
  const lastSegmentRef = useRef<string>('warmup')
  const mutedRef = useRef<boolean>(muted)
  const voiceRef = useRef<boolean>(voiceCuesEnabled)
  const coachTriggerSeqRef = useRef<number>(0)
  const finishedOnceRef = useRef<boolean>(false)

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
    selectedFinisherRef.current = selectedFinisher
  }, [selectedFinisher])

  const { isLocked } = useWakeLock(isRunning && stage !== 'bike-done' && stage !== 'abs-done')

  const getCurrentHiitSegment = useCallback(
    (elapsedSec: number) => {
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
    },
    [segments],
  )

  const saveSession = useCallback(
    (withAbsFinisher: boolean, absDurationOverride?: number) => {
      if (finishedOnceRef.current) return
      finishedOnceRef.current = true

      const finisherId = selectedFinisherRef.current
      const absSec = withAbsFinisher
        ? (absDurationOverride ??
          Math.max(1, Math.round(absTotalSec - absRemainingMsRef.current / 1000)))
        : 0
      const bikeSec = standaloneAbsOnly
        ? 0
        : Math.max(
            bikeCompletedSecRef.current,
            Math.round(Math.max(0, elapsedMsRef.current / 1000 - skippedWarmupSecRef.current)),
          )

      const finisherMeta = THURSDAY_ABS_FINISHERS.find((f) => f.id === finisherId)

      const session: WorkoutSession = {
        id: `bike-${Date.now()}`,
        dateKey,
        completedAt: Date.now(),
        scheduledDay,
        sessionKind: standaloneAbsOnly
          ? 'bonus-strength'
          : dayKind === 'core'
            ? 'core'
            : 'bonus-bike',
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
        absFinisherId: withAbsFinisher ? finisherId : undefined,
        absFinisherSeconds: withAbsFinisher ? absSec : undefined,
        exercises: withAbsFinisher
          ? [
              {
                exerciseId: finisherId,
                sets: [
                  finisherId === 'dead-bugs'
                    ? Math.max(1, Math.round(absSec / 4))
                    : absSec,
                ],
                totalValue:
                  finisherId === 'dead-bugs'
                    ? Math.max(1, Math.round(absSec / 4))
                    : absSec,
                trackingUnit: finisherId === 'dead-bugs' ? 'reps' : 'seconds',
              },
            ]
          : [],
      }

      onComplete(session)
    },
    [absTotalSec, bikeMode, dateKey, dayKind, onComplete, scheduledDay, standaloneAbsOnly],
  )

  const openExitDialog = useCallback(() => {
    wasRunningBeforeExitRef.current = isRunning
    setIsRunning(false)
    setCoachCallout(null)
    setConfirmExit(true)
  }, [isRunning])

  const closeExitDialog = useCallback(() => {
    setConfirmExit(false)
    if (stageRef.current !== 'bike-done' && stageRef.current !== 'abs-done') {
      setIsRunning(wasRunningBeforeExitRef.current)
    }
  }, [])

  // Escape key pauses & opens exit confirmation (or closes it cleanly)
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

  // Pure ref-driven timer tick (all audio/voice & transitions happen outside setState updaters)
  useEffect(() => {
    if (!isRunning || stage === 'bike-done' || stage === 'abs-done') return
    lastTickRef.current = Date.now()

    const id = window.setInterval(() => {
      const now = Date.now()
      const delta = Math.max(0, now - lastTickRef.current)
      lastTickRef.current = now

      if (stageRef.current === 'bike') {
        const prevMs = elapsedMsRef.current
        const nextMs = Math.min(totalBikeSec * 1000, prevMs + delta)
        elapsedMsRef.current = nextMs

        const prevElapsedSec = prevMs / 1000
        const nextElapsedSec = nextMs / 1000

        if (bikeMode === 'hiit') {
          const prevSeg = getCurrentHiitSegment(prevElapsedSec)
          const current = getCurrentHiitSegment(nextElapsedSec)
          const prevSegRemCeil = Math.ceil(prevSeg.segRemaining)
          const segRemCeil = Math.ceil(current.segRemaining)

          if (lastSegmentRef.current !== current.segment.id && nextMs < totalBikeSec * 1000) {
            lastSegmentRef.current = current.segment.id
            if (current.segment.kind === 'sprint') {
              playSprintCue(mutedRef.current)
              const round = current.segment.roundNumber ?? 1
              triggerCoachClip('voice-bike-sprint', `Sprint ${round} of 6 · Push!`)
            } else if (current.segment.kind === 'recover') {
              playRecoverCue(mutedRef.current)
              triggerCoachClip('voice-bike-recover', '40s Easy Spin')
            } else if (current.segment.kind === 'cooldown') {
              playRecoverCue(mutedRef.current)
              triggerCoachClip('voice-bike-cooldown', '2-Min Cool-Down')
            }
          } else if (
            prevSeg.segment.kind === 'warmup' &&
            current.segment.kind === 'warmup' &&
            prevSegRemCeil > 10 &&
            segRemCeil <= 10
          ) {
            const vKey = 'hiit-warmup-10'
            if (lastVoiceCueRef.current !== vKey) {
              lastVoiceCueRef.current = vKey
              triggerCoachClip('voice-bike-sprint-prep', 'Sprint 1 coming up')
            }
          } else if (segRemCeil >= 1 && segRemCeil <= 3 && nextMs < totalBikeSec * 1000) {
            const cueKey = `hiit-${current.segment.id}-${segRemCeil}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
        } else {
          const prevRemCeil = Math.ceil((totalBikeSec * 1000 - prevMs) / 1000)
          const remCeil = Math.ceil((totalBikeSec * 1000 - nextMs) / 1000)
          if (prevRemCeil > 300 && remCeil <= 300 && nextMs < totalBikeSec * 1000) {
            const vKey = 'steady-half'
            if (lastVoiceCueRef.current !== vKey) {
              lastVoiceCueRef.current = vKey
              triggerCoachClip('voice-halfway', 'Halfway · 5:00 left')
            }
          }
          if (remCeil >= 1 && remCeil <= 3 && nextMs < totalBikeSec * 1000) {
            const cueKey = `steady-${remCeil}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playCountdownBeep(mutedRef.current)
            }
          }
        }

        setElapsedMs(nextMs)

        if (nextMs >= totalBikeSec * 1000) {
          const cueKey = 'bike-complete'
          if (lastCueRef.current !== cueKey) {
            lastCueRef.current = cueKey
            playCompletionFanfare(mutedRef.current)
            if (includeAbsFinisher) {
              triggerCoachClip('voice-bike-complete', 'Ride Complete!')
            }
          }
          const completedSec = Math.max(
            1,
            Math.round(totalBikeSec - skippedWarmupSecRef.current),
          )
          bikeCompletedSecRef.current = completedSec
          setBikeCompletedSec(completedSec)
          setIsRunning(false)

          if (!includeAbsFinisher) {
            setCoachCallout(null)
            stageRef.current = 'abs-done'
            setStage('abs-done')
            saveSession(false)
          } else {
            stageRef.current = 'bike-done'
            setStage('bike-done')
          }
        }
      } else if (stageRef.current === 'abs-finisher') {
        const prevMs = absRemainingMsRef.current
        const nextMs = Math.max(0, prevMs - delta)
        absRemainingMsRef.current = nextMs

        const prevRemSec = Math.ceil(prevMs / 1000)
        const remSec = Math.ceil(nextMs / 1000)

        for (const mark of [90, 60, 30] as const) {
          if (prevRemSec > mark && remSec <= mark && nextMs > 0) {
            const cueKey = `abs-mark-${mark}`
            if (lastCueRef.current !== cueKey) {
              lastCueRef.current = cueKey
              playTransitionChime(mutedRef.current)
              triggerCoachClip(
                'voice-abs-checkin',
                `${mark === 60 ? '1:00' : `${mark}s`} Left · Stay Braced`,
              )
            }
            break
          }
        }
        if (remSec >= 1 && remSec <= 3 && nextMs > 0) {
          const cueKey = `abs-end-${remSec}`
          if (lastCueRef.current !== cueKey) {
            lastCueRef.current = cueKey
            playCountdownBeep(mutedRef.current)
          }
        }

        setAbsRemainingMs(nextMs)

        if (nextMs === 0) {
          playCompletionFanfare(mutedRef.current)
          setCoachCallout(null)
          stageRef.current = 'abs-done'
          setIsRunning(false)
          setStage('abs-done')
          saveSession(true, absTotalSec)
        }
      }
    }, 100)

    return () => window.clearInterval(id)
  }, [
    absTotalSec,
    bikeMode,
    getCurrentHiitSegment,
    includeAbsFinisher,
    isRunning,
    saveSession,
    stage,
    totalBikeSec,
    triggerCoachClip,
  ])

  const handleLaunchAbsFinisher = () => {
    unlockAudio()
    setCoachCallout(null)
    playTransitionChime(muted)
    lastCueRef.current = ''
    absRemainingMsRef.current = absTotalSec * 1000
    stageRef.current = 'abs-finisher'
    setAbsRemainingMs(absTotalSec * 1000)
    setStage('abs-finisher')
    setIsRunning(true)
  }

  const handleSkipWarmUp = () => {
    unlockAudio()
    const currentElapsedSec = elapsedMsRef.current / 1000
    if (currentElapsedSec < 120) {
      const nextSkipped = skippedWarmupSecRef.current + Math.max(0, 120 - currentElapsedSec)
      skippedWarmupSecRef.current = nextSkipped
      setSkippedWarmupSec(nextSkipped)
    }
    elapsedMsRef.current = 120 * 1000
    lastSegmentRef.current = 'sprint-1'
    lastCueRef.current = ''
    setElapsedMs(120 * 1000)
    playSprintCue(muted)
    triggerCoachClip('voice-bike-sprint', 'Sprint 1 of 6 · Push!')
  }

  const elapsedSec = elapsedMs / 1000
  const actualRiddenSec = Math.max(0, elapsedSec - skippedWarmupSec)
  const absElapsedSec = Math.max(0, absTotalSec - absRemainingMs / 1000)
  const canSaveProgress =
    stage === 'bike-done'
      ? true
      : stage === 'bike'
        ? actualRiddenSec >= 5
        : standaloneAbsOnly
          ? absElapsedSec >= 5
          : bikeCompletedSec + absElapsedSec >= 5

  const remainingBikeSec = Math.ceil(totalBikeSec - elapsedSec)
  const hiitState = getCurrentHiitSegment(elapsedSec)
  const isSprintPhase = bikeMode === 'hiit' && hiitState.segment.kind === 'sprint'
  const bikeVideoId = isSprintPhase ? 'stationary-bike-sprint' : 'stationary-bike-steady'
  const bikeVideoFailed = Boolean(failedBikeVideoIds[bikeVideoId])

  // Sync bike video play/pause with timer running state
  useEffect(() => {
    if (stage !== 'bike' || bikeVideoFailed) return
    const el = bikeVideoRef.current
    if (!el) return
    el.muted = true
    if (isRunning) {
      const playPromise = el.play()
      if (playPromise) {
        playPromise.catch(() => {
          // Poster stays visible if autoplay is deferred
        })
      }
    } else {
      el.pause()
    }
  }, [stage, bikeVideoId, isRunning, bikeVideoFailed])
  const finisherMeta =
    THURSDAY_ABS_FINISHERS.find((f) => f.id === selectedFinisher) ??
    THURSDAY_ABS_FINISHERS[0]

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
      ? '#30D158'
      : bikeMode === 'hiit'
        ? hiitState.segment.kind === 'sprint'
          ? '#FF9F0A'
          : hiitState.segment.kind === 'recover'
            ? '#30D158'
            : hiitState.segment.kind === 'warmup'
              ? '#64D2FF'
              : '#0A84FF'
        : '#0A84FF'

  const phaseTextColor: Record<BikeSegment['kind'], string> = {
    warmup: 'text-[#64D2FF]',
    sprint: 'text-[#FF9F0A]',
    recover: 'text-[#30D158]',
    cooldown: 'text-[#0A84FF]',
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Stationary Bike Timer"
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      {/* Top Bar */}
      <div className="duo-shell safe-x flex items-center justify-between gap-2 border-b border-white/[0.08] py-2.5 safe-top">
        <div>
          <div className="flex items-center gap-2 text-[12px] font-semibold">
            <span className="text-[#64D2FF]">
              {stage === 'abs-finisher'
                ? '2-Min Abs Finisher'
                : bikeMode === 'hiit'
                  ? 'Bike HIIT'
                  : 'Steady Spin'}
            </span>
            {isLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#30D158]">
                <Sun className="h-3 w-3" /> Awake
              </span>
            )}
          </div>
          <div className="text-[15px] font-semibold text-white">
            {stage === 'abs-finisher'
              ? finisherMeta.label
              : bikeMode === 'hiit'
                ? '2m Warm · 6× 20s/40s · 2m Cool'
                : '10-Min Zone 2 Spin'}
          </div>
        </div>

        <div className="flex items-center gap-2">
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
              if (!muted) {
                setCoachCallout(null)
              } else {
                unlockAudio()
              }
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
            onClick={openExitDialog}
            aria-label="Close bike timer"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1C1C1E] text-[#8E8E93] transition active:bg-[#2C2C2E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="duo-shell safe-x flex flex-1 flex-col justify-center gap-4 overflow-y-auto py-4">
        {stage === 'bike' && (
          <div className="duo-book-grid w-full md:items-center">
            {/* LEFT PANE */}
            <div className="space-y-4">
              {bikeMode === 'hiit' ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#8E8E93] tabular-nums">
                    <span>Elapsed {formatDuration(elapsedSec)}</span>
                    <span>Left {formatDuration(remainingBikeSec)}</span>
                  </div>
                  <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-[#1C1C1E]">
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
                          ? 'bg-[#FF9F0A]'
                          : seg.kind === 'recover'
                            ? 'bg-[#30D158]'
                            : seg.kind === 'warmup'
                              ? 'bg-[#64D2FF]'
                              : 'bg-[#0A84FF]'

                      return (
                        <div
                          key={seg.id}
                          style={{ width: `${widthPct}%` }}
                          className="relative h-full overflow-hidden rounded-sm bg-[#2C2C2E]"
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
                  <div className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-[#8E8E93] tabular-nums">
                    <span>Steady Spin</span>
                    <span>{Math.round((elapsedSec / totalBikeSec) * 100)}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C1C1E]">
                    <div
                      className="h-full bg-[#0A84FF] transition-all duration-150"
                      style={{ width: `${(elapsedSec / totalBikeSec) * 100}%` }}
                    />
                  </div>
                </div>
              )}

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
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="108"
                      cy="108"
                      r={bikeRingRadius}
                      fill="none"
                      stroke={bikeRingStroke}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={bikeRingCirc}
                      strokeDashoffset={bikeRingOffset}
                      className="transition-[stroke-dashoffset,stroke] duration-150"
                    />
                  </svg>

                  <div className="relative text-center">
                    <div
                      className={`font-rounded text-[42px] font-bold leading-none tracking-tight tabular-nums sm:text-[50px] ${
                        bikeMode === 'hiit' && hiitState.segment.kind === 'sprint'
                          ? 'text-[#FF9F0A]'
                          : 'text-white'
                      }`}
                    >
                      {bikeMode === 'hiit'
                        ? formatDuration(Math.ceil(hiitState.segRemaining))
                        : formatDuration(remainingBikeSec)}
                    </div>
                    <div className="mt-1.5 text-[12px] font-medium text-[#8E8E93] tabular-nums">
                      {bikeMode === 'hiit'
                        ? `${formatDuration(remainingBikeSec)} left`
                        : 'Zone 2'}
                    </div>
                  </div>
                </div>

                {bikeMode === 'hiit' && hiitState.segment.kind === 'warmup' && (
                  <button
                    type="button"
                    onClick={handleSkipWarmUp}
                    className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#FF9F0A] px-4 text-[13px] font-semibold text-black transition active:opacity-75"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    <span>Skip Warm-Up</span>
                  </button>
                )}
              </div>
            </div>

            {/* RIGHT PANE: Pixel-Locked Peloton/Fitness+ Live Bike Stage & Interval Cue */}
            <div className="space-y-3">
              <div className="ios-card overflow-hidden p-3 sm:p-4">
                <div className="relative aspect-video w-full overflow-hidden rounded-[14px] border border-white/[0.06] bg-[#111113]">
                  {!bikeVideoFailed ? (
                    <video
                      key={bikeVideoId}
                      ref={bikeVideoRef}
                      src={getDemoVideoUrl(bikeVideoId)}
                      poster={getDemoPosterUrl(bikeVideoId)}
                      autoPlay
                      loop
                      muted
                      playsInline
                      preload="auto"
                      onError={() =>
                        setFailedBikeVideoIds((prev) => ({
                          ...prev,
                          [bikeVideoId]: true,
                        }))
                      }
                      aria-label={
                        isSprintPhase
                          ? 'Stationary bike standing sprint climb'
                          : 'Stationary bike steady seated spin'
                      }
                      className="pointer-events-none h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1C1C1E] via-[#121214] to-black px-5 text-center">
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-full ${
                          isSprintPhase
                            ? 'bg-[#FF9F0A]/20 text-[#FF9F0A]'
                            : 'bg-[#64D2FF]/20 text-[#64D2FF]'
                        }`}
                      >
                        {isSprintPhase ? (
                          <Flame className="h-6 w-6 fill-current" />
                        ) : (
                          <Bike className="h-6 w-6" />
                        )}
                      </div>
                      <div className="font-display mt-2 text-[15px] font-bold text-white">
                        {isSprintPhase ? 'Standing Sprint Climb' : 'Seated Zone 2 Cadence'}
                      </div>
                    </div>
                  )}
                  <span
                    className={`pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide backdrop-blur-md ${
                      isSprintPhase
                        ? 'border-[#FF9F0A]/40 bg-[#FF9F0A]/25 text-[#FF9F0A]'
                        : 'border-white/[0.12] bg-black/55 text-[#64D2FF]'
                    }`}
                  >
                    {isSprintPhase && <Flame className="h-3 w-3 fill-current" />}
                    <span>
                      {isSprintPhase ? 'Sprint · Standing Climb' : 'Seated · Zone 2'}
                    </span>
                  </span>
                </div>

                <div className="mt-3 text-center">
                  {bikeMode === 'hiit' ? (
                    <>
                      <div
                        className={`inline-flex items-center justify-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide ${
                          phaseTextColor[hiitState.segment.kind]
                        }`}
                      >
                        {hiitState.segment.kind === 'sprint' && (
                          <Flame className="h-3.5 w-3.5 fill-current" />
                        )}
                        <span>{hiitState.segment.label}</span>
                      </div>
                      <p className="font-display mt-1 text-[18px] font-bold leading-snug text-white sm:text-[20px]">
                        {hiitState.segment.cue}
                      </p>
                      {hiitState.index < segments.length - 1 && (
                        <p className="mt-1.5 text-[12px] text-[#8E8E93]">
                          Up Next: {segments[hiitState.index + 1].label} (
                          {formatDuration(segments[hiitState.index + 1].durationSec)})
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="text-[12px] font-semibold uppercase tracking-wide text-[#64D2FF]">
                        Steady Spin
                      </div>
                      <p className="font-display mt-1 text-[18px] font-bold leading-snug text-white sm:text-[20px]">
                        Conversational pace · Smooth 75–90 RPM
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {stage === 'bike-done' && (
          <div className="mx-auto my-auto w-full max-w-md space-y-5 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#30D158]/20 text-[#30D158]">
              <Check className="h-8 w-8 stroke-[2.8]" />
            </div>
            <div>
              <h2 className="font-display text-[26px] font-bold text-white">
                Ride Complete
              </h2>
              <p className="mt-1 text-[14px] text-[#8E8E93]">
                Add the optional 2-minute abs finisher?
              </p>
            </div>

            <div className="ios-card p-4 text-left">
              <div className="text-[12px] font-medium text-[#8E8E93]">
                2-Min Abs Finisher
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                {THURSDAY_ABS_FINISHERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFinisher(f.id)}
                    className={`min-h-10 rounded-[9px] px-1.5 text-[11px] font-semibold leading-tight ${
                      selectedFinisher === f.id
                        ? 'bg-[#48484A] text-white'
                        : 'text-[#8E8E93]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[12px] text-[#8E8E93]">{finisherMeta.cue}</p>

              <button
                type="button"
                onClick={handleLaunchAbsFinisher}
                className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-[16px] bg-[#0A84FF] text-[16px] font-semibold text-white active:opacity-75"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start 2-Min {finisherMeta.label}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => saveSession(false)}
              className="flex h-[52px] w-full items-center justify-center rounded-[16px] bg-[#1C1C1E] text-[15px] font-semibold text-[#30D158] active:bg-[#2C2C2E]"
            >
              Skip Abs &amp; Save Ride
            </button>
          </div>
        )}

        {stage === 'abs-finisher' && (
          <div className="duo-book-grid w-full md:items-center">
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
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="108"
                    cy="108"
                    r={bikeRingRadius}
                    fill="none"
                    stroke="#30D158"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={bikeRingCirc}
                    strokeDashoffset={bikeRingOffset}
                    className="transition-[stroke-dashoffset] duration-150"
                  />
                </svg>

                <div className="relative text-center">
                  <div className="font-rounded text-[42px] font-bold leading-none tracking-tight text-white tabular-nums sm:text-[50px]">
                    {formatDuration(Math.ceil(absRemainingMs / 1000))}
                  </div>
                  <div className="mt-1.5 text-[12px] font-medium text-[#8E8E93]">
                    30s Chimes
                  </div>
                </div>
              </div>
            </div>

            <div className="ios-card space-y-3 p-4 text-center">
              <ExerciseAnimation
                exercise={getExercise(selectedFinisher)}
                liveCoach
                expandable={false}
              />
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-[#30D158]">
                  Core Finisher
                </div>
                <h2 className="font-display mt-0.5 text-[22px] font-bold text-white">
                  {finisherMeta.label}
                </h2>
                <p className="mt-1 text-[13px] text-[#8E8E93]">
                  {finisherMeta.cue}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      {stage !== 'bike-done' && (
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
                  : 'bg-[#0A84FF] text-white'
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
              onClick={() => {
                unlockAudio()
                if (!canSaveProgress) {
                  openExitDialog()
                  return
                }
                if (stage === 'bike') {
                  const completedSec = Math.max(1, Math.round(actualRiddenSec))
                  bikeCompletedSecRef.current = completedSec
                  setBikeCompletedSec(completedSec)
                  setIsRunning(false)
                  if (!includeAbsFinisher) {
                    setCoachCallout(null)
                    playCompletionFanfare(muted)
                    saveSession(false)
                  } else {
                    stageRef.current = 'bike-done'
                    setStage('bike-done')
                  }
                } else {
                  setCoachCallout(null)
                  playCompletionFanfare(muted)
                  saveSession(true)
                }
              }}
              className="flex h-[52px] items-center justify-center gap-1.5 rounded-[16px] bg-[#30D158]/18 px-6 text-[15px] font-semibold text-[#30D158] active:bg-[#30D158]/30"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              <span>End</span>
            </button>
          </div>
        </div>
      )}

      <CoachVoiceCallout
        clipId={coachCallout?.clipId ?? null}
        triggerKey={coachCallout?.key ?? 0}
        contextLabel={coachCallout?.context}
        muted={muted}
        voiceCuesEnabled={voiceCuesEnabled}
        onDismiss={() => setCoachCallout(null)}
      />

      {confirmExit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="End Bike Session"
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-xs rounded-[24px] border border-white/[0.1] bg-[#1C1C1E] p-5 text-center">
            <h3 className="font-display text-[18px] font-semibold text-white">
              End Bike Session?
            </h3>
            <p className="mt-1 text-[13px] text-[#8E8E93]">
              {canSaveProgress
                ? 'Save your progress or discard this ride.'
                : 'Timer paused. Ride at least 5 seconds to save.'}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {canSaveProgress && (
                <button
                  type="button"
                  onClick={() => saveSession(stage === 'abs-finisher')}
                  className="flex h-12 items-center justify-center rounded-[14px] bg-[#30D158] text-[15px] font-semibold text-black"
                >
                  Save &amp; Exit
                </button>
              )}
              <button
                type="button"
                onClick={onCancel}
                className="flex h-12 items-center justify-center rounded-[14px] bg-[#FF453A]/15 text-[15px] font-semibold text-[#FF453A]"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={closeExitDialog}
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

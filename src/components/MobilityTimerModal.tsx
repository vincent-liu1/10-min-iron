import {
  AudioLines,
  Check,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MOBILITY_STEP_VOICE_CLIP,
  type CoachVoiceClipId,
} from '../data/coachVoiceClips'
import { getDemoPosterUrl, getDemoVideoUrl } from '../data/demoVideos'
import { MOBILITY_ROUTINES } from '../data/mobility'
import { formatDuration } from '../data/schedule'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { useWakeLock } from '../hooks/useWakeLock'
import type { MobilityRoutineKind } from '../types'
import {
  playCompletionFanfare,
  playCountdownBeep,
  playTapTick,
  playTransitionChime,
  unlockAudio,
} from '../utils/audio'
import { CoachVoiceCallout } from './CoachVoiceCallout'

export interface MobilityTimerModalProps {
  kind: MobilityRoutineKind
  muted: boolean
  onToggleMute: () => void
  voiceCuesEnabled: boolean
  onToggleVoiceCues: () => void
  onClose: () => void
}

const RING_RADIUS = 86
const RING_CIRCUMFERENCE = Number((2 * Math.PI * RING_RADIUS).toFixed(2))
const COMPLETE_RING_RADIUS = 30
const COMPLETE_RING_CIRCUMFERENCE = Number(
  (2 * Math.PI * COMPLETE_RING_RADIUS).toFixed(2),
)

export function MobilityTimerModal({
  kind,
  muted,
  onToggleMute,
  voiceCuesEnabled,
  onToggleVoiceCues,
  onClose,
}: MobilityTimerModalProps) {
  useBodyScrollLock(true)

  const routine = MOBILITY_ROUTINES[kind]
  const isWarmup = kind === 'warmup'
  const accentHex = routine.accentHex

  const [stepIndex, setStepIndex] = useState<number>(0)
  const [stepRemainingMs, setStepRemainingMs] = useState<number>(
    routine.steps[0].durationSec * 1000,
  )
  const [isRunning, setIsRunning] = useState<boolean>(true)
  const [isComplete, setIsComplete] = useState<boolean>(false)
  const [failedVideoIds, setFailedVideoIds] = useState<Record<string, boolean>>({})
  const [coachCallout, setCoachCallout] = useState<{
    clipId: CoachVoiceClipId
    key: number
    context?: string
  } | null>(() => {
    if (muted || !voiceCuesEnabled) return null
    const firstStep = routine.steps[0]
    const clipId = firstStep ? MOBILITY_STEP_VOICE_CLIP[firstStep.id] : undefined
    if (!clipId) return null
    return {
      clipId,
      key: 1,
      context: `Step 1/${routine.steps.length} · ${firstStep.shortLabel}`,
    }
  })

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const stepIndexRef = useRef<number>(0)
  const stepRemainingMsRef = useRef<number>(routine.steps[0].durationSec * 1000)
  const lastTickRef = useRef<number>(0)
  const lastCountdownKeyRef = useRef<string>('')
  const mutedRef = useRef<boolean>(muted)
  const voiceRef = useRef<boolean>(voiceCuesEnabled)
  const coachTriggerSeqRef = useRef<number>(1)

  const triggerCoachClip = useCallback(
    (clipId: CoachVoiceClipId, context?: string) => {
      if (mutedRef.current || !voiceRef.current) return
      coachTriggerSeqRef.current += 1
      setCoachCallout({ clipId, key: coachTriggerSeqRef.current, context })
    },
    [],
  )

  const currentStep = routine.steps[stepIndex] ?? routine.steps[0]
  const nextStep =
    stepIndex < routine.steps.length - 1 ? routine.steps[stepIndex + 1] : null

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    voiceRef.current = voiceCuesEnabled
  }, [voiceCuesEnabled])

  // Escape pauses first if actively running, or closes when paused / complete
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (isRunning && !isComplete) {
        setIsRunning(false)
      } else {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isRunning, isComplete, onClose])

  // Sync studio loop video play/pause with timer state across step transitions
  const videoUnavailable = Boolean(failedVideoIds[currentStep.videoId])
  useEffect(() => {
    if (isComplete || videoUnavailable) return
    const el = videoRef.current
    if (!el) return
    el.muted = true
    if (isRunning) {
      const playPromise = el.play()
      if (playPromise) {
        playPromise.catch(() => {
          // Autoplay may wait for user gesture in low-power mode; poster stays visible
        })
      }
    } else {
      el.pause()
    }
  }, [currentStep.videoId, isComplete, videoUnavailable, isRunning])

  const { isLocked } = useWakeLock(isRunning && !isComplete)

  // High-precision interval countdown preserving step overflow ms across background/screen locks
  useEffect(() => {
    if (!isRunning || isComplete) return
    lastTickRef.current = Date.now()

    const id = window.setInterval(() => {
      const now = Date.now()
      const delta = Math.max(0, now - lastTickRef.current)
      lastTickRef.current = now

      let remainingDelta = delta
      let idx = stepIndexRef.current
      let rem = stepRemainingMsRef.current
      let advanced = false
      let finished = false

      while (remainingDelta > 0) {
        if (rem > remainingDelta) {
          rem -= remainingDelta
          remainingDelta = 0
        } else {
          remainingDelta -= rem
          if (idx < routine.steps.length - 1) {
            idx += 1
            rem = routine.steps[idx].durationSec * 1000
            advanced = true
          } else {
            rem = 0
            remainingDelta = 0
            finished = true
          }
        }
      }

      if (finished) {
        stepIndexRef.current = idx
        stepRemainingMsRef.current = 0
        setStepIndex(idx)
        setStepRemainingMs(0)
        setIsRunning(false)
        setIsComplete(true)
        playCompletionFanfare(mutedRef.current)
        triggerCoachClip('voice-mobility-complete', 'Mobility Complete!')
        return
      }

      if (advanced) {
        const nextStepItem = routine.steps[idx]
        stepIndexRef.current = idx
        stepRemainingMsRef.current = rem
        lastCountdownKeyRef.current = ''
        setStepIndex(idx)
        setStepRemainingMs(rem)
        playTransitionChime(mutedRef.current)
        const stepClipId = MOBILITY_STEP_VOICE_CLIP[nextStepItem.id]
        if (stepClipId) {
          triggerCoachClip(
            stepClipId,
            `Step ${idx + 1}/${routine.steps.length} · ${nextStepItem.shortLabel}`,
          )
        }
        return
      }

      const secLeft = Math.ceil(rem / 1000)
      if (secLeft >= 1 && secLeft <= 3 && rem > 0) {
        const cueKey = `step-${idx}-${secLeft}`
        if (lastCountdownKeyRef.current !== cueKey) {
          lastCountdownKeyRef.current = cueKey
          playCountdownBeep(mutedRef.current)
        }
      }

      stepRemainingMsRef.current = rem
      setStepRemainingMs(rem)
    }, 100)

    return () => window.clearInterval(id)
  }, [isRunning, isComplete, routine.steps, triggerCoachClip])

  const jumpToStep = (targetIndex: number, keepRunning = true) => {
    const clamped = Math.max(0, Math.min(routine.steps.length - 1, targetIndex))
    const targetStep = routine.steps[clamped]
    const durationMs = targetStep.durationSec * 1000

    unlockAudio()
    playTapTick(mutedRef.current)

    stepIndexRef.current = clamped
    stepRemainingMsRef.current = durationMs
    lastCountdownKeyRef.current = ''
    setStepIndex(clamped)
    setStepRemainingMs(durationMs)
    setIsComplete(false)
    setIsRunning(keepRunning)
    const stepClipId = MOBILITY_STEP_VOICE_CLIP[targetStep.id]
    if (stepClipId) {
      triggerCoachClip(
        stepClipId,
        `Step ${clamped + 1}/${routine.steps.length} · ${targetStep.shortLabel}`,
      )
    }
  }

  const handlePrevStep = () => {
    if (stepIndexRef.current > 0) {
      jumpToStep(stepIndexRef.current - 1, isRunning)
    } else {
      jumpToStep(0, isRunning)
    }
  }

  const handleNextStep = () => {
    if (stepIndexRef.current < routine.steps.length - 1) {
      jumpToStep(stepIndexRef.current + 1, isRunning)
    } else {
      unlockAudio()
      stepRemainingMsRef.current = 0
      setStepRemainingMs(0)
      setIsRunning(false)
      setIsComplete(true)
      playCompletionFanfare(mutedRef.current)
      triggerCoachClip('voice-mobility-complete', 'Mobility Complete!')
    }
  }

  const stepDurationMs = currentStep.durationSec * 1000
  const stepSecLeft = Math.ceil(stepRemainingMs / 1000)
  const stepElapsedRatio = Math.min(
    1,
    Math.max(0, (stepDurationMs - stepRemainingMs) / Math.max(1, stepDurationMs)),
  )
  const ringRemainingRatio = isComplete
    ? 0
    : Math.min(1, Math.max(0, stepRemainingMs / Math.max(1, stepDurationMs)))
  const ringStrokeDashoffset = RING_CIRCUMFERENCE * (1 - ringRemainingRatio)

  const upcomingSeconds = routine.steps
    .slice(stepIndex + 1)
    .reduce((sum, s) => sum + s.durationSec, 0)
  const totalRemainingSec = isComplete ? 0 : stepSecLeft + upcomingSeconds

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={routine.title}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      {/* Apple Fitness+ Top Navigation Bar */}
      <div className="duo-shell safe-x flex items-center justify-between gap-2 border-b border-white/[0.08] py-2 safe-top">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                isWarmup
                  ? 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
                  : 'bg-[#30D158]/18 text-[#30D158]'
              }`}
            >
              {isWarmup ? (
                <Flame className="h-3 w-3" />
              ) : (
                <Wind className="h-3 w-3" />
              )}
              <span>{routine.badge}</span>
            </span>
            <span className="text-[#8E8E93] tabular-nums">
              {isComplete
                ? '4 of 4 Done'
                : `Step ${stepIndex + 1} of ${routine.steps.length}`}
            </span>
            {isLocked && (
              <span className="hidden items-center gap-1 text-[11px] font-medium text-[#30D158] sm:inline-flex">
                <Sun className="h-3 w-3" /> Awake
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[14px] font-semibold text-white">
            {routine.title}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
            className={`flex h-9 items-center gap-1.5 rounded-full bg-[#1C1C1E] px-2.5 text-[12px] font-semibold transition active:bg-[#2C2C2E] sm:h-10 sm:px-3 ${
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
            className={`flex h-9 w-9 items-center justify-center rounded-full bg-[#1C1C1E] transition active:bg-[#2C2C2E] sm:h-10 sm:w-10 ${
              muted ? 'text-[#8E8E93]' : 'text-[#30D158]'
            }`}
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close mobility timer"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1C1C1E] text-[#8E8E93] transition active:bg-[#2C2C2E] sm:h-10 sm:w-10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 4-Segment Tappable Top Progress Strip */}
      <div className="duo-shell safe-x pt-1 pb-0.5">
        <div
          className="grid grid-cols-4 gap-1.5"
          role="tablist"
          aria-label="Mobility routine steps"
        >
          {routine.steps.map((step, idx) => {
            const isPast = isComplete || idx < stepIndex
            const isCurrent = !isComplete && idx === stepIndex
            const fillPct = isPast
              ? 100
              : isCurrent
                ? stepElapsedRatio * 100
                : 0

            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={`Jump to Step ${idx + 1}: ${step.title}`}
                onClick={() => jumpToStep(idx, true)}
                className="group flex flex-col gap-1.5 py-2 text-left focus-visible:outline-none"
              >
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#2C2C2E] transition group-active:scale-y-110">
                  <div
                    className="h-full rounded-full transition-[width] duration-150"
                    style={{
                      width: `${fillPct}%`,
                      backgroundColor: accentHex,
                    }}
                  />
                </div>
                <span
                  className={`truncate text-[10px] font-semibold transition ${
                    isCurrent
                      ? 'text-white'
                      : isPast
                        ? 'text-[#EBEBF5]/60'
                        : 'text-[#8E8E93]/75'
                  }`}
                >
                  {idx + 1}. {step.shortLabel}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Content: Compact Stacked (466x678) / Sleek Side-by-Side Split (890x626) */}
      <div className="duo-shell safe-x flex flex-1 flex-col justify-center overflow-y-auto py-2 md:py-3">
        {!isComplete ? (
          <div className="duo-book-grid w-full md:items-center">
            {/* LEFT PANE (Top on Folded): Studio Video Loop Stage */}
            <div className="space-y-2">
              <div className="relative aspect-video w-full overflow-hidden rounded-[18px] border border-white/[0.1] bg-[#111113] shadow-[0_12px_36px_rgba(0,0,0,0.55)]">
                {!videoUnavailable ? (
                  <video
                    key={currentStep.videoId}
                    ref={videoRef}
                    src={getDemoVideoUrl(currentStep.videoId)}
                    poster={getDemoPosterUrl(currentStep.videoId)}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="auto"
                    aria-label={`${currentStep.title} studio guide video`}
                    onError={() =>
                      setFailedVideoIds((prev) => ({
                        ...prev,
                        [currentStep.videoId]: true,
                      }))
                    }
                    className="pointer-events-none h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1C1C1E] via-[#121214] to-black px-5 text-center">
                    <div
                      className="flex h-12 w-12 animate-pulse items-center justify-center rounded-full"
                      style={{
                        backgroundColor: isWarmup
                          ? 'rgba(255, 159, 10, 0.18)'
                          : 'rgba(48, 209, 88, 0.18)',
                        color: accentHex,
                      }}
                    >
                      {isWarmup ? (
                        <Flame className="h-6 w-6" />
                      ) : (
                        <Wind className="h-6 w-6" />
                      )}
                    </div>
                    <div className="font-display mt-2.5 text-[16px] font-bold text-white">
                      {currentStep.title}
                    </div>
                    <p className="mt-1 max-w-xs text-[12px] leading-snug text-[#EBEBF5]/75">
                      {currentStep.cue}
                    </p>
                  </div>
                )}

                {/* Subtle Studio Overlay Pills */}
                <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: accentHex }}
                  />
                  <span>
                    Step {stepIndex + 1}/{routine.steps.length} ·{' '}
                    {currentStep.shortLabel}
                  </span>
                </div>

                <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-full border border-white/[0.1] bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white/85 tabular-nums backdrop-blur-md">
                  {currentStep.durationSec}s
                </div>
              </div>

              <div className="hidden items-center justify-between px-1 text-[12px] text-[#8E8E93] md:flex">
                <span>{routine.subtitle}</span>
                <span className="tabular-nums">
                  {formatDuration(totalRemainingSec)} remaining
                </span>
              </div>
            </div>

            {/* RIGHT PANE (Compact Card on Folded): Circular Ring + Title + Cue + Up Next */}
            <div className="ios-card p-3.5 md:border-none md:bg-transparent md:p-0">
              <div className="flex items-center gap-3.5 md:flex-col md:items-center md:gap-3.5 md:text-center">
                {/* Circular SVG Countdown Ring */}
                <div className="relative flex h-[112px] w-[112px] shrink-0 items-center justify-center md:h-[172px] md:w-[172px]">
                  <svg
                    className="absolute inset-0 h-full w-full -rotate-90"
                    viewBox="0 0 196 196"
                    aria-hidden="true"
                  >
                    <circle
                      cx="98"
                      cy="98"
                      r={RING_RADIUS}
                      fill="none"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="98"
                      cy="98"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={accentHex}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={ringStrokeDashoffset}
                      className="transition-[stroke-dashoffset] duration-150"
                    />
                  </svg>

                  <div className="relative text-center">
                    <div
                      className="font-rounded text-[30px] font-bold leading-none tracking-tight tabular-nums md:text-[46px]"
                      style={{
                        color:
                          stepSecLeft <= 3 && stepSecLeft > 0
                            ? accentHex
                            : '#FFFFFF',
                      }}
                    >
                      {formatDuration(stepSecLeft)}
                    </div>
                    <div className="mt-1 text-[10px] font-medium text-[#8E8E93] tabular-nums md:text-[12px]">
                      {isRunning
                        ? `${formatDuration(totalRemainingSec)} left`
                        : 'Paused'}
                    </div>
                  </div>
                </div>

                {/* Step Title, Coaching Cue & Next-Up Preview */}
                <div className="min-w-0 flex-1 space-y-1.5 md:w-full">
                  <h2 className="font-display text-[17px] font-bold leading-tight text-white md:text-[22px]">
                    {currentStep.title}
                  </h2>
                  <p className="text-[12px] leading-snug text-[#EBEBF5]/75 md:mx-auto md:max-w-sm md:text-[13px]">
                    {currentStep.cue}
                  </p>

                  <div className="pt-0.5 md:flex md:justify-center">
                    <span
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        nextStep
                          ? 'bg-white/[0.07] text-[#EBEBF5]/85'
                          : isWarmup
                            ? 'bg-[#FF9F0A]/16 text-[#FF9F0A]'
                            : 'bg-[#30D158]/16 text-[#30D158]'
                      }`}
                    >
                      {nextStep ? (
                        <>
                          <span className="shrink-0 text-[#8E8E93]">Up Next:</span>
                          <span className="truncate text-white">
                            {nextStep.shortLabel}
                          </span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span>Final Stretch</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Celebratory Routine Complete State */
          <div className="mx-auto w-full max-w-md space-y-4 text-center">
            <div className="relative mx-auto flex h-[76px] w-[76px] items-center justify-center">
              <svg
                viewBox="0 0 76 76"
                className="absolute inset-0 h-full w-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="38"
                  cy="38"
                  r={COMPLETE_RING_RADIUS}
                  fill={
                    isWarmup
                      ? 'rgba(255, 159, 10, 0.14)'
                      : 'rgba(48, 209, 88, 0.14)'
                  }
                  stroke="rgba(255, 255, 255, 0.1)"
                  strokeWidth="5"
                />
                <circle
                  cx="38"
                  cy="38"
                  r={COMPLETE_RING_RADIUS}
                  fill="none"
                  stroke={accentHex}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={COMPLETE_RING_CIRCUMFERENCE}
                  strokeDashoffset={COMPLETE_RING_CIRCUMFERENCE}
                >
                  <animate
                    attributeName="stroke-dashoffset"
                    from={COMPLETE_RING_CIRCUMFERENCE}
                    to="0"
                    dur="0.65s"
                    fill="freeze"
                    calcMode="spline"
                    keySplines="0.22 1 0.36 1"
                  />
                </circle>
              </svg>
              <Check
                className="relative h-8 w-8 stroke-[2.8]"
                style={{ color: accentHex }}
              />
            </div>

            <div>
              <div
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: isWarmup
                    ? 'rgba(255, 159, 10, 0.16)'
                    : 'rgba(48, 209, 88, 0.16)',
                  color: accentHex,
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>2:00 Mobility Complete</span>
              </div>
              <h2 className="font-display mt-2 text-[25px] font-bold tracking-tight text-white">
                Routine Complete
              </h2>
              <p className="mt-0.5 text-[13px] text-[#8E8E93]">
                {isWarmup
                  ? 'Joints primed and shoulders warm — ready to lift.'
                  : 'Heart rate settled and muscles decompressed.'}
              </p>
            </div>

            <div className="ios-card grid grid-cols-2 gap-2 p-3 text-left">
              {routine.steps.map((step) => (
                <div
                  key={step.id}
                  className="flex items-center gap-2 rounded-[12px] bg-[#2C2C2E]/70 px-2.5 py-2"
                >
                  <Check
                    className="h-3.5 w-3.5 shrink-0 stroke-[2.8]"
                    style={{ color: accentHex }}
                  />
                  <span className="truncate text-[12px] font-semibold text-white/90">
                    {step.shortLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="ios-glass border-t border-white/[0.08] py-2.5 safe-bottom">
        <div className="duo-shell safe-x flex items-center gap-2.5">
          {!isComplete ? (
            <>
              <button
                type="button"
                onClick={handlePrevStep}
                aria-label="Previous step"
                className="flex h-[52px] w-[56px] shrink-0 items-center justify-center rounded-[16px] bg-[#1C1C1E] text-white transition active:bg-[#2C2C2E] sm:w-auto sm:gap-1.5 sm:px-4"
              >
                <SkipBack className="h-4 w-4" />
                <span className="hidden text-[14px] font-semibold sm:inline">
                  Prev
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  setIsRunning((r) => !r)
                }}
                style={
                  isRunning
                    ? undefined
                    : { backgroundColor: accentHex, color: '#000000' }
                }
                className={`flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[16px] text-[16px] font-semibold transition active:opacity-75 ${
                  isRunning ? 'bg-[#1C1C1E] text-white' : ''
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
                onClick={handleNextStep}
                aria-label={nextStep ? 'Next step' : 'Finish routine'}
                className="flex h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-[16px] bg-[#1C1C1E] px-4 text-[14px] font-semibold text-white transition active:bg-[#2C2C2E]"
              >
                <span>{nextStep ? 'Skip' : 'Finish'}</span>
                <SkipForward className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => jumpToStep(0, true)}
                aria-label="Replay routine"
                className="flex h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-[16px] bg-[#1C1C1E] px-4 text-[14px] font-semibold text-white transition active:bg-[#2C2C2E]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Replay</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                style={{ backgroundColor: accentHex }}
                className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[16px] text-[16px] font-semibold text-black transition active:opacity-75"
              >
                <Check className="h-4 w-4 stroke-[2.8]" />
                <span>Routine Complete · Done</span>
              </button>
            </>
          )}
        </div>
      </div>
      <CoachVoiceCallout
        clipId={coachCallout?.clipId ?? null}
        triggerKey={coachCallout?.key ?? 0}
        contextLabel={coachCallout?.context}
        muted={muted}
        voiceCuesEnabled={voiceCuesEnabled}
        onDismiss={() => setCoachCallout(null)}
      />
    </div>
  )
}

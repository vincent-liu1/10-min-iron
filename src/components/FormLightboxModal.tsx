import { Pause, Play, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EQUIPMENT_SHORT_LABELS } from '../data/bowflex'
import {
  getDemoPosterUrl,
  getDemoVideoUrl,
  hasDemoVideo,
} from '../data/demoVideos'
import { getDefaultAnimationPresetId } from '../data/exercises'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import type { ExerciseDefinition } from '../types'
import { ExerciseAnimation } from './ExerciseAnimation'

export type PlaybackSpeed = 0.5 | 0.75 | 1

const SPEED_OPTIONS: readonly { rate: PlaybackSpeed; label: string }[] = [
  { rate: 0.5, label: '0.5×' },
  { rate: 0.75, label: '0.75×' },
  { rate: 1, label: '1×' },
]

const BENCH_LABELS: Record<NonNullable<ExerciseDefinition['benchRequirement']>, string> = {
  'flat-bench': 'Flat Bench',
  'incline-bench': 'Incline 30–45°',
  'bench-rear-foot': 'Rear Foot on Bench',
}

const TEMPO_BY_PRESET: Record<string, string> = {
  'db-bench-press': '2-0-1 Tempo',
  'barbell-bench-press': '2-0-1 Tempo',
  'close-grip-barbell-bench': '2-0-1 Tempo',
  'incline-db-bench-press': '30° Incline',
  'barbell-overhead-press': 'Strict Lockout',
  'db-shoulder-press': 'Strict Lockout',
  'barbell-bent-over-row': '45° Hinge · Pull',
  'two-arm-db-bent-over-row': '45° Hinge · Pull',
  'chest-supported-incline-db-row': 'Chest Supported',
  'pull-ups': 'Full Hang · Pull',
  'chin-ups': 'Full Hang · Pull',
  'dip-bar-dips': '90° Control',
  'push-ups': 'Plank Line',
  'barbell-bicep-curls': 'Strict · 2s Down',
  'two-arm-db-bicep-curls': 'Strict · 2s Down',
  'two-arm-db-hammer-curls': 'Strict · 2s Down',
  'db-lateral-raises': 'Both Arms · Slow Down',
  'db-rear-delt-flyes': 'Incline · Wide Sweep',
  'barbell-upright-row': 'Elbows High',
  'barbell-skullcrushers': 'Elbows Locked',
  'overhead-db-tricep-extension': 'Deep Stretch',
  'overhead-kb-tricep-extension': 'Deep Stretch',
  'db-bulgarian-split-squat': 'Suitcase · L + R',
  'heels-elevated-db-squat': '3s Down · Suitcase',
  'db-goblet-squat': 'Full Depth',
  'barbell-front-squat': 'Full Depth',
  'bodyweight-squats': 'Full Depth',
  'kettlebell-swings': 'Hip Snap · Float',
  'barbell-b-stance-rdl': 'Kickstand · L + R',
  'barbell-rdl': 'Slow Hinge',
  'db-rdl': 'Slow Hinge',
  'glute-bridges': '1s Top Squeeze',
  'hanging-knee-raises': 'Curl Pelvis · No Swing',
  'forearm-plank': 'Brace Core · Hold',
  'dead-bugs': 'Alternating · Low Back Flat',
  'hollow-body-hold': 'Press Low Back · Hold',
  // Studio Expansion Pack (13 exercises)
  'barbell-hip-thrust': '1s Peak Squeeze',
  'db-reverse-lunges': 'Step Back · L + R',
  'db-calf-raises': 'Full Stretch · 1s Top',
  'kb-sumo-squat': 'Wide Stance · Deep',
  'incline-db-chest-flyes': '30° Wide Arc',
  'db-pullover': 'Slow Lat Arc',
  'incline-db-bicep-curls': '45° Full Stretch',
  'db-arnold-press': 'Rotate & Lockout',
  'barbell-shrugs': '1s Top Pause',
  'hanging-leg-raises': 'Straight Legs · No Swing',
  'kb-russian-twists': '45° Rib Rotation',
  'side-plank': 'Stack Hips · L + R',
  'mountain-climbers': 'High Plank · Brisk',
}

function getFallbackTempoLabel(exercise: ExerciseDefinition): string {
  const presetId = exercise.isCustom
    ? (exercise.animationPresetId ??
      getDefaultAnimationPresetId(exercise.category, exercise.equipment))
    : exercise.id
  return TEMPO_BY_PRESET[presetId] ?? 'Controlled Tempo'
}

interface FormLightboxModalProps {
  exercise: ExerciseDefinition
  tempoLabel?: string
  initialRate?: PlaybackSpeed
  onClose: () => void
}

export function FormLightboxModal({
  exercise,
  tempoLabel,
  initialRate = 1,
  onClose,
}: FormLightboxModalProps) {
  useBodyScrollLock(true)

  const [playbackRate, setPlaybackRate] = useState<PlaybackSpeed>(initialRate)
  const [isPlaying, setIsPlaying] = useState<boolean>(true)
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const showVideo = hasDemoVideo(exercise) && failedVideoId !== exercise.id
  const videoSrc = showVideo ? getDemoVideoUrl(exercise.id) : null
  const posterSrc = showVideo ? getDemoPosterUrl(exercise.id) : undefined
  const resolvedTempo = tempoLabel ?? getFallbackTempoLabel(exercise)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    const el = videoRef.current
    if (!el || !videoSrc) return
    el.muted = true
    el.defaultPlaybackRate = playbackRate
    el.playbackRate = playbackRate
    if (isPlaying) {
      const playPromise = el.play()
      if (playPromise) {
        playPromise.catch(() => {
          setIsPlaying(false)
        })
      }
    }
  }, [videoSrc, playbackRate, isPlaying])

  const handleSelectSpeed = (rate: PlaybackSpeed) => {
    setPlaybackRate(rate)
    const el = videoRef.current
    if (el) {
      el.defaultPlaybackRate = rate
      el.playbackRate = rate
    }
  }

  const handleTogglePlay = () => {
    const el = videoRef.current
    if (!el) return
    if (el.paused) {
      el.playbackRate = playbackRate
      const playPromise = el.play()
      if (playPromise) {
        playPromise.catch(() => {
          setIsPlaying(false)
        })
      }
      setIsPlaying(true)
    } else {
      el.pause()
      setIsPlaying(false)
    }
  }

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${exercise.name} form guide`}
      onClick={onClose}
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-5"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up flex max-h-[92vh] w-full max-w-[540px] flex-col overflow-hidden rounded-[26px] border border-white/[0.12] bg-[#141416] shadow-2xl"
      >
        {/* Header: Equipment + Tempo Pills & Title */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-[#2C2C2E] px-2.5 py-0.5 text-[#EBEBF5]/90">
                {EQUIPMENT_SHORT_LABELS[exercise.equipment]}
              </span>
              {exercise.benchRequirement && (
                <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[#EBEBF5]/75">
                  {BENCH_LABELS[exercise.benchRequirement]}
                </span>
              )}
              {exercise.isCustom && (
                <span className="rounded-full bg-[#BF5AF2]/20 px-2.5 py-0.5 text-[#BF5AF2]">
                  Custom
                </span>
              )}
              <span className="rounded-full bg-[#FF9F0A]/15 px-2.5 py-0.5 text-[#FF9F0A]">
                {resolvedTempo}
              </span>
            </div>
            <h2 className="font-display mt-1.5 truncate text-[19px] font-bold tracking-tight text-white">
              {exercise.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close form lightbox"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] transition active:bg-[#3A3A3C] active:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {videoSrc ? (
            <>
              {/* Full-Width Studio Video Stage */}
              <div className="relative aspect-video w-full overflow-hidden border-b border-white/[0.06] bg-[#111113]">
                <video
                  key={exercise.id}
                  ref={videoRef}
                  src={videoSrc}
                  poster={posterSrc}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="auto"
                  aria-label={`${exercise.name} slow-motion form video`}
                  onLoadedMetadata={(event) => {
                    event.currentTarget.defaultPlaybackRate = playbackRate
                    event.currentTarget.playbackRate = playbackRate
                  }}
                  onPlay={(event) => {
                    event.currentTarget.playbackRate = playbackRate
                    setIsPlaying(true)
                  }}
                  onPause={() => setIsPlaying(false)}
                  onError={() => setFailedVideoId(exercise.id)}
                  className="pointer-events-none h-full w-full object-cover"
                />

                {/* Tap-to-Pause/Play Surface */}
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'Pause form video' : 'Play form video'}
                  className="absolute inset-0 flex items-center justify-center bg-transparent transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF9F0A]"
                >
                  {!isPlaying && (
                    <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white shadow-lg backdrop-blur-md">
                      <Play className="ml-0.5 h-6 w-6 fill-current" />
                    </span>
                  )}
                </button>

                {playbackRate < 1 && (
                  <span className="pointer-events-none absolute top-3 left-3 rounded-full border border-[#FF9F0A]/35 bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF9F0A] tabular-nums backdrop-blur-md">
                    Slow-Mo · {playbackRate}×
                  </span>
                )}
              </div>

              {/* Playback Speed & Play/Pause Control Bar */}
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#18181B] px-4 py-2.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#2C2C2E] px-3.5 text-[13px] font-semibold text-white transition active:bg-[#3A3A3C]"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <div
                  role="group"
                  aria-label="Playback speed"
                  className="inline-flex items-center rounded-full bg-[#2C2C2E] p-0.5"
                >
                  {SPEED_OPTIONS.map(({ rate, label }) => {
                    const active = playbackRate === rate
                    return (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => handleSelectSpeed(rate)}
                        aria-pressed={active}
                        className={`h-8 min-w-[48px] rounded-full px-2.5 text-[12px] font-semibold tabular-nums transition ${
                          active
                            ? 'bg-[#FF9F0A] text-black shadow-sm'
                            : 'text-[#EBEBF5]/75 active:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="border-b border-white/[0.06] bg-[#111113] p-4">
              <ExerciseAnimation exercise={exercise} expandable={false} />
            </div>
          )}

          {/* Step-by-Step Numbered Form Cues */}
          <div className="px-4 py-3.5">
            <div className="text-[11px] font-semibold tracking-wider text-[#8E8E93] uppercase">
              Form Cues
            </div>
            <ol className="mt-2.5 space-y-2">
              {exercise.cues.map((cue, index) => (
                <li
                  key={cue}
                  className="flex items-start gap-2.5 rounded-[14px] border border-white/[0.06] bg-[#1C1C1E] px-3 py-2.5"
                >
                  <span className="font-rounded flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF9F0A]/18 text-[11px] font-bold text-[#FF9F0A] tabular-nums">
                    {index + 1}
                  </span>
                  <span className="text-[13px] font-medium leading-snug text-white/90">
                    {cue}
                  </span>
                </li>
              ))}
            </ol>

            {exercise.notes && (
              <p className="mt-2.5 rounded-[12px] bg-white/[0.04] px-3 py-2 text-[12px] leading-relaxed text-[#8E8E93]">
                {exercise.notes}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  if (typeof document === 'undefined') {
    return modalContent
  }
  return createPortal(modalContent, document.body)
}

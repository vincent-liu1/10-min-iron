import { Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  COACH_VOICE_CLIPS,
  getCoachVoicePosterUrl,
  getCoachVoiceVideoUrl,
  type CoachVoiceClipId,
} from '../data/coachVoiceClips'

export interface CoachVoiceCalloutProps {
  clipId: CoachVoiceClipId | null
  /** Increment to replay even when clipId is unchanged */
  triggerKey: number
  /** Contextual label such as "Minute 2 · DB Lateral Raises" or "Sprint 3 of 6" */
  contextLabel?: string
  muted: boolean
  voiceCuesEnabled: boolean
  /**
   * 'floating': Apple Fitness+ live speaking PiP (top compact strip on mobile so Log Set stays
   * 100% uncovered; sleek bottom-right PiP card on unfolded md:+ screens).
   * 'inline': Embedded card preview (used by Settings "Test Coach").
   */
  variant?: 'floating' | 'inline'
  /** Mobile floating anchor: 'top' sits cleanly under header; 'bottom' sits cleanly above footer controls */
  mobilePosition?: 'top' | 'bottom'
  onDismiss: () => void
}

const ACCENT_STYLES = {
  amber: {
    ring: 'border-[#FF9F0A]/45 shadow-[0_14px_38px_rgba(255,159,10,0.22)]',
    dot: 'bg-[#FF9F0A]',
    text: 'text-[#FF9F0A]',
  },
  green: {
    ring: 'border-[#30D158]/45 shadow-[0_14px_38px_rgba(48,209,88,0.22)]',
    dot: 'bg-[#30D158]',
    text: 'text-[#30D158]',
  },
  blue: {
    ring: 'border-[#64D2FF]/45 shadow-[0_14px_38px_rgba(100,210,255,0.22)]',
    dot: 'bg-[#64D2FF]',
    text: 'text-[#64D2FF]',
  },
} as const

export function CoachVoiceCallout({
  clipId,
  triggerKey,
  contextLabel,
  muted,
  voiceCuesEnabled,
  variant = 'floating',
  mobilePosition = 'top',
  onDismiss,
}: CoachVoiceCalloutProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [needsTapForAudio, setNeedsTapForAudio] = useState(false)
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  const active = Boolean(clipId) && !muted && voiceCuesEnabled

  useEffect(() => {
    if (!active || !clipId) return
    const el = videoRef.current
    if (!el) return

    let cancelled = false
    el.currentTime = 0
    el.muted = false
    el.volume = 1

    const playPromise = el.play()
    if (playPromise) {
      playPromise
        .then(() => {
          if (!cancelled) setNeedsTapForAudio(false)
        })
        .catch(() => {
          // If browser autoplay policy blocks unmuted playback, play visually muted and offer 1-tap unmute
          if (cancelled) return
          el.muted = true
          setNeedsTapForAudio(true)
          void el.play().catch(() => {
            if (!cancelled) onDismissRef.current()
          })
        })
    }

    // Safety net: never leave a stalled callout stuck on screen past 10.5s
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) onDismissRef.current()
    }, 10_500)

    return () => {
      cancelled = true
      window.clearTimeout(safetyTimer)
      el.pause()
    }
  }, [active, clipId, triggerKey])

  if (!active || !clipId) return null

  const meta = COACH_VOICE_CLIPS[clipId]
  const accent = ACCENT_STYLES[meta.accent]

  const handleUnmuteTap = () => {
    const el = videoRef.current
    if (!el) return
    el.muted = false
    el.volume = 1
    setNeedsTapForAudio(false)
    void el.play().catch(() => {})
  }

  if (variant === 'inline') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`animate-sheet-up overflow-hidden rounded-2xl border bg-[#141416] ${accent.ring}`}
      >
        <div className="relative aspect-video w-full overflow-hidden bg-[#111113]">
          <video
            key={`${clipId}-${triggerKey}`}
            ref={videoRef}
            src={getCoachVoiceVideoUrl(clipId)}
            poster={getCoachVoicePosterUrl(clipId)}
            playsInline
            preload="auto"
            onEnded={onDismiss}
            onError={onDismiss}
            className="h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/35" />
          <div className="absolute top-2 left-2.5 flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md">
            <span className={`h-2 w-2 animate-pulse rounded-full ${accent.dot}`} />
            <span className={accent.text}>{meta.badge}</span>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close coach preview"
            className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white/85 backdrop-blur-md active:bg-black"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
            <p className="text-[12px] font-medium leading-snug text-white drop-shadow">
              {contextLabel || meta.caption}
            </p>
            {needsTapForAudio && (
              <button
                type="button"
                onClick={handleUnmuteTap}
                className="flex shrink-0 items-center gap-1 rounded-full bg-[#FF9F0A] px-2.5 py-1 text-[11px] font-semibold text-black"
              >
                <VolumeX className="h-3 w-3" />
                <span>Unmute</span>
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const mobilePosClass =
    mobilePosition === 'bottom' ? 'bottom-[82px]' : 'top-[60px]'

  // Floating Apple Fitness+ Live Coach Callout (compact banner on mobile, bottom-right PiP on md:+)
  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-3 ${mobilePosClass} z-[65] flex justify-center md:inset-x-auto md:top-auto md:right-5 md:bottom-24`}
    >
      <div
        className={`pointer-events-auto animate-sheet-up flex w-full max-w-[440px] items-center gap-3 overflow-hidden rounded-2xl border bg-[#141416]/95 p-2 backdrop-blur-xl md:w-[272px] md:flex-col md:gap-0 md:p-0 ${accent.ring}`}
      >
        <div className="relative aspect-video w-[112px] shrink-0 overflow-hidden rounded-xl bg-[#111113] md:w-full md:rounded-none">
          <video
            key={`${clipId}-${triggerKey}`}
            ref={videoRef}
            src={getCoachVoiceVideoUrl(clipId)}
            poster={getCoachVoicePosterUrl(clipId)}
            playsInline
            preload="auto"
            onEnded={onDismiss}
            onError={onDismiss}
            className="h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-10 bg-gradient-to-t from-black/75 to-transparent md:block" />
          <div className="absolute top-1.5 left-1.5 hidden items-center gap-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md md:inline-flex">
            <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${accent.dot}`} />
            <span className={accent.text}>Coach Live</span>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss coach callout"
            className="absolute top-1.5 right-1.5 hidden h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white/80 backdrop-blur-md active:bg-black md:flex"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          {needsTapForAudio && (
            <button
              type="button"
              onClick={handleUnmuteTap}
              className="absolute inset-0 flex items-center justify-center bg-black/45 text-[11px] font-semibold text-white"
            >
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9F0A] px-2.5 py-1 text-black shadow">
                <Volume2 className="h-3 w-3" />
                Tap Sound
              </span>
            </button>
          )}
        </div>

        <div className="min-w-0 flex-1 pr-1 md:w-full md:px-3 md:py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`h-2 w-2 shrink-0 animate-pulse rounded-full md:hidden ${accent.dot}`}
              />
              <span className={`truncate text-[11px] font-semibold ${accent.text}`}>
                {contextLabel || meta.badge}
              </span>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss coach callout"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[#8E8E93] active:bg-white/[0.16] md:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-white/90">
            {meta.caption}
          </p>
        </div>
      </div>
    </div>
  )
}

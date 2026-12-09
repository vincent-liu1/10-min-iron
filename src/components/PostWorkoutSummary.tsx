import {
  Award,
  BatteryCharging,
  Check,
  Flame,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Volume2,
  Wind,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  formatDialWeight,
  getIncrements,
  isAtMaxBowflexWeight,
  isAtMinBowflexWeight,
  isBowflexEquipment,
  stepBowflexWeight,
} from '../data/bowflex'
import {
  getCoachVoicePosterUrl,
  getCoachVoiceVideoUrl,
  type CoachVoiceClipId,
} from '../data/coachVoiceClips'
import {
  getCoachVideoId,
  getDemoPosterUrl,
  getDemoVideoUrl,
} from '../data/demoVideos'
import { formatDuration } from '../data/schedule'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import type {
  ExerciseDefinition,
  SessionFeel,
  WorkoutSession,
} from '../types'
import { unlockAudio } from '../utils/audio'
import {
  resolveExerciseForSummary,
  type ExerciseProgressInsight,
  type StreakStats,
} from '../utils/overload'
import { shareWorkoutCard } from '../utils/shareCard'

const FEEL_OPTIONS: readonly {
  id: SessionFeel
  label: string
  activeClass: string
  hint: string
}[] = [
  {
    id: 'easy',
    label: 'Easy',
    activeClass: 'bg-[#30D158]/22 text-[#30D158]',
    hint: 'Easy logged — unlocks next Bowflex dial up to 1 rep early',
  },
  {
    id: 'solid',
    label: 'Solid',
    activeClass: 'bg-[#48484A] text-white',
    hint: 'Solid logged — standard progressive overload active',
  },
  {
    id: 'hard',
    label: 'Grinder',
    activeClass: 'bg-[#FF9F0A]/22 text-[#FF9F0A]',
    hint: 'Grinder logged — pauses auto-bump & engages fatigue coaching',
  },
]

const RING_RADIUS = 27
const RING_CIRCUMFERENCE = Number((2 * Math.PI * RING_RADIUS).toFixed(2))

interface PostWorkoutSummaryProps {
  session: WorkoutSession
  insights: ExerciseProgressInsight[]
  streakStats: StreakStats
  customExercises: ExerciseDefinition[]
  muted: boolean
  voiceCuesEnabled: boolean
  onStartCooldown?: () => void
  onUpdateSession: (updated: WorkoutSession) => void
  onClose: () => void
}

export function PostWorkoutSummary({
  session,
  insights,
  streakStats,
  customExercises,
  muted,
  voiceCuesEnabled,
  onStartCooldown,
  onUpdateSession,
  onClose,
}: PostWorkoutSummaryProps) {
  useBodyScrollLock(true)

  const isCore = session.sessionKind === 'core'
  const isRest = session.sessionKind === 'rest'
  const { currentWeek, weeklyStreak } = streakStats
  const [notesDraft, setNotesDraft] = useState<string>(session.notes ?? '')
  const [shareState, setShareState] = useState<
    'idle' | 'sharing' | 'shared' | 'downloaded'
  >('idle')
  const [failedVictoryVideoId, setFailedVictoryVideoId] = useState<string | null>(null)
  const [playingVoicedVictory, setPlayingVoicedVictory] = useState<boolean>(
    () => !isRest && !muted && voiceCuesEnabled,
  )
  const [voicedReplayKey, setVoicedReplayKey] = useState(0)
  const [needsTapForAudio, setNeedsTapForAudio] = useState(false)
  const [voicedVictoryFailed, setVoicedVictoryFailed] = useState(false)
  const shareTimerRef = useRef<number | null>(null)
  const victoryVideoRef = useRef<HTMLVideoElement | null>(null)
  const voicedVictoryRef = useRef<HTMLVideoElement | null>(null)

  const victoryVideoId = getCoachVideoId('victory')
  const voicedVictoryClipId: CoachVoiceClipId =
    session.absFinisherSeconds && !session.bikeMode
      ? 'voice-abs-complete'
      : 'voice-workout-complete'
  const isVoicedVictory = !isRest && playingVoicedVictory && !voicedVictoryFailed
  const showSilentVictory =
    !isRest && !isVoicedVictory && failedVictoryVideoId !== victoryVideoId
  const showVictoryStage = isVoicedVictory || showSilentVictory

  const commitNotes = useCallback((): WorkoutSession => {
    const normalized = notesDraft.trim() || undefined
    if (normalized !== session.notes) {
      const updated: WorkoutSession = { ...session, notes: normalized }
      onUpdateSession(updated)
      return updated
    }
    return session
  }, [notesDraft, session, onUpdateSession])

  const handleDone = useCallback(() => {
    voicedVictoryRef.current?.pause()
    commitNotes()
    onClose()
  }, [commitNotes, onClose])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        handleDone()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleDone])

  useEffect(() => {
    if (!isVoicedVictory) return
    const el = voicedVictoryRef.current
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
          if (cancelled) return
          el.muted = true
          setNeedsTapForAudio(true)
          void el.play().catch(() => {
            // Autoplay may wait for gesture in low-power mode; poster stays visible
          })
        })
    }

    return () => {
      cancelled = true
      el.pause()
    }
  }, [isVoicedVictory, voicedReplayKey])

  useEffect(() => {
    if (!showSilentVictory) return
    const el = victoryVideoRef.current
    if (!el) return
    el.muted = true
    const playPromise = el.play()
    if (playPromise) {
      playPromise.catch(() => {
        // Autoplay may wait for gesture in low-power mode; poster stays visible
      })
    }
  }, [showSilentVictory, victoryVideoId])

  const handleUnmuteVoicedVictory = () => {
    unlockAudio()
    const el = voicedVictoryRef.current
    if (!el) return
    el.muted = false
    el.volume = 1
    setNeedsTapForAudio(false)
    void el.play().catch(() => {})
  }

  const handleStopVoicedVictory = () => {
    voicedVictoryRef.current?.pause()
    setNeedsTapForAudio(false)
    setPlayingVoicedVictory(false)
  }

  const handleReplayVoicedVictory = () => {
    unlockAudio()
    setNeedsTapForAudio(false)
    setVoicedReplayKey((prev) => prev + 1)
    setPlayingVoicedVictory(true)
  }

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current)
      }
    }
  }, [])

  const withDraftNotes = (updated: WorkoutSession): WorkoutSession => ({
    ...updated,
    notes: notesDraft.trim() || undefined,
  })

  const handleShareCard = async () => {
    if (shareState === 'sharing') return
    const latestSession = commitNotes()
    setShareState('sharing')
    try {
      const outcome = await shareWorkoutCard({
        session: latestSession,
        insights,
        streakStats,
        customExercises,
      })
      setShareState(outcome)
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current)
      }
      shareTimerRef.current = window.setTimeout(() => {
        setShareState('idle')
      }, 2400)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setShareState('idle')
        return
      }
      setShareState('idle')
    }
  }

  const ringStroke = isCore ? '#30D158' : '#64D2FF'
  const activeFeelMeta = FEEL_OPTIONS.find((opt) => opt.id === session.feel)

  const handleStepWeight = (exerciseId: string, delta: -1 | 1) => {
    let changed = false
    const nextExercises = session.exercises.map((ex) => {
      if (ex.exerciseId !== exerciseId) return ex
      const def = resolveExerciseForSummary(ex, customExercises)
      if (!isBowflexEquipment(def.equipment)) return ex
      const current =
        ex.weight ?? def.defaultWeight ?? getIncrements(def.equipment)[0]
      const nextWeight = stepBowflexWeight(def.equipment, current, delta)
      if (nextWeight === ex.weight) return ex
      changed = true
      return {
        ...ex,
        weight: nextWeight,
      }
    })
    if (changed) {
      onUpdateSession(withDraftNotes({ ...session, exercises: nextExercises }))
    }
  }

  const handleAddQuickSet = (exerciseId: string) => {
    const nextExercises = session.exercises.map((ex) => {
      if (ex.exerciseId !== exerciseId) return ex
      const def = resolveExerciseForSummary(ex, customExercises)
      const val =
        ex.sets.length > 0 ? ex.sets[ex.sets.length - 1] : def.defaultRepsPerSet
      const nextSets = [...ex.sets, val]
      return {
        ...ex,
        sets: nextSets,
        totalValue: nextSets.reduce((a, b) => a + b, 0),
      }
    })
    onUpdateSession(withDraftNotes({ ...session, exercises: nextExercises }))
  }

  const handleAdjustSet = (exerciseId: string, setIndex: number, delta: number) => {
    const nextExercises = session.exercises.map((ex) => {
      if (ex.exerciseId !== exerciseId) return ex
      const nextSets = ex.sets.map((val, idx) =>
        idx === setIndex ? Math.max(1, val + delta) : val,
      )
      return {
        ...ex,
        sets: nextSets,
        totalValue: nextSets.reduce((a, b) => a + b, 0),
      }
    })
    onUpdateSession(withDraftNotes({ ...session, exercises: nextExercises }))
  }

  const handleRemoveSet = (exerciseId: string, setIndex: number) => {
    const nextExercises = session.exercises.map((ex) => {
      if (ex.exerciseId !== exerciseId) return ex
      const nextSets = ex.sets.filter((_, idx) => idx !== setIndex)
      return {
        ...ex,
        sets: nextSets,
        totalValue: nextSets.reduce((a, b) => a + b, 0),
      }
    })
    onUpdateSession(withDraftNotes({ ...session, exercises: nextExercises }))
  }

  const completionRing = (sizeClass: string, iconClass: string) => (
    <div className={`relative flex shrink-0 items-center justify-center ${sizeClass}`}>
      <svg
        viewBox="0 0 68 68"
        className="absolute inset-0 h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <defs>
          <filter
            id="summary-ring-glow"
            x="-30%"
            y="-30%"
            width="160%"
            height="160%"
          >
            <feDropShadow
              dx="0"
              dy="0"
              stdDeviation="2.5"
              floodColor={ringStroke}
              floodOpacity="0.55"
            />
          </filter>
        </defs>
        <circle
          cx="34"
          cy="34"
          r={RING_RADIUS}
          fill={isCore ? 'rgba(48, 209, 88, 0.16)' : 'rgba(100, 210, 255, 0.16)'}
          stroke="rgba(255, 255, 255, 0.14)"
          strokeWidth="4.5"
        />
        <circle
          cx="34"
          cy="34"
          r={RING_RADIUS}
          fill="none"
          stroke={ringStroke}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={RING_CIRCUMFERENCE}
          filter="url(#summary-ring-glow)"
        >
          <animate
            attributeName="stroke-dashoffset"
            from={RING_CIRCUMFERENCE}
            to="0"
            dur="0.68s"
            fill="freeze"
            calcMode="spline"
            keySplines="0.22 1 0.36 1"
          />
        </circle>
      </svg>
      <Check
        className={`relative stroke-[2.8] ${iconClass} ${
          isCore ? 'text-[#30D158]' : 'text-[#64D2FF]'
        }`}
      />
    </div>
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isRest ? 'Rest Day Logged' : 'Workout Complete'}
      onClick={handleDone}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md md:items-center md:p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-sheet-up flex max-h-[92vh] w-full max-w-[500px] flex-col overflow-hidden rounded-t-[28px] border border-white/[0.1] bg-[#141416] shadow-2xl md:max-w-[740px] md:rounded-[28px]"
      >
        {/* iOS Drag Handle */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Scrollable Hero Showcase, Insights & Set Review */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 pt-3 pb-4 md:px-5 md:pt-4">
          {/* Full-Width Cinematic Victory Spotlight Stage */}
          {showVictoryStage ? (
            <div className="relative aspect-video max-h-[230px] w-full overflow-hidden rounded-2xl border border-[#30D158]/35 bg-[#111113] ring-1 ring-[#FF9F0A]/20 shadow-[0_14px_38px_rgba(48,209,88,0.16)] md:max-h-[300px]">
              {isVoicedVictory ? (
                <video
                  key={`voiced-victory-${voicedReplayKey}`}
                  ref={voicedVictoryRef}
                  src={getCoachVoiceVideoUrl(voicedVictoryClipId)}
                  poster={getCoachVoicePosterUrl(voicedVictoryClipId)}
                  loop={false}
                  playsInline
                  preload="auto"
                  aria-label="Studio coach victory celebration"
                  onEnded={() => {
                    setNeedsTapForAudio(false)
                    setPlayingVoicedVictory(false)
                  }}
                  onError={() => {
                    setVoicedVictoryFailed(true)
                    setNeedsTapForAudio(false)
                    setPlayingVoicedVictory(false)
                  }}
                  className="pointer-events-none h-full w-full object-cover object-top"
                />
              ) : (
                <video
                  key={victoryVideoId}
                  ref={victoryVideoRef}
                  src={getDemoVideoUrl(victoryVideoId)}
                  poster={getDemoPosterUrl(victoryVideoId)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="auto"
                  aria-label="Studio coach victory celebration"
                  onError={() => setFailedVictoryVideoId(victoryVideoId)}
                  className="pointer-events-none h-full w-full object-cover object-top"
                />
              )}

              {/* Bottom Gradient Scrim for Crisp Overlay Legibility */}
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 via-45% to-black/20"
                aria-hidden="true"
              />

              {/* Top-Left Voiced Coach Audio Control Pill */}
              {!voicedVictoryFailed && (
                isVoicedVictory ? (
                  needsTapForAudio ? (
                    <button
                      type="button"
                      onClick={handleUnmuteVoicedVictory}
                      className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 rounded-full border border-[#FF9F0A]/50 bg-[#FF9F0A] px-3 py-1.5 text-[11px] font-semibold text-black shadow-[0_6px_18px_rgba(255,159,10,0.35)] transition active:opacity-80"
                    >
                      <Volume2 className="h-3.5 w-3.5 stroke-[2.4]" />
                      <span>Tap Sound</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopVoicedVictory}
                      className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 rounded-full border border-[#30D158]/35 bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition active:bg-black/80"
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 animate-pulse rounded-full bg-[#30D158]"
                      />
                      <Volume2 className="h-3.5 w-3.5 text-[#30D158]" />
                      <span>Coach Speaking · Mute</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={handleReplayVoicedVictory}
                    className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white/95 backdrop-blur-md transition active:bg-black/80"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#30D158]" />
                    <span>Hear Coach</span>
                  </button>
                )
              )}

              {/* Subtle Top-Right Dismiss Button */}
              <button
                type="button"
                onClick={handleDone}
                aria-label="Close workout summary"
                className="absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/80 backdrop-blur-md transition active:bg-black/75 active:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Bottom-Left Overlay: Completion Ring, Title, Subtitle & Streak Badges */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 md:p-4">
                <div className="flex items-end gap-3 md:gap-3.5">
                  {completionRing(
                    'h-[50px] w-[50px] md:h-[58px] md:w-[58px]',
                    'h-5 w-5 md:h-6 md:w-6',
                  )}

                  <div className="min-w-0 flex-1 text-left">
                    <h2 className="font-display text-[21px] font-bold leading-tight tracking-tight text-white drop-shadow-[0_1px_10px_rgba(0,0,0,0.65)] md:text-[25px]">
                      Workout Complete
                    </h2>
                    <p className="mt-0.5 truncate text-[12px] font-medium text-white/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)] md:text-[13px]">
                      {session.title}
                      {session.durationSeconds > 0
                        ? ` · ${formatDuration(session.durationSeconds)}`
                        : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums backdrop-blur-md ${
                          currentWeek.wonWeek
                            ? 'border-[#30D158]/35 bg-[#30D158]/22 text-[#30D158]'
                            : 'border-[#FF9F0A]/35 bg-[#FF9F0A]/22 text-[#FF9F0A]'
                        }`}
                      >
                        {currentWeek.coreCount}/{currentWeek.coreTarget} Core Days
                        {currentWeek.wonWeek ? ' · Week Complete' : ''}
                      </span>
                      {weeklyStreak > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#FF9F0A]/30 bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF9F0A] tabular-nums backdrop-blur-md">
                          <Flame className="h-3 w-3 fill-[#FF9F0A]" />
                          {weeklyStreak}w Streak
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative rounded-2xl border border-white/[0.08] bg-[#1A1A1E] px-5 pt-5 pb-5 text-center">
              <button
                type="button"
                onClick={handleDone}
                aria-label="Close workout summary"
                className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] transition active:bg-[#3A3A3C] active:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="mx-auto flex justify-center">
                {completionRing('h-[68px] w-[68px]', 'h-7 w-7')}
              </div>
              <h2 className="font-display mt-3 text-[24px] font-bold tracking-tight text-white">
                {isRest ? 'Rest Day Logged' : 'Workout Complete'}
              </h2>
              <p className="mt-0.5 text-[14px] text-[#8E8E93]">
                {session.title}
                {session.durationSeconds > 0
                  ? ` · ${formatDuration(session.durationSeconds)}`
                  : ''}
              </p>

              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums ${
                    currentWeek.wonWeek
                      ? 'bg-[#30D158]/18 text-[#30D158]'
                      : 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
                  }`}
                >
                  {currentWeek.coreCount}/{currentWeek.coreTarget} Core Days
                  {currentWeek.wonWeek ? ' · Week Complete' : ''}
                </span>
                {weeklyStreak > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#2C2C2E] px-3 py-1 text-[12px] font-semibold text-[#FF9F0A] tabular-nums">
                    <Flame className="h-3.5 w-3.5 fill-[#FF9F0A]" />
                    {weeklyStreak}w Streak
                  </span>
                )}
              </div>
            </div>
          )}

          {insights.length > 0 && (
            <div className="space-y-2.5">
              {insights.map((insight) => {
                const isLevelUp =
                  insight.type === 'level-up' || insight.type === 'max-dial'
                const isDeloadAdvice = insight.type === 'deload-advice'
                const isFatigueRadar =
                  isDeloadAdvice && insight.headline.startsWith('Fatigue Radar')
                const isPR = insight.isNewPR && !isDeloadAdvice
                return (
                  <div
                    key={insight.exerciseId}
                    className={`rounded-[18px] p-3.5 ${
                      isLevelUp
                        ? 'bg-[#30D158]/14'
                        : isDeloadAdvice
                          ? isFatigueRadar
                            ? 'border border-[#FF9F0A]/22 bg-[#FF9F0A]/10'
                            : 'border border-[#64D2FF]/22 bg-[#64D2FF]/10'
                          : isPR
                            ? 'bg-[#FF9F0A]/14'
                            : 'bg-[#1C1C1E]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          isLevelUp
                            ? 'bg-[#30D158] text-black'
                            : isDeloadAdvice
                              ? isFatigueRadar
                                ? 'bg-[#FF9F0A]/22 text-[#FF9F0A]'
                                : 'bg-[#64D2FF]/22 text-[#64D2FF]'
                              : isPR
                                ? 'bg-[#FF9F0A] text-black'
                                : 'bg-[#0A84FF]/20 text-[#64D2FF]'
                        }`}
                      >
                        {isLevelUp ? (
                          <TrendingUp className="h-4 w-4 stroke-[2.5]" />
                        ) : isDeloadAdvice ? (
                          isFatigueRadar ? (
                            <BatteryCharging className="h-4 w-4 stroke-[2.2]" />
                          ) : (
                            <ShieldCheck className="h-4 w-4 stroke-[2.2]" />
                          )
                        ) : isPR ? (
                          <Award className="h-4 w-4 stroke-[2.5]" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-[#8E8E93]">
                            {insight.exerciseName}
                          </span>
                          {isDeloadAdvice && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isFatigueRadar
                                  ? 'bg-[#FF9F0A]/20 text-[#FF9F0A]'
                                  : 'bg-[#64D2FF]/20 text-[#64D2FF]'
                              }`}
                            >
                              {isFatigueRadar ? 'Recovery Coach' : 'Smart Hold'}
                            </span>
                          )}
                          {insight.prBadges?.map((badge) => (
                            <span
                              key={badge}
                              className="rounded-full bg-[#FF9F0A]/20 px-2 py-0.5 text-[10px] font-bold text-[#FF9F0A]"
                            >
                              {badge}
                            </span>
                          ))}
                        </div>
                        <div className="mt-0.5 text-[14px] font-semibold text-white">
                          {insight.headline}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[#EBEBF5]/75">
                          {insight.detail}
                        </p>
                        {(insight.estimated1RM || insight.sessionVolume) && (
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                            {insight.estimated1RM ? (
                              <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-semibold text-white/90">
                                Est. 1RM {insight.estimated1RM} lbs
                              </span>
                            ) : null}
                            {insight.sessionVolume ? (
                              <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-medium text-[#EBEBF5]/80">
                                {insight.sessionVolume.toLocaleString()} lbs vol
                              </span>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {session.exercises.length > 0 && session.format !== 'parent' && (
            <div className="space-y-2.5">
              <div className="px-1 text-[12px] font-medium text-[#8E8E93]">
                Working Sets
              </div>
              {session.exercises.map((exSummary) => {
                const def = resolveExerciseForSummary(exSummary, customExercises)
                const isSeconds = def.trackingUnit === 'seconds'
                const step = isSeconds ? 5 : 1
                const bowflexEquip = isBowflexEquipment(def.equipment)
                  ? def.equipment
                  : null
                const resolvedWeight = bowflexEquip
                  ? (exSummary.weight ??
                    def.defaultWeight ??
                    getIncrements(bowflexEquip)[0])
                  : undefined
                const atMinWeight =
                  bowflexEquip !== null && resolvedWeight !== undefined
                    ? isAtMinBowflexWeight(bowflexEquip, resolvedWeight)
                    : false
                const atMaxWeight =
                  bowflexEquip !== null && resolvedWeight !== undefined
                    ? isAtMaxBowflexWeight(bowflexEquip, resolvedWeight)
                    : false

                return (
                  <div key={exSummary.exerciseId} className="ios-card p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-semibold text-white">
                          {def.name}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          {bowflexEquip && resolvedWeight !== undefined ? (
                            <div className="inline-flex items-center gap-1 rounded-full border border-[#FF9F0A]/25 bg-[#FF9F0A]/12 p-0.5">
                              <button
                                type="button"
                                disabled={atMinWeight}
                                aria-label={`Decrease ${def.name} weight`}
                                onClick={() =>
                                  handleStepWeight(exSummary.exerciseId, -1)
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/30 text-[#FF9F0A] transition active:bg-black/55 disabled:opacity-30"
                              >
                                <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
                              </button>
                              <span className="px-1.5 text-[12px] font-semibold text-[#FF9F0A] tabular-nums">
                                {formatDialWeight(def, resolvedWeight)}
                              </span>
                              <button
                                type="button"
                                disabled={atMaxWeight}
                                aria-label={`Increase ${def.name} weight`}
                                onClick={() =>
                                  handleStepWeight(exSummary.exerciseId, 1)
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/30 text-[#FF9F0A] transition active:bg-black/55 disabled:opacity-30"
                              >
                                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[12px] font-medium text-[#8E8E93]">
                              Bodyweight
                            </span>
                          )}
                          <span className="text-[12px] text-[#8E8E93] tabular-nums">
                            Total {exSummary.totalValue}
                            {isSeconds ? 's' : def.perLegSet ? ' reps/leg' : ' reps'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddQuickSet(exSummary.exerciseId)}
                        className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#30D158]/18 px-3 text-[12px] font-semibold text-[#30D158] transition active:bg-[#30D158]/30"
                      >
                        <Plus className="h-3.5 w-3.5" /> Set
                      </button>
                    </div>

                    {exSummary.sets.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {exSummary.sets.map((val, idx) => (
                          <div
                            key={`${exSummary.exerciseId}-${idx}`}
                            className="flex items-center gap-2 rounded-full border border-white/[0.06] bg-[#2C2C2E] py-1 pr-1.5 pl-3 text-[12px] font-semibold text-white"
                          >
                            <span className="text-[#8E8E93] tabular-nums">
                              S{idx + 1}
                            </span>
                            <button
                              type="button"
                              aria-label={`Decrease set ${idx + 1} ${isSeconds ? 'seconds' : 'reps'}`}
                              onClick={() =>
                                handleAdjustSet(exSummary.exerciseId, idx, -step)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white/85 transition active:bg-white/[0.18]"
                            >
                              <Minus className="h-3.5 w-3.5 stroke-[2.4]" />
                            </button>
                            <span className="min-w-7 text-center text-[13px] font-bold tabular-nums">
                              {val}
                              {isSeconds ? 's' : ''}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase set ${idx + 1} ${isSeconds ? 'seconds' : 'reps'}`}
                              onClick={() =>
                                handleAdjustSet(exSummary.exerciseId, idx, step)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white/85 transition active:bg-white/[0.18]"
                            >
                              <Plus className="h-3.5 w-3.5 stroke-[2.4]" />
                            </button>
                            <span
                              className="h-4 w-px bg-white/[0.1]"
                              aria-hidden="true"
                            />
                            <button
                              type="button"
                              aria-label={`Remove set ${idx + 1}`}
                              onClick={() =>
                                handleRemoveSet(exSummary.exerciseId, idx)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF453A]/12 text-[#FF453A]/85 transition active:bg-[#FF453A]/25 active:text-[#FF453A]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-[12px] text-[#8E8E93]">
                        No sets tapped during the timer — tap + Set to log reps for Level-Up tracking.
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Effort Feel & Optional 1-Line Session Note */}
          {session.sessionKind !== 'rest' && (
            <div className="ios-card space-y-2.5 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#8E8E93]">
                  How did it feel?
                </span>
                <div className="flex gap-1 rounded-[10px] bg-[#2C2C2E] p-0.5">
                  {FEEL_OPTIONS.map((opt) => {
                    const active = session.feel === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateSession(
                            withDraftNotes({
                              ...session,
                              feel: active ? undefined : opt.id,
                            }),
                          )
                        }
                        className={`rounded-[8px] px-3 py-1 text-[12px] font-semibold transition ${
                          active ? opt.activeClass : 'text-[#8E8E93]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <p className="text-[11px] leading-snug text-[#8E8E93]">
                {activeFeelMeta
                  ? activeFeelMeta.hint
                  : "Tap to tune next week's Bowflex dial & fatigue coaching"}
              </p>

              <input
                type="text"
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={() => {
                  commitNotes()
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    commitNotes()
                    e.currentTarget.blur()
                  }
                }}
                maxLength={140}
                placeholder="Add a quick note (e.g. bench notch 3, shoulder felt great)"
                className="w-full rounded-[12px] bg-[#2C2C2E] px-3 py-2.5 text-[13px] text-white placeholder-[#8E8E93] outline-none focus:ring-1 focus:ring-[#FF9F0A]"
              />
            </div>
          )}
        </div>

        {/* Sticky Footer Actions: Optional 2-Min Cool-Down + Share Card + Done */}
        <div className="border-t border-white/[0.08] px-4 py-3 safe-bottom">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-2.5">
            {onStartCooldown && !isRest && (
              <button
                type="button"
                onClick={() => {
                  voicedVictoryRef.current?.pause()
                  commitNotes()
                  unlockAudio()
                  onStartCooldown()
                }}
                className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[15px] border border-[#30D158]/35 bg-[#30D158]/16 px-4 text-[14px] font-semibold text-[#30D158] transition active:bg-[#30D158]/28 md:h-[52px] md:w-auto md:flex-1"
              >
                <Wind className="h-4 w-4 shrink-0" />
                <span>2-Min Cool-Down Stretch</span>
              </button>
            )}

            <div className="flex items-center gap-2.5 md:contents">
              <button
                type="button"
                onClick={handleShareCard}
                disabled={shareState === 'sharing'}
                className={`flex h-[48px] shrink-0 items-center justify-center gap-2 rounded-[16px] border px-4 text-[14px] font-semibold transition active:opacity-75 disabled:opacity-60 md:h-[52px] ${
                  shareState === 'shared' || shareState === 'downloaded'
                    ? 'border-[#30D158]/35 bg-[#30D158]/16 text-[#30D158]'
                    : 'border-white/[0.1] bg-[#2C2C2E] text-white'
                }`}
              >
                {shareState === 'shared' || shareState === 'downloaded' ? (
                  <>
                    <Check className="h-4 w-4 stroke-[2.5]" />
                    <span>{shareState === 'shared' ? 'Shared!' : 'Saved PNG'}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" />
                    <span>{shareState === 'sharing' ? 'Creating…' : 'Share Card'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDone}
                className={`flex h-[48px] flex-1 items-center justify-center rounded-[16px] bg-white text-[16px] font-semibold text-black transition active:opacity-75 md:h-[52px] ${
                  onStartCooldown && !isRest ? 'md:flex-none md:px-7' : ''
                }`}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

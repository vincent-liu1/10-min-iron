import {
  Award,
  BatteryCharging,
  Check,
  Flame,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Wind,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatDialWeight, isBowflexEquipment } from '../data/bowflex'
import {
  getCoachVideoId,
  getDemoPosterUrl,
  getDemoVideoUrl,
} from '../data/demoVideos'
import { getExercise } from '../data/exercises'
import { formatDuration } from '../data/schedule'
import type {
  ExerciseDefinition,
  SessionFeel,
  TrainerTheme,
  WorkoutSession,
} from '../types'
import { unlockAudio, unlockVoice } from '../utils/audio'
import type { ExerciseProgressInsight, StreakStats } from '../utils/overload'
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
  trainerTheme?: TrainerTheme
  onStartCooldown?: () => void
  onUpdateSession: (updated: WorkoutSession) => void
  onClose: () => void
}

export function PostWorkoutSummary({
  session,
  insights,
  streakStats,
  customExercises,
  trainerTheme = 'wine-burgundy',
  onStartCooldown,
  onUpdateSession,
  onClose,
}: PostWorkoutSummaryProps) {
  const isCore = session.sessionKind === 'core'
  const isRest = session.sessionKind === 'rest'
  const { currentWeek, weeklyStreak } = streakStats
  const [shareState, setShareState] = useState<
    'idle' | 'sharing' | 'shared' | 'downloaded'
  >('idle')
  const [failedVictoryVideoId, setFailedVictoryVideoId] = useState<string | null>(null)
  const shareTimerRef = useRef<number | null>(null)
  const victoryVideoRef = useRef<HTMLVideoElement | null>(null)

  const victoryVideoId = getCoachVideoId('victory', trainerTheme)
  const showVictoryVideo = !isRest && failedVictoryVideoId !== victoryVideoId

  useEffect(() => {
    if (!showVictoryVideo) return
    const el = victoryVideoRef.current
    if (!el) return
    el.muted = true
    const playPromise = el.play()
    if (playPromise) {
      playPromise.catch(() => {
        // Autoplay may wait for gesture in low-power mode; poster stays visible
      })
    }
  }, [showVictoryVideo, victoryVideoId])

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current)
      }
    }
  }, [])

  const handleShareCard = async () => {
    if (shareState === 'sharing') return
    setShareState('sharing')
    try {
      const outcome = await shareWorkoutCard({
        session,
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
    } catch {
      setShareState('idle')
    }
  }

  const ringStroke = isCore ? '#30D158' : '#64D2FF'
  const activeFeelMeta = FEEL_OPTIONS.find((opt) => opt.id === session.feel)

  const handleAddQuickSet = (exerciseId: string) => {
    const def = getExercise(exerciseId, customExercises)
    const nextExercises = session.exercises.map((ex) => {
      if (ex.exerciseId !== exerciseId) return ex
      const val =
        ex.sets.length > 0 ? ex.sets[ex.sets.length - 1] : def.defaultRepsPerSet
      const nextSets = [...ex.sets, val]
      return {
        ...ex,
        sets: nextSets,
        totalValue: nextSets.reduce((a, b) => a + b, 0),
      }
    })
    onUpdateSession({ ...session, exercises: nextExercises })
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
    onUpdateSession({ ...session, exercises: nextExercises })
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
    onUpdateSession({ ...session, exercises: nextExercises })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md md:items-center md:p-4">
      <div className="animate-sheet-up flex max-h-[92vh] w-full max-w-[500px] flex-col overflow-hidden rounded-t-[28px] border border-white/[0.1] bg-[#141416] shadow-2xl md:max-w-2xl md:rounded-[28px]">
        {/* iOS Drag Handle */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Clean Apple Fitness Completion Header */}
        {showVictoryVideo ? (
          <div className="border-b border-white/[0.08] px-4 pt-3 pb-3.5 md:px-5 md:pt-4 md:pb-4">
            <div className="flex items-center justify-between gap-3 md:gap-4">
              <div className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <div className="relative flex h-[54px] w-[54px] shrink-0 items-center justify-center md:h-[62px] md:w-[62px]">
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
                          floodOpacity="0.45"
                        />
                      </filter>
                    </defs>
                    <circle
                      cx="34"
                      cy="34"
                      r={RING_RADIUS}
                      fill={
                        isCore
                          ? 'rgba(48, 209, 88, 0.12)'
                          : 'rgba(100, 210, 255, 0.12)'
                      }
                      stroke="rgba(255, 255, 255, 0.1)"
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
                    className={`relative h-6 w-6 stroke-[2.8] md:h-7 md:w-7 ${
                      isCore ? 'text-[#30D158]' : 'text-[#64D2FF]'
                    }`}
                  />
                </div>

                <div className="min-w-0">
                  <h2 className="font-display text-[20px] font-bold leading-tight tracking-tight text-white md:text-[23px]">
                    Workout Complete
                  </h2>
                  <p className="mt-0.5 truncate text-[12px] text-[#8E8E93] md:text-[13px]">
                    {session.title}
                    {session.durationSeconds > 0
                      ? ` · ${formatDuration(session.durationSeconds)}`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="relative aspect-video w-[136px] shrink-0 overflow-hidden rounded-2xl border border-[#30D158]/35 bg-[#111113] ring-1 ring-[#FF9F0A]/20 shadow-[0_0_24px_rgba(48,209,88,0.16)] sm:w-[168px] md:w-[208px]">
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
                  className="pointer-events-none h-full w-full object-cover"
                />
                <span className="pointer-events-none absolute right-1.5 bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#FF9F0A]/35 bg-black/55 text-[#FF9F0A] backdrop-blur-md">
                  <Sparkles className="h-3 w-3" />
                </span>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 md:mt-3">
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
                <span className="inline-flex items-center gap-1 rounded-full bg-[#1C1C1E] px-3 py-1 text-[12px] font-semibold text-[#FF9F0A] tabular-nums">
                  <Flame className="h-3.5 w-3.5 fill-[#FF9F0A]" />
                  {weeklyStreak}w Streak
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="border-b border-white/[0.08] px-5 pt-4 pb-5 text-center">
            <div className="relative mx-auto flex h-[68px] w-[68px] items-center justify-center">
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
                      floodOpacity="0.45"
                    />
                  </filter>
                </defs>
                <circle
                  cx="34"
                  cy="34"
                  r={RING_RADIUS}
                  fill={isCore ? 'rgba(48, 209, 88, 0.12)' : 'rgba(100, 210, 255, 0.12)'}
                  stroke="rgba(255, 255, 255, 0.1)"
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
                className={`relative h-7 w-7 stroke-[2.8] ${
                  isCore ? 'text-[#30D158]' : 'text-[#64D2FF]'
                }`}
              />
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
                <span className="inline-flex items-center gap-1 rounded-full bg-[#1C1C1E] px-3 py-1 text-[12px] font-semibold text-[#FF9F0A] tabular-nums">
                  <Flame className="h-3.5 w-3.5 fill-[#FF9F0A]" />
                  {weeklyStreak}w Streak
                </span>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Insights & Set Review */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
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
                const def = getExercise(exSummary.exerciseId, customExercises)
                const isSeconds = def.trackingUnit === 'seconds'
                const step = isSeconds ? 5 : 1

                return (
                  <div key={exSummary.exerciseId} className="ios-card p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[15px] font-semibold text-white">
                          {def.name}
                        </div>
                        <div className="text-[12px] text-[#8E8E93]">
                          {isBowflexEquipment(def.equipment)
                            ? formatDialWeight(def, exSummary.weight)
                            : 'Bodyweight'}
                          {' · '}
                          Total {exSummary.totalValue}
                          {isSeconds ? 's' : def.perLegSet ? ' reps/leg' : ' reps'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddQuickSet(exSummary.exerciseId)}
                        className="flex h-9 items-center gap-1 rounded-full bg-[#30D158]/18 px-3 text-[12px] font-semibold text-[#30D158] active:bg-[#30D158]/30"
                      >
                        <Plus className="h-3.5 w-3.5" /> Set
                      </button>
                    </div>

                    {exSummary.sets.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {exSummary.sets.map((val, idx) => (
                          <div
                            key={`${exSummary.exerciseId}-${idx}`}
                            className="flex items-center gap-1 rounded-full bg-[#2C2C2E] px-2.5 py-1 text-[12px] font-semibold text-white"
                          >
                            <span className="text-[#8E8E93]">S{idx + 1}</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdjustSet(exSummary.exerciseId, idx, -step)
                              }
                              className="px-1.5 text-[#8E8E93] active:text-white"
                            >
                              −
                            </button>
                            <span className="min-w-6 text-center tabular-nums">
                              {val}
                              {isSeconds ? 's' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdjustSet(exSummary.exerciseId, idx, step)
                              }
                              className="px-1.5 text-[#8E8E93] active:text-white"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              aria-label="Remove set"
                              onClick={() =>
                                handleRemoveSet(exSummary.exerciseId, idx)
                              }
                              className="ml-0.5 text-[#8E8E93] active:text-[#FF453A]"
                            >
                              <Trash2 className="h-3 w-3" />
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
                          onUpdateSession({
                            ...session,
                            feel: active ? undefined : opt.id,
                          })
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
                value={session.notes ?? ''}
                onChange={(e) =>
                  onUpdateSession({
                    ...session,
                    notes: e.target.value || undefined,
                  })
                }
                maxLength={140}
                placeholder="Add a quick note (e.g. bench notch 3, shoulder felt great)"
                className="w-full rounded-[12px] bg-[#2C2C2E] px-3 py-2.5 text-[13px] text-white placeholder-[#8E8E93] outline-none focus:ring-1 focus:ring-[#FF9F0A]"
              />
            </div>
          )}
        </div>

        {/* Footer Actions: Optional 2-Min Cool-Down + Share Card + Done */}
        <div className="border-t border-white/[0.08] px-4 py-3 safe-bottom">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-2.5">
            {onStartCooldown && !isRest && (
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  unlockVoice()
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
                onClick={onClose}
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

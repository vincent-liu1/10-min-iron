import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  Moon,
  Play,
  SlidersHorizontal,
  Timer,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  EQUIPMENT_SHORT_LABELS,
  formatDialWeight,
  getEquipmentDialPrefix,
  hasBowflexDialConflict,
  isBowflexEquipment,
} from '../data/bowflex'
import { getDemoPosterUrl, getDemoVideoUrl } from '../data/demoVideos'
import { getExercise, THURSDAY_ABS_FINISHERS } from '../data/exercises'
import {
  formatShortDate,
  getTrainingWeekDateKeys,
  getTrainingWeekStart,
  parseDateKey,
} from '../data/schedule'
import type {
  AbsFinisherId,
  AppDataState,
  BikeMode,
  DayDurationOverride,
  DayOfWeek,
  DaySlotConfig,
  ExerciseRepTargetOverride,
  MobilityRoutineKind,
  SessionDurationMinutes,
  StrengthFormat,
  TrainerTheme,
} from '../types'
import { stopVoice, unlockAudio, unlockVoice } from '../utils/audio'
import { computeExercisePRs, getLastExerciseSummary } from '../utils/overload'
import { ExerciseAnimation } from './ExerciseAnimation'
import { ExerciseCard } from './ExerciseCard'

const DURATION_OPTIONS: readonly SessionDurationMinutes[] = [5, 8, 10, 12, 15]

interface TodayViewProps {
  selectedDay: DayOfWeek
  todayDay: DayOfWeek
  todayKey: string
  dayConfig: DaySlotConfig
  dayDuration: DayDurationOverride
  state: AppDataState
  muted: boolean
  onJumpToToday: () => void
  onToggleMute: () => void
  getExerciseWeight: (exerciseId: string) => number | undefined
  onSelectWeight: (exerciseId: string, weight: number) => void
  onStepWeight: (exerciseId: string, direction: -1 | 1) => void
  onSetFormat: (format: StrengthFormat) => void
  onSetDayDuration: (override: DayDurationOverride) => void
  onUpdateRepTarget: (exerciseId: string, override: ExerciseRepTargetOverride | null) => void
  onOpenSwap: (slot: 'A' | 'B') => void
  onQuickSwapExercise: (slot: 'A' | 'B', exerciseId: string) => void
  onDismissLevelUp: (exerciseId: string) => void
  onStartStrengthTimer: (options: {
    durationMinutes: SessionDurationMinutes
    includeRampUp: boolean
    format: StrengthFormat
  }) => void
  onOpenQuickLog: () => void
  onStartBike: (mode: BikeMode, chainAbsFinisher?: AbsFinisherId) => void
  onStartStandaloneAbsFinisher: (finisherId: AbsFinisherId) => void
  onSelectAbsFinisher: (finisherId: AbsFinisherId) => void
  onMarkRestDay: () => void
  trainerTheme?: TrainerTheme
  onStartMobility?: (kind: MobilityRoutineKind) => void
}

export function TodayView({
  selectedDay,
  todayDay,
  todayKey,
  dayConfig,
  dayDuration,
  state,
  muted,
  onJumpToToday,
  onToggleMute,
  getExerciseWeight,
  onSelectWeight,
  onStepWeight,
  onSetFormat,
  onSetDayDuration,
  onUpdateRepTarget,
  onOpenSwap,
  onQuickSwapExercise,
  onDismissLevelUp,
  onStartStrengthTimer,
  onOpenQuickLog,
  onStartBike,
  onStartStandaloneAbsFinisher,
  onSelectAbsFinisher,
  onMarkRestDay,
  trainerTheme = 'wine-burgundy',
  onStartMobility,
}: TodayViewProps) {
  const [bikeMode, setBikeMode] = useState<BikeMode>('hiit')
  const [includeAbsFinisher, setIncludeAbsFinisher] = useState(true)
  const [failedMobilityPosterId, setFailedMobilityPosterId] = useState<string | null>(
    null,
  )
  const [failedBikePreviewId, setFailedBikePreviewId] = useState<string | null>(null)
  const bikePreviewVideoRef = useRef<HTMLVideoElement | null>(null)

  const isCore = dayConfig.kind === 'core'
  const isBikeDay = Boolean(dayConfig.isBikeDay && !isCore)
  const bikePreviewVideoId =
    bikeMode === 'hiit' ? 'stationary-bike-sprint' : 'stationary-bike-steady'
  const showBikePreviewVideo =
    isBikeDay && failedBikePreviewId !== bikePreviewVideoId

  useEffect(() => {
    if (!showBikePreviewVideo) return
    const el = bikePreviewVideoRef.current
    if (!el) return
    el.muted = true
    const playPromise = el.play()
    if (playPromise) {
      playPromise.catch(() => {
        // Autoplay may wait for gesture in low-power mode; poster stays visible
      })
    }
  }, [bikePreviewVideoId, showBikePreviewVideo])

  const { customExercises, exerciseRepTargets } = state.settings
  const exerciseA = getExercise(dayConfig.exerciseAId, customExercises, exerciseRepTargets)
  const exerciseB = getExercise(dayConfig.exerciseBId, customExercises, exerciseRepTargets)
  const weightA = getExerciseWeight(exerciseA.id)
  const weightB = getExerciseWeight(exerciseB.id)
  const dialConflict = hasBowflexDialConflict(exerciseA, exerciseB)

  const exercisePRs = useMemo(
    () => computeExercisePRs(state.sessions, customExercises),
    [state.sessions, customExercises],
  )

  const lastA = getLastExerciseSummary(exerciseA.id, state.sessions)
  const lastB = getLastExerciseSummary(exerciseB.id, state.sessions)

  const selectedDayWeekDateKey = useMemo(() => {
    if (selectedDay === todayDay) return todayKey
    const weekStart = getTrainingWeekStart(parseDateKey(todayKey))
    const weekDays = getTrainingWeekDateKeys(weekStart)
    return weekDays.find((d) => d.dayOfWeek === selectedDay)?.dateKey ?? todayKey
  }, [selectedDay, todayDay, todayKey])

  const loggedTodayForSlot = state.sessions.find(
    (s) =>
      s.scheduledDay === selectedDay &&
      (s.dateKey === todayKey || s.dateKey === selectedDayWeekDateKey),
  )

  const selectedFinisher = state.settings.defaultAbsFinisher
  const workBlockMinutes = dayDuration.includeRampUp
    ? Math.max(3, dayDuration.durationMinutes - 2)
    : dayDuration.durationMinutes

  const dialChecklistItems = [
    { slot: 'A' as const, ex: exerciseA, weight: weightA },
    { slot: 'B' as const, ex: exerciseB, weight: weightB },
  ].filter((item) => isBowflexEquipment(item.ex.equipment) && item.weight !== undefined)

  const dayHeaderCard = (
    <div className="ios-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12px] font-semibold">
          <span className={isCore ? 'text-[#FF9F0A]' : 'text-[#64D2FF]'}>
            {isCore ? 'Core Weighted' : 'Optional'}
          </span>
          <span className="text-[#48484A]">·</span>
          <span className="text-[#8E8E93]">{dayConfig.scheduleTag}</span>
        </div>

        {selectedDay !== todayDay && (
          <button
            type="button"
            onClick={onJumpToToday}
            className="text-[13px] font-semibold text-[#0A84FF] active:opacity-60"
          >
            Today
          </button>
        )}
      </div>

      <h2 className="font-display mt-1 text-[26px] font-bold tracking-tight text-white leading-tight">
        {dayConfig.label} · {dayConfig.title}
      </h2>
      <p className="mt-1 text-[13px] text-[#8E8E93]">
        {isCore
          ? `${dayDuration.includeRampUp ? '2:00 ramp-up + ' : ''}${workBlockMinutes}:00 working block · Counts toward weekly goal`
          : isBikeDay
            ? '10-min ride + optional 2-min abs · Streak-safe if skipped'
            : `${dayDuration.durationMinutes}-min timed session · Adds a bonus day · Streak-safe if skipped`}
      </p>

      {loggedTodayForSlot && (
        <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-[#30D158]/12 px-3 py-2 text-[12px] font-medium text-[#30D158]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            {loggedTodayForSlot.sessionKind === 'rest'
              ? loggedTodayForSlot.dateKey === todayKey
                ? 'Logged as Rest Day today.'
                : `Marked as Rest Day (${formatShortDate(loggedTodayForSlot.dateKey)}).`
              : loggedTodayForSlot.dateKey === todayKey
                ? `Logged today (${loggedTodayForSlot.title}).`
                : `Logged ${formatShortDate(loggedTodayForSlot.dateKey)} (${loggedTodayForSlot.title}).`}
          </span>
        </div>
      )}
    </div>
  )

  const mobilityPreviewId = 'mobility-thoracic-rotations'
  const showMobilityPoster = failedMobilityPosterId !== mobilityPreviewId

  const studioMobilityCard = onStartMobility ? (
    <div className="ios-card p-3">
      <div className="flex items-center gap-3">
        {showMobilityPoster && (
          <div className="aspect-video w-[68px] shrink-0 overflow-hidden rounded-[10px] border border-white/[0.1] bg-[#111113]">
            <img
              src={getDemoPosterUrl(mobilityPreviewId)}
              alt="Studio mobility thoracic stretch preview"
              onError={() => setFailedMobilityPosterId(mobilityPreviewId)}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-white">
              Studio Mobility
            </span>
            <span className="text-[11px] font-medium text-[#8E8E93] tabular-nums">
              4 × 30s
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-[#8E8E93]">
            {trainerTheme !== 'wine-burgundy'
              ? '4 × 30s guided stretches · Wine Burgundy kit'
              : 'Guided desk-to-iron prep & post-lift stretch'}
          </p>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            unlockAudio()
            unlockVoice()
            onStartMobility('warmup')
          }}
          className="flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[#FF9F0A]/28 bg-[#FF9F0A]/14 px-3 text-[12px] font-semibold text-[#FF9F0A] transition active:bg-[#FF9F0A]/25"
        >
          <Flame className="h-3.5 w-3.5 shrink-0" />
          <span>2-Min Warm-Up</span>
        </button>

        <button
          type="button"
          onClick={() => {
            unlockAudio()
            unlockVoice()
            onStartMobility('cooldown')
          }}
          className="flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[#30D158]/28 bg-[#30D158]/14 px-3 text-[12px] font-semibold text-[#30D158] transition active:bg-[#30D158]/25"
        >
          <Wind className="h-3.5 w-3.5 shrink-0" />
          <span>2-Min Cool-Down</span>
        </button>
      </div>
    </div>
  ) : null

  return (
    <div className="safe-x pb-32 md:pb-10">
      {/* ==================== THURSDAY BIKE & CORE / REST ==================== */}
      {isBikeDay ? (
        <div className="duo-book-grid">
          {/* Left Pane */}
          <div className="space-y-3.5">
            {dayHeaderCard}

            <div className="ios-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bike className="h-4 w-4 text-[#64D2FF]" />
                  <h3 className="text-[15px] font-semibold text-white">
                    10-Min Stationary Bike
                  </h3>
                </div>
                <span className="text-[12px] font-medium text-[#8E8E93]">
                  Bonus
                </span>
              </div>

              {/* Native iOS Segmented Control */}
              <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                <button
                  type="button"
                  onClick={() => setBikeMode('hiit')}
                  className={`min-h-11 rounded-[9px] px-3 py-1.5 text-[13px] font-semibold transition ${
                    bikeMode === 'hiit'
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  10-Min HIIT
                </button>
                <button
                  type="button"
                  onClick={() => setBikeMode('steady')}
                  className={`min-h-11 rounded-[9px] px-3 py-1.5 text-[13px] font-semibold transition ${
                    bikeMode === 'steady'
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  Steady Spin
                </button>
              </div>

              <div className="relative mt-3 aspect-video w-full overflow-hidden rounded-[14px] border border-white/[0.06] bg-[#111113]">
                {showBikePreviewVideo ? (
                  <video
                    key={bikePreviewVideoId}
                    ref={bikePreviewVideoRef}
                    src={getDemoVideoUrl(bikePreviewVideoId)}
                    poster={getDemoPosterUrl(bikePreviewVideoId)}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="metadata"
                    onError={() => setFailedBikePreviewId(bikePreviewVideoId)}
                    aria-label={
                      bikeMode === 'hiit'
                        ? '10-Min Bike HIIT sprint preview'
                        : 'Steady Spin preview'
                    }
                    className="pointer-events-none h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1C1C1E] via-[#121214] to-black px-4 text-center">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-full ${
                        bikeMode === 'hiit'
                          ? 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
                          : 'bg-[#64D2FF]/18 text-[#64D2FF]'
                      }`}
                    >
                      <Bike className="h-5 w-5" />
                    </div>
                    <div className="font-display mt-2 text-[14px] font-bold text-white">
                      {bikeMode === 'hiit' ? '10-Min Standing HIIT' : '10-Min Zone 2 Spin'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#8E8E93]">
                      {bikeMode === 'hiit'
                        ? '6× 20s hard sprints · 40s easy recovery'
                        : 'Smooth 75–90 RPM conversational cadence'}
                    </div>
                  </div>
                )}
                <span
                  className={`pointer-events-none absolute top-2 right-2.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md ${
                    bikeMode === 'hiit'
                      ? 'border-[#FF9F0A]/35 bg-[#FF9F0A]/20 text-[#FF9F0A]'
                      : 'border-white/[0.1] bg-black/50 text-[#64D2FF]'
                  }`}
                >
                  {bikeMode === 'hiit' ? 'Standing HIIT' : 'Zone 2 Spin'}
                </span>
              </div>

              {bikeMode === 'hiit' ? (
                <div className="mt-3 rounded-[14px] bg-[#2C2C2E]/70 p-3">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#8E8E93]">
                    <span>2:00 Warm-Up</span>
                    <span className="text-[#FF9F0A]">6× 20s Sprint / 40s Easy</span>
                    <span>2:00 Cool</span>
                  </div>
                  <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full">
                    <div className="w-[20%] bg-[#64D2FF]/70" />
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="flex w-[10%] gap-0.5">
                        <div className="w-1/3 bg-[#FF9F0A]" />
                        <div className="w-2/3 bg-[#30D158]/60" />
                      </div>
                    ))}
                    <div className="w-[20%] bg-[#0A84FF]/70" />
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-[13px] text-[#8E8E93]">
                  10:00 smooth Zone 2 spin at conversational cadence.
                </p>
              )}

              {/* Unfolded Inline Primary CTA */}
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  unlockVoice()
                  onStartBike(bikeMode, includeAbsFinisher ? selectedFinisher : undefined)
                }}
                className="mt-4 hidden h-[52px] w-full items-center justify-center gap-2 rounded-[16px] bg-[#0A84FF] px-5 text-[16px] font-semibold text-white transition active:opacity-75 md:flex"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  Start {bikeMode === 'hiit' ? '10-Min Bike HIIT' : 'Steady Spin'}
                </span>
              </button>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio()
                    unlockVoice()
                    onStartStandaloneAbsFinisher(selectedFinisher)
                  }}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-[12px] bg-[#2C2C2E] px-3 text-[13px] font-semibold text-white transition active:bg-[#3A3A3C]"
                >
                  <Timer className="h-4 w-4 text-[#64D2FF]" />
                  <span>2-Min Abs Only</span>
                </button>

                <button
                  type="button"
                  onClick={onMarkRestDay}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-[12px] bg-[#2C2C2E] px-3 text-[13px] font-semibold text-[#EBEBF5]/85 transition active:bg-[#3A3A3C]"
                >
                  <Moon className="h-4 w-4 text-[#8E8E93]" />
                  <span>Mark Rest Day</span>
                </button>
              </div>
            </div>

            {studioMobilityCard}
          </div>

          {/* Right Pane */}
          <div className="space-y-3.5">
            <div className="ios-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[15px] font-semibold text-white">
                    2-Min Abs Finisher
                  </div>
                  <div className="text-[12px] text-[#8E8E93]">
                    Optional quick launch after your ride
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIncludeAbsFinisher((v) => !v)}
                  className={`h-8 rounded-full px-3 text-[12px] font-semibold transition ${
                    includeAbsFinisher
                      ? 'bg-[#30D158]/20 text-[#30D158]'
                      : 'bg-[#2C2C2E] text-[#8E8E93]'
                  }`}
                >
                  {includeAbsFinisher ? 'On' : 'Off'}
                </button>
              </div>

              <div className="mt-3">
                <ExerciseAnimation exercise={getExercise(selectedFinisher)} />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                {THURSDAY_ABS_FINISHERS.map((finisher) => {
                  const active = selectedFinisher === finisher.id
                  return (
                    <button
                      key={finisher.id}
                      type="button"
                      onClick={() => onSelectAbsFinisher(finisher.id)}
                      className={`min-h-10 rounded-[9px] px-1.5 py-1 text-[11px] font-semibold leading-tight transition ${
                        active ? 'bg-[#48484A] text-white' : 'text-[#8E8E93]'
                      }`}
                    >
                      {finisher.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      ) : isCore ? (
        /* ==================== CORE WEIGHTED DAYS (FRI–MON) ==================== */
        <div className="duo-book-grid">
          {/* Left Pane */}
          <div className="space-y-3.5">
            {dayHeaderCard}

            {/* Pre-Set Your Dials */}
            <div className="ios-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal
                    className={`h-4 w-4 ${
                      dialConflict ? 'text-[#FF9F0A]' : 'text-[#30D158]'
                    }`}
                  />
                  <h3 className="text-[14px] font-semibold text-white">
                    Pre-Set Your Dials
                  </h3>
                </div>
                {dialConflict ? (
                  <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#FF9F0A]">
                    <AlertTriangle className="h-3.5 w-3.5" /> Re-Dial Needed
                  </span>
                ) : (
                  <span className="text-[12px] font-medium text-[#30D158]">
                    Zero Re-Dial
                  </span>
                )}
              </div>

              {dialChecklistItems.length > 0 ? (
                <div
                  className={`mt-3 grid gap-2.5 ${
                    dialChecklistItems.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                  }`}
                >
                  {dialChecklistItems.map(({ slot, ex, weight }) => {
                    const prefix = isBowflexEquipment(ex.equipment)
                      ? getEquipmentDialPrefix(ex.equipment)
                      : EQUIPMENT_SHORT_LABELS[ex.equipment]
                    return (
                      <div key={slot} className="ios-well px-3 py-2.5">
                        <div className="text-[11px] font-medium text-[#8E8E93]">
                          {slot} · {prefix}
                        </div>
                        <div className="font-rounded mt-0.5 text-[17px] font-bold text-white tabular-nums">
                          {formatDialWeight(ex, weight)}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="mt-2 text-[12px] text-[#8E8E93]">
                  Bodyweight &amp; fixed-station moves — no dials needed.
                </p>
              )}

              {dialConflict && (
                <p className="mt-2.5 text-[12px] text-[#FF9F0A]">
                  Both slots use {EQUIPMENT_SHORT_LABELS[exerciseA.equipment]}. Swap one to avoid mid-workout re-dialing.
                </p>
              )}
            </div>

            {/* Working Format & Editable Duration (Native iOS Segmented Controls) */}
            <div className="ios-card space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-white">
                  Working Block
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSetDayDuration({
                      ...dayDuration,
                      includeRampUp: !dayDuration.includeRampUp,
                    })
                  }
                  className={`min-h-8 rounded-full px-3 py-1 text-[12px] font-semibold transition ${
                    dayDuration.includeRampUp
                      ? 'bg-[#64D2FF]/15 text-[#64D2FF]'
                      : 'bg-[#2C2C2E] text-[#8E8E93]'
                  }`}
                >
                  {dayDuration.includeRampUp ? '2m Ramp-Up On' : '2m Ramp-Up Off'}
                </button>
              </div>

              <div className="grid grid-cols-5 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                {DURATION_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() =>
                      onSetDayDuration({
                        ...dayDuration,
                        durationMinutes: mins,
                      })
                    }
                    className={`min-h-9 rounded-[9px] text-[12px] font-semibold tabular-nums transition ${
                      dayDuration.durationMinutes === mins
                        ? 'bg-[#48484A] text-white'
                        : 'text-[#8E8E93]'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                <button
                  type="button"
                  onClick={() => onSetFormat('emom')}
                  className={`min-h-11 rounded-[9px] px-3 py-1.5 text-center transition ${
                    dayConfig.defaultFormat === 'emom'
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  <div className="text-[13px] font-semibold">EMOM</div>
                  <div className="text-[10px] opacity-75">A odd · B even</div>
                </button>

                <button
                  type="button"
                  onClick={() => onSetFormat('density')}
                  className={`min-h-11 rounded-[9px] px-3 py-1.5 text-center transition ${
                    dayConfig.defaultFormat === 'density'
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  <div className="text-[13px] font-semibold">Density</div>
                  <div className="text-[10px] opacity-75">
                    +{state.settings.restTimerSeconds}s rest tap
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenQuickLog}
                className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#2C2C2E]/80 text-[13px] font-semibold text-[#0A84FF] transition active:bg-[#2C2C2E]"
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>Quick Log Without Timer</span>
              </button>
            </div>

            {/* Unfolded Inline Start Button */}
            <button
              type="button"
              onClick={() => {
                unlockAudio()
                unlockVoice()
                onStartStrengthTimer({
                  durationMinutes: dayDuration.durationMinutes,
                  includeRampUp: dayDuration.includeRampUp,
                  format: dayConfig.defaultFormat,
                })
              }}
              className="hidden h-[54px] w-full items-center justify-center gap-2 rounded-[16px] bg-[#FF9F0A] px-5 text-[16px] font-semibold text-black transition active:opacity-75 md:flex"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start {dayDuration.durationMinutes}-Min Workout</span>
            </button>

            {studioMobilityCard}
          </div>

          {/* Right Pane */}
          <div className="space-y-3.5">
            <ExerciseCard
              key={`${selectedDay}-A-${exerciseA.id}`}
              slot="A"
              exercise={exerciseA}
              dayKind={dayConfig.kind}
              weight={weightA}
              muted={muted}
              lastSummary={
                lastA ? { dateKey: lastA.session.dateKey, summary: lastA.summary } : null
              }
              pr={exercisePRs[exerciseA.id]}
              hasCustomTarget={Boolean(exerciseRepTargets[exerciseA.id])}
              levelUpSuggestion={state.settings.levelUpSuggestions[exerciseA.id]}
              onSelectWeight={(w) => onSelectWeight(exerciseA.id, w)}
              onStepWeight={(dir) => onStepWeight(exerciseA.id, dir)}
              onOpenSwap={() => onOpenSwap('A')}
              onDismissLevelUp={() => onDismissLevelUp(exerciseA.id)}
              onUpdateRepTarget={(ov) => onUpdateRepTarget(exerciseA.id, ov)}
            />

            <ExerciseCard
              key={`${selectedDay}-B-${exerciseB.id}`}
              slot="B"
              exercise={exerciseB}
              dayKind={dayConfig.kind}
              weight={weightB}
              muted={muted}
              lastSummary={
                lastB ? { dateKey: lastB.session.dateKey, summary: lastB.summary } : null
              }
              pr={exercisePRs[exerciseB.id]}
              hasCustomTarget={Boolean(exerciseRepTargets[exerciseB.id])}
              levelUpSuggestion={state.settings.levelUpSuggestions[exerciseB.id]}
              onSelectWeight={(w) => onSelectWeight(exerciseB.id, w)}
              onStepWeight={(dir) => onStepWeight(exerciseB.id, dir)}
              onOpenSwap={() => onOpenSwap('B')}
              onDismissLevelUp={() => onDismissLevelUp(exerciseB.id)}
              onUpdateRepTarget={(ov) => onUpdateRepTarget(exerciseB.id, ov)}
            />

            {selectedDay === 0 && exerciseB.id === 'chest-supported-incline-db-row' && (
              <div className="ios-card flex items-center justify-between gap-3 px-4 py-3 text-[12px] text-[#8E8E93]">
                <span>
                  Flat-only bench or skipping Tuesday? Quick-swap B to{' '}
                  <strong className="font-semibold text-white">Chin-Ups</strong> or{' '}
                  <strong className="font-semibold text-white">Pull-Ups</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => onOpenSwap('B')}
                  className="shrink-0 text-[13px] font-semibold text-[#FF9F0A] active:opacity-60"
                >
                  Swap
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ==================== OPTIONAL TIMED DAYS (TUE–WED — 10-MIN DEFAULT) ==================== */
        <div className="duo-book-grid">
          {/* Left Pane: Day Header + 10-Min Session Setup + Unfolded Start CTA */}
          <div className="space-y-3.5">
            {dayHeaderCard}

            <div className="ios-card space-y-3.5 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-white">
                  Session Timer
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!muted) {
                      stopVoice()
                    } else {
                      unlockAudio()
                      unlockVoice()
                    }
                    onToggleMute()
                  }}
                  className={`flex h-9 items-center gap-1.5 rounded-full bg-[#2C2C2E] px-3 text-[12px] font-semibold ${
                    muted ? 'text-[#8E8E93]' : 'text-[#30D158]'
                  }`}
                >
                  {muted ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5" /> Quiet
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" /> Sound On
                    </>
                  )}
                </button>
              </div>

              {/* Editable Duration (10m default, 5–15m options) */}
              <div className="grid grid-cols-5 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                {DURATION_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() =>
                      onSetDayDuration({
                        ...dayDuration,
                        durationMinutes: mins,
                      })
                    }
                    className={`min-h-10 rounded-[9px] text-[12px] font-semibold tabular-nums transition ${
                      dayDuration.durationMinutes === mins
                        ? 'bg-[#48484A] text-white'
                        : 'text-[#8E8E93]'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>

              {/* EMOM vs Density */}
              <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                <button
                  type="button"
                  onClick={() => onSetFormat('emom')}
                  className={`min-h-11 rounded-[9px] px-3 py-1.5 text-center transition ${
                    dayConfig.defaultFormat === 'emom'
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  <div className="text-[13px] font-semibold">EMOM</div>
                  <div className="text-[10px] opacity-75">A odd · B even</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSetFormat('density')}
                  className={`min-h-11 rounded-[9px] px-3 py-1.5 text-center transition ${
                    dayConfig.defaultFormat === 'density'
                      ? 'bg-[#48484A] text-white'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  <div className="text-[13px] font-semibold">Density</div>
                  <div className="text-[10px] opacity-75">
                    +{state.settings.restTimerSeconds}s rest tap
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenQuickLog}
                className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#2C2C2E]/80 text-[13px] font-semibold text-[#0A84FF] transition active:bg-[#2C2C2E]"
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>Quick Log Without Timer</span>
              </button>
            </div>

            {/* Unfolded Inline Start Button */}
            <button
              type="button"
              onClick={() => {
                unlockAudio()
                unlockVoice()
                onStartStrengthTimer({
                  durationMinutes: dayDuration.durationMinutes,
                  includeRampUp: false,
                  format: dayConfig.defaultFormat,
                })
              }}
              className="hidden h-[54px] w-full items-center justify-center gap-2 rounded-[16px] bg-[#0A84FF] px-5 text-[16px] font-semibold text-white transition active:opacity-75 md:flex"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start {dayDuration.durationMinutes}-Min Workout</span>
            </button>

            {studioMobilityCard}
          </div>

          {/* Right Pane: Exercise Cards A & B */}
          <div className="space-y-3.5">
            <ExerciseCard
              key={`${selectedDay}-A-${exerciseA.id}`}
              slot="A"
              exercise={exerciseA}
              dayKind={dayConfig.kind}
              weight={weightA}
              muted={muted}
              lastSummary={
                lastA ? { dateKey: lastA.session.dateKey, summary: lastA.summary } : null
              }
              pr={exercisePRs[exerciseA.id]}
              hasCustomTarget={Boolean(exerciseRepTargets[exerciseA.id])}
              levelUpSuggestion={state.settings.levelUpSuggestions[exerciseA.id]}
              onSelectWeight={(w) => onSelectWeight(exerciseA.id, w)}
              onStepWeight={(dir) => onStepWeight(exerciseA.id, dir)}
              onOpenSwap={() => onOpenSwap('A')}
              onDismissLevelUp={() => onDismissLevelUp(exerciseA.id)}
              onUpdateRepTarget={(ov) => onUpdateRepTarget(exerciseA.id, ov)}
            />

            <ExerciseCard
              key={`${selectedDay}-B-${exerciseB.id}`}
              slot="B"
              exercise={exerciseB}
              dayKind={dayConfig.kind}
              weight={weightB}
              muted={muted}
              lastSummary={
                lastB ? { dateKey: lastB.session.dateKey, summary: lastB.summary } : null
              }
              pr={exercisePRs[exerciseB.id]}
              hasCustomTarget={Boolean(exerciseRepTargets[exerciseB.id])}
              levelUpSuggestion={state.settings.levelUpSuggestions[exerciseB.id]}
              showWednesdayAbsQuickSwap={selectedDay === 3}
              onSelectWeight={(w) => onSelectWeight(exerciseB.id, w)}
              onStepWeight={(dir) => onStepWeight(exerciseB.id, dir)}
              onOpenSwap={() => onOpenSwap('B')}
              onQuickSwapExercise={(id) => onQuickSwapExercise('B', id)}
              onDismissLevelUp={() => onDismissLevelUp(exerciseB.id)}
              onUpdateRepTarget={(ov) => onUpdateRepTarget(exerciseB.id, ov)}
            />
          </div>
        </div>
      )}

      {/* Folded iPhone Docked Action Bar (Clean Bottom Edge) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pt-5 safe-bottom md:hidden">
        <div className="pointer-events-auto mx-auto max-w-[500px]">
          {isCore ? (
            <button
              type="button"
              onClick={() => {
                unlockAudio()
                unlockVoice()
                onStartStrengthTimer({
                  durationMinutes: dayDuration.durationMinutes,
                  includeRampUp: dayDuration.includeRampUp,
                  format: dayConfig.defaultFormat,
                })
              }}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] bg-[#FF9F0A] px-5 text-[16px] font-semibold text-black shadow-lg shadow-black/50 transition active:opacity-75"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start {dayDuration.durationMinutes}-Min Workout</span>
            </button>
          ) : isBikeDay ? (
            <button
              type="button"
              onClick={() => {
                unlockAudio()
                unlockVoice()
                onStartBike(bikeMode, includeAbsFinisher ? selectedFinisher : undefined)
              }}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] bg-[#0A84FF] px-5 text-[16px] font-semibold text-white shadow-lg shadow-black/50 transition active:opacity-75"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                Start {bikeMode === 'hiit' ? '10-Min Bike HIIT' : 'Steady Spin'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                unlockAudio()
                unlockVoice()
                onStartStrengthTimer({
                  durationMinutes: dayDuration.durationMinutes,
                  includeRampUp: false,
                  format: dayConfig.defaultFormat,
                })
              }}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] bg-[#0A84FF] px-5 text-[16px] font-semibold text-white shadow-lg shadow-black/50 transition active:opacity-75"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start {dayDuration.durationMinutes}-Min Workout</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

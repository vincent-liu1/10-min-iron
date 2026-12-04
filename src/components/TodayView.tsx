import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  ClipboardCheck,
  Moon,
  Play,
  SlidersHorizontal,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useState } from 'react'
import {
  EQUIPMENT_SHORT_LABELS,
  formatDialWeight,
  getEquipmentDialPrefix,
  hasBowflexDialConflict,
  isBowflexEquipment,
} from '../data/bowflex'
import { getExercise, THURSDAY_ABS_FINISHERS } from '../data/exercises'
import type {
  AbsFinisherId,
  AppDataState,
  BikeMode,
  DayOfWeek,
  DaySlotConfig,
  OptionalMode,
  StrengthFormat,
} from '../types'
import { unlockAudio } from '../utils/audio'
import { getLastExerciseSummary } from '../utils/overload'
import { ExerciseCard } from './ExerciseCard'
import { ParentModePanel } from './ParentModePanel'

interface TodayViewProps {
  selectedDay: DayOfWeek
  todayDay: DayOfWeek
  todayKey: string
  dayConfig: DaySlotConfig
  state: AppDataState
  muted: boolean
  onJumpToToday: () => void
  onToggleMute: () => void
  getExerciseWeight: (exerciseId: string) => number | undefined
  onStepWeight: (exerciseId: string, direction: -1 | 1) => void
  onSetFormat: (format: StrengthFormat) => void
  onOpenSwap: (slot: 'A' | 'B') => void
  onQuickSwapExercise: (slot: 'A' | 'B', exerciseId: string) => void
  onDismissLevelUp: (exerciseId: string) => void
  onStartStrengthTimer: (options: {
    durationMinutes: 5 | 10
    includeRampUp: boolean
    format: StrengthFormat
  }) => void
  onOpenQuickLog: () => void
  onAdjustParentCount: (exerciseId: string, delta: number) => void
  onClearParentDraft: () => void
  onSaveParentSession: () => void
  onStartBike: (mode: BikeMode, chainAbsFinisher?: AbsFinisherId) => void
  onStartStandaloneAbsFinisher: (finisherId: AbsFinisherId) => void
  onSelectAbsFinisher: (finisherId: AbsFinisherId) => void
  onMarkRestDay: () => void
}

export function TodayView({
  selectedDay,
  todayDay,
  todayKey,
  dayConfig,
  state,
  muted,
  onJumpToToday,
  onToggleMute,
  getExerciseWeight,
  onStepWeight,
  onSetFormat,
  onOpenSwap,
  onQuickSwapExercise,
  onDismissLevelUp,
  onStartStrengthTimer,
  onOpenQuickLog,
  onAdjustParentCount,
  onClearParentDraft,
  onSaveParentSession,
  onStartBike,
  onStartStandaloneAbsFinisher,
  onSelectAbsFinisher,
  onMarkRestDay,
}: TodayViewProps) {
  const [optionalMode, setOptionalMode] = useState<OptionalMode>('parent')
  const [quickTimerMinutes, setQuickTimerMinutes] = useState<5 | 10>(5)
  const [bikeMode, setBikeMode] = useState<BikeMode>('hiit')
  const [includeAbsFinisher, setIncludeAbsFinisher] = useState(true)
  const [showThursdayParentAbs, setShowThursdayParentAbs] = useState(false)

  const isCore = dayConfig.kind === 'core'
  const isBikeDay = Boolean(dayConfig.isBikeDay && !isCore)

  const exerciseA = getExercise(dayConfig.exerciseAId)
  const exerciseB = getExercise(dayConfig.exerciseBId)
  const weightA = getExerciseWeight(exerciseA.id)
  const weightB = getExerciseWeight(exerciseB.id)
  const dialConflict = hasBowflexDialConflict(exerciseA, exerciseB)

  const lastA = getLastExerciseSummary(exerciseA.id, state.sessions)
  const lastB = getLastExerciseSummary(exerciseB.id, state.sessions)

  const loggedTodayForSlot = state.sessions.find(
    (s) => s.dateKey === todayKey && s.scheduledDay === selectedDay,
  )

  const parentDraftKey = `${todayKey}:${selectedDay}`
  const parentCounts = state.parentDrafts[parentDraftKey]?.counts ?? {}
  const selectedFinisher = state.settings.defaultAbsFinisher

  const dialChecklistItems = [
    { slot: 'A' as const, ex: exerciseA, weight: weightA },
    { slot: 'B' as const, ex: exerciseB, weight: weightB },
  ].filter((item) => isBowflexEquipment(item.ex.equipment) && item.weight !== undefined)

  const showFloatingStartDock = isCore || isBikeDay || optionalMode === 'timer'

  const dayHeaderCard = (
    <div className="ios-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12px] font-semibold">
          <span className={isCore ? 'text-[#FF9F0A]' : 'text-[#64D2FF]'}>
            {isCore ? 'Core Weighted' : 'Optional · Kid-Safe'}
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
          ? '2:00 ramp-up + 8:00 working block · Counts toward weekly goal'
          : 'Zero loose weights · Adds a bonus day · Streak-safe if skipped'}
      </p>

      {loggedTodayForSlot && (
        <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-[#30D158]/12 px-3 py-2 text-[12px] font-medium text-[#30D158]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            {loggedTodayForSlot.sessionKind === 'rest'
              ? 'Logged as Rest Day today.'
              : `Logged today (${loggedTodayForSlot.title}).`}
          </span>
        </div>
      )}
    </div>
  )

  return (
    <div
      className={`safe-x ${
        showFloatingStartDock ? 'pb-28 md:pb-10' : 'pb-10'
      }`}
    >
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

            <div className="ios-card p-4">
              <button
                type="button"
                onClick={() => setShowThursdayParentAbs((v) => !v)}
                className="flex min-h-10 w-full items-center justify-between text-left"
              >
                <div>
                  <div className="text-[15px] font-semibold text-white">
                    Parent Mode Core
                  </div>
                  <div className="text-[12px] text-[#8E8E93]">
                    Chip away at Dead Bugs or Plank without a timer
                  </div>
                </div>
                <span className="text-[13px] font-semibold text-[#0A84FF]">
                  {showThursdayParentAbs ? 'Hide' : 'Open'}
                </span>
              </button>

              {showThursdayParentAbs && (
                <div className="mt-3">
                  <ParentModePanel
                    exercises={[exerciseA, exerciseB]}
                    counts={parentCounts}
                    targets={state.settings.parentTargets}
                    muted={muted}
                    onAdjust={onAdjustParentCount}
                    onResetDraft={onClearParentDraft}
                    onSaveSession={onSaveParentSession}
                  />
                </div>
              )}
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
                <div className="mt-3 grid grid-cols-2 gap-2.5">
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

            {/* Working Format (Native iOS Segmented Control) */}
            <div className="ios-card p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[14px] font-semibold text-white">
                  Working Block
                </span>
                <span className="text-[12px] text-[#8E8E93]">
                  8:00 · +2:00 Ramp-Up
                </span>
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
                className="mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#2C2C2E]/80 text-[13px] font-semibold text-[#0A84FF] transition active:bg-[#2C2C2E]"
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
                onStartStrengthTimer({
                  durationMinutes: 10,
                  includeRampUp: true,
                  format: dayConfig.defaultFormat,
                })
              }}
              className="hidden h-[54px] w-full items-center justify-center gap-2 rounded-[16px] bg-[#FF9F0A] px-5 text-[16px] font-semibold text-black transition active:opacity-75 md:flex"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start 10-Min Workout</span>
            </button>
          </div>

          {/* Right Pane */}
          <div className="space-y-3.5">
            <ExerciseCard
              slot="A"
              exercise={exerciseA}
              dayKind={dayConfig.kind}
              weight={weightA}
              lastSummary={
                lastA ? { dateKey: lastA.session.dateKey, summary: lastA.summary } : null
              }
              levelUpSuggestion={state.settings.levelUpSuggestions[exerciseA.id]}
              onStepWeight={(dir) => onStepWeight(exerciseA.id, dir)}
              onOpenSwap={() => onOpenSwap('A')}
              onDismissLevelUp={() => onDismissLevelUp(exerciseA.id)}
            />

            <ExerciseCard
              slot="B"
              exercise={exerciseB}
              dayKind={dayConfig.kind}
              weight={weightB}
              lastSummary={
                lastB ? { dateKey: lastB.session.dateKey, summary: lastB.summary } : null
              }
              levelUpSuggestion={state.settings.levelUpSuggestions[exerciseB.id]}
              onStepWeight={(dir) => onStepWeight(exerciseB.id, dir)}
              onOpenSwap={() => onOpenSwap('B')}
              onDismissLevelUp={() => onDismissLevelUp(exerciseB.id)}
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
        /* ==================== OPTIONAL CALISTHENICS DAYS (TUE–WED) ==================== */
        <div className="duo-book-grid">
          {/* Left Pane */}
          <div className="space-y-3.5">
            {dayHeaderCard}

            {/* iOS Segmented Mode Picker */}
            <div className="grid grid-cols-2 gap-1 rounded-[14px] bg-[#1C1C1E] p-1">
              <button
                type="button"
                onClick={() => setOptionalMode('parent')}
                className={`min-h-11 rounded-[10px] px-3 text-[13px] font-semibold transition ${
                  optionalMode === 'parent'
                    ? 'bg-[#3A3A3C] text-white'
                    : 'text-[#8E8E93]'
                }`}
              >
                Parent Mode
              </button>
              <button
                type="button"
                onClick={() => setOptionalMode('timer')}
                className={`min-h-11 rounded-[10px] px-3 text-[13px] font-semibold transition ${
                  optionalMode === 'timer'
                    ? 'bg-[#3A3A3C] text-white'
                    : 'text-[#8E8E93]'
                }`}
              >
                Quick Timer
              </button>
            </div>

            <ExerciseCard
              slot="A"
              exercise={exerciseA}
              dayKind={dayConfig.kind}
              weight={weightA}
              lastSummary={
                lastA ? { dateKey: lastA.session.dateKey, summary: lastA.summary } : null
              }
              onStepWeight={(dir) => onStepWeight(exerciseA.id, dir)}
              onOpenSwap={() => onOpenSwap('A')}
            />

            <ExerciseCard
              slot="B"
              exercise={exerciseB}
              dayKind={dayConfig.kind}
              weight={weightB}
              lastSummary={
                lastB ? { dateKey: lastB.session.dateKey, summary: lastB.summary } : null
              }
              showWednesdayAbsQuickSwap={selectedDay === 3}
              onStepWeight={(dir) => onStepWeight(exerciseB.id, dir)}
              onOpenSwap={() => onOpenSwap('B')}
              onQuickSwapExercise={(id) => onQuickSwapExercise('B', id)}
            />
          </div>

          {/* Right Pane */}
          <div>
            {optionalMode === 'parent' ? (
              <ParentModePanel
                exercises={[exerciseA, exerciseB]}
                counts={parentCounts}
                targets={state.settings.parentTargets}
                muted={muted}
                onAdjust={onAdjustParentCount}
                onResetDraft={onClearParentDraft}
                onSaveSession={onSaveParentSession}
              />
            ) : (
              <div className="ios-card space-y-3.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[15px] font-semibold text-white">
                    Quick Timer
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio()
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

                <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                  {([5, 10] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setQuickTimerMinutes(mins)}
                      className={`min-h-11 rounded-[9px] text-[13px] font-semibold transition ${
                        quickTimerMinutes === mins
                          ? 'bg-[#48484A] text-white'
                          : 'text-[#8E8E93]'
                      }`}
                    >
                      {mins} Minutes
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-[#2C2C2E] p-1">
                  <button
                    type="button"
                    onClick={() => onSetFormat('emom')}
                    className={`min-h-11 rounded-[9px] text-[13px] font-semibold transition ${
                      dayConfig.defaultFormat === 'emom'
                        ? 'bg-[#48484A] text-white'
                        : 'text-[#8E8E93]'
                    }`}
                  >
                    EMOM
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetFormat('density')}
                    className={`min-h-11 rounded-[9px] text-[13px] font-semibold transition ${
                      dayConfig.defaultFormat === 'density'
                        ? 'bg-[#48484A] text-white'
                        : 'text-[#8E8E93]'
                    }`}
                  >
                    Density ({state.settings.restTimerSeconds}s Rest)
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

                <button
                  type="button"
                  onClick={() => {
                    unlockAudio()
                    onStartStrengthTimer({
                      durationMinutes: quickTimerMinutes,
                      includeRampUp: false,
                      format: dayConfig.defaultFormat,
                    })
                  }}
                  className="hidden h-[52px] w-full items-center justify-center gap-2 rounded-[16px] bg-[#0A84FF] px-5 text-[16px] font-semibold text-white transition active:opacity-75 md:flex"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start {quickTimerMinutes}-Min Timer</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Folded iPhone Docked Action Bar (Clean Bottom Edge — No Tab Bar Underneath) */}
      {showFloatingStartDock && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pt-5 safe-bottom md:hidden">
          <div className="pointer-events-auto mx-auto max-w-[500px]">
            {isCore ? (
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  onStartStrengthTimer({
                    durationMinutes: 10,
                    includeRampUp: true,
                    format: dayConfig.defaultFormat,
                  })
                }}
                className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] bg-[#FF9F0A] px-5 text-[16px] font-semibold text-black shadow-lg shadow-black/50 transition active:opacity-75"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start 10-Min Workout</span>
              </button>
            ) : isBikeDay ? (
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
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
                  onStartStrengthTimer({
                    durationMinutes: quickTimerMinutes,
                    includeRampUp: false,
                    format: dayConfig.defaultFormat,
                  })
                }}
                className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] bg-[#0A84FF] px-5 text-[16px] font-semibold text-white shadow-lg shadow-black/50 transition active:opacity-75"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start {quickTimerMinutes}-Min Timer</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

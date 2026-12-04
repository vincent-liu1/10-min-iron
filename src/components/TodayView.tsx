import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Moon,
  Play,
  ShieldCheck,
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
    <div
      className={`rounded-2xl border p-3.5 ${
        isCore
          ? 'border-amber-500/35 bg-gradient-to-br from-amber-500/15 via-zinc-900 to-zinc-900'
          : 'border-sky-500/30 bg-gradient-to-br from-sky-500/15 via-zinc-900 to-zinc-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide ${
              isCore
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-sky-500/20 text-sky-300'
            }`}
          >
            {isCore ? (
              <>
                <Dumbbell className="h-3.5 w-3.5" /> Core Weighted Day
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" /> Optional • Kid-Safe
              </>
            )}
          </span>
          <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-bold text-zinc-300">
            {dayConfig.scheduleTag}
          </span>
        </div>

        {selectedDay !== todayDay && (
          <button
            type="button"
            onClick={onJumpToToday}
            className="rounded-lg border border-zinc-700 bg-zinc-800/80 px-2.5 py-1 text-xs font-bold text-zinc-200 active:scale-95"
          >
            Back to Today
          </button>
        )}
      </div>

      <h2 className="mt-2 text-xl font-black tracking-tight text-zinc-50 sm:text-2xl">
        {dayConfig.label} — {dayConfig.title}
      </h2>
      <p className="mt-0.5 text-xs text-zinc-400">
        {isCore
          ? '10-Min Session (2:00 Ramp-Up + 8:00 Work) • Counts toward Weekly Core Goal'
          : 'Zero loose weights • Adds a Bonus badge • Skipping never breaks your streak'}
      </p>

      {loggedTodayForSlot && (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            {loggedTodayForSlot.sessionKind === 'rest'
              ? 'Logged as Rest Day today.'
              : `Completed today (${loggedTodayForSlot.title})! You can still run another set anytime.`}
          </span>
        </div>
      )}
    </div>
  )

  return (
    <div
      className={`safe-x ${
        showFloatingStartDock ? 'pb-44 md:pb-24' : 'pb-28 md:pb-24'
      }`}
    >
      {/* ==================== THURSDAY BIKE & CORE / REST ==================== */}
      {isBikeDay ? (
        <div className="duo-book-grid">
          {/* Left Pane (Unfolded): Day Banner + Bike Picker + Unfolded Launch Button */}
          <div className="space-y-3.5">
            {dayHeaderCard}

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bike className="h-5 w-5 text-sky-400" />
                  <h3 className="text-base font-extrabold text-zinc-50">
                    10-Min Stationary Bike
                  </h3>
                </div>
                <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                  Streak-Safe Bonus
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBikeMode('hiit')}
                  className={`btn-duo-surface flex min-h-14 flex-col items-start justify-center rounded-xl border p-3 text-left ${
                    bikeMode === 'hiit'
                      ? 'border-sky-400 bg-sky-500/20 text-sky-50'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span className="text-sm font-black">10-Min HIIT</span>
                  <span className="mt-0.5 text-[11px] text-zinc-300/80">
                    6× (20s sprint / 40s easy)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setBikeMode('steady')}
                  className={`btn-duo-surface flex min-h-14 flex-col items-start justify-center rounded-xl border p-3 text-left ${
                    bikeMode === 'steady'
                      ? 'border-sky-400 bg-sky-500/20 text-sky-50'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span className="text-sm font-black">Steady Spin</span>
                  <span className="mt-0.5 text-[11px] text-zinc-300/80">
                    10:00 smooth Zone 2 ride
                  </span>
                </button>
              </div>

              {bikeMode === 'hiit' && (
                <div className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-zinc-400">
                    <span>2:00 Warm</span>
                    <span className="text-amber-300">6× 20s / 40s</span>
                    <span>2:00 Cool</span>
                  </div>
                  <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                    <div className="w-[20%] bg-sky-500/60" />
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="flex w-[10%] gap-0.5">
                        <div className="w-1/3 bg-amber-400" />
                        <div className="w-2/3 bg-emerald-500/50" />
                      </div>
                    ))}
                    <div className="w-[20%] bg-indigo-400/60" />
                  </div>
                </div>
              )}

              {/* Unfolded Inline Primary Launch Button */}
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  navigator.vibrate?.(15)
                  onStartBike(bikeMode, includeAbsFinisher ? selectedFinisher : undefined)
                }}
                className="btn-duo-sky mt-4 hidden h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-black md:flex"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>
                  Start {bikeMode === 'hiit' ? '10-Min Bike HIIT' : '10-Min Steady Spin'}
                </span>
              </button>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio()
                    onStartStandaloneAbsFinisher(selectedFinisher)
                  }}
                  className="btn-duo-surface flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 text-xs font-extrabold text-zinc-200"
                >
                  <Timer className="h-4 w-4 text-sky-400" />
                  <span>2-Min Abs Only</span>
                </button>

                <button
                  type="button"
                  onClick={onMarkRestDay}
                  className="btn-duo-surface flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-extrabold text-zinc-300 hover:bg-zinc-800"
                >
                  <Moon className="h-4 w-4 text-indigo-300" />
                  <span>Mark as Rest Day</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Pane (Unfolded): 2-Min Abs Finisher & Parent Mode Abs */}
          <div className="space-y-3.5">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-zinc-100">
                    Optional 2-Min Abs Finisher
                  </div>
                  <div className="text-xs text-zinc-400">
                    1-tap launch right after your ride
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIncludeAbsFinisher((v) => !v)}
                  className={`h-9 rounded-lg border px-3 text-xs font-bold transition ${
                    includeAbsFinisher
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                  }`}
                >
                  {includeAbsFinisher ? 'Included' : 'Off'}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-1.5">
                {THURSDAY_ABS_FINISHERS.map((finisher) => {
                  const active = selectedFinisher === finisher.id
                  return (
                    <button
                      key={finisher.id}
                      type="button"
                      onClick={() => onSelectAbsFinisher(finisher.id)}
                      className={`min-h-12 rounded-xl border px-2 py-1.5 text-xs font-bold leading-tight transition active:scale-95 ${
                        active
                          ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                      }`}
                    >
                      {finisher.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3.5">
              <button
                type="button"
                onClick={() => setShowThursdayParentAbs((v) => !v)}
                className="flex min-h-11 w-full items-center justify-between px-1 text-left"
              >
                <div>
                  <div className="text-sm font-extrabold text-zinc-100">
                    Parent Mode: Chip Away at Core
                  </div>
                  <div className="text-xs text-zinc-400">
                    Tap Dead Bugs or Plank seconds anytime today
                  </div>
                </div>
                <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-bold text-sky-300">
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
          {/* Left Pane (Unfolded): Day Banner + Pre-Set Dials + Format + Start CTA */}
          <div className="space-y-3.5">
            {dayHeaderCard}

            {/* Pre-Set Your Dials Checklist Card */}
            <div
              className={`rounded-2xl border p-3.5 ${
                dialConflict
                  ? 'border-amber-500/60 bg-amber-500/10'
                  : 'border-emerald-500/30 bg-zinc-900/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal
                    className={`h-4 w-4 ${
                      dialConflict ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  />
                  <h3 className="text-xs font-black uppercase tracking-wider text-zinc-100">
                    Pre-Set Your Dials
                  </h3>
                </div>
                {dialConflict ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                    <AlertTriangle className="h-3 w-3" /> Dial Conflict
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> Zero Re-Dial
                  </span>
                )}
              </div>

              {dialChecklistItems.length > 0 ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {dialChecklistItems.map(({ slot, ex, weight }) => {
                    const prefix = isBowflexEquipment(ex.equipment)
                      ? getEquipmentDialPrefix(ex.equipment)
                      : EQUIPMENT_SHORT_LABELS[ex.equipment]
                    return (
                      <div
                        key={slot}
                        className="rounded-xl border border-zinc-800 bg-zinc-950/85 px-3 py-2"
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          {slot} • {prefix}
                        </div>
                        <div className="mt-0.5 text-base font-black text-amber-300 tabular-nums">
                          {formatDialWeight(ex, weight)}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="mt-2 text-xs text-zinc-400">
                  Both exercises use bodyweight/fixed stations — no dials needed.
                </p>
              )}

              {dialConflict && (
                <p className="mt-2 text-xs text-amber-200">
                  Both exercises use <strong>{EQUIPMENT_SHORT_LABELS[exerciseA.equipment]}</strong>. Swap one slot to keep zero mid-workout re-dialing.
                </p>
              )}
            </div>

            {/* Workout Format Selector */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Working Block Format (8:00)
                </span>
                <span className="text-[11px] font-semibold text-zinc-500">
                  + 2:00 Ramp-Up
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSetFormat('emom')}
                  className={`btn-duo-surface flex min-h-14 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left ${
                    dayConfig.defaultFormat === 'emom'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-50'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-400'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-black">
                    <Clock className="h-4 w-4" /> EMOM
                  </span>
                  <span className="mt-0.5 text-[11px] opacity-80">
                    Odd min A • Even min B
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSetFormat('density')}
                  className={`btn-duo-surface flex min-h-14 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left ${
                    dayConfig.defaultFormat === 'density'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-50'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-400'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-black">
                    <Flame className="h-4 w-4" /> Density
                  </span>
                  <span className="mt-0.5 text-[11px] opacity-80">
                    8m clock + {state.settings.restTimerSeconds}s rest
                  </span>
                </button>
              </div>
            </div>

            {/* Unfolded Duo Inline Launch Button (visible above the fold on 890x626!) */}
            <button
              type="button"
              onClick={() => {
                unlockAudio()
                navigator.vibrate?.(15)
                onStartStrengthTimer({
                  durationMinutes: 10,
                  includeRampUp: true,
                  format: dayConfig.defaultFormat,
                })
              }}
              className="btn-duo-amber hidden h-14 w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-base font-black tracking-tight md:flex"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>
                Start 10-Min {dayConfig.title} ({dayConfig.defaultFormat.toUpperCase()})
              </span>
            </button>
          </div>

          {/* Right Pane (Unfolded): Exercise Cards A & B */}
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
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-3 text-xs text-zinc-300">
                <span>
                  Flat-only bench or skipping Tuesday? Quick-swap B to{' '}
                  <strong className="text-zinc-100">Chin-Ups</strong> or{' '}
                  <strong className="text-zinc-100">Pull-Ups</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => onOpenSwap('B')}
                  className="shrink-0 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-bold text-amber-300 active:scale-95"
                >
                  Options
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ==================== OPTIONAL CALISTHENICS DAYS (TUE–WED) ==================== */
        <div className="duo-book-grid">
          {/* Left Pane (Unfolded): Day Header + Mode Switcher + Exercise Cards */}
          <div className="space-y-3.5">
            {dayHeaderCard}

            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-1.5">
              <button
                type="button"
                onClick={() => setOptionalMode('parent')}
                className={`min-h-12 rounded-xl px-3 text-xs font-black transition ${
                  optionalMode === 'parent'
                    ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/60'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Parent Mode (No Clock)
              </button>
              <button
                type="button"
                onClick={() => setOptionalMode('timer')}
                className={`min-h-12 rounded-xl px-3 text-xs font-black transition ${
                  optionalMode === 'timer'
                    ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/60'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Quick Timer (5m / 10m)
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

          {/* Right Pane (Unfolded): Parent Mode Live Counter OR Quick Timer Setup */}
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
              <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Quick Timer Setup
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio()
                      onToggleMute()
                    }}
                    className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                      muted
                        ? 'border-zinc-700 bg-zinc-950 text-zinc-300'
                        : 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    {muted ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" /> Quiet Mode
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" /> Sound On
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {([5, 10] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setQuickTimerMinutes(mins)}
                      className={`btn-duo-surface min-h-12 rounded-xl border text-sm font-black ${
                        quickTimerMinutes === mins
                          ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                      }`}
                    >
                      {mins} Minutes
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSetFormat('emom')}
                    className={`min-h-12 rounded-xl border text-xs font-bold transition ${
                      dayConfig.defaultFormat === 'emom'
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    EMOM (A / B Alternate)
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetFormat('density')}
                    className={`min-h-12 rounded-xl border text-xs font-bold transition ${
                      dayConfig.defaultFormat === 'density'
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    Density (+{state.settings.restTimerSeconds}s Rest)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    unlockAudio()
                    navigator.vibrate?.(15)
                    onStartStrengthTimer({
                      durationMinutes: quickTimerMinutes,
                      includeRampUp: false,
                      format: dayConfig.defaultFormat,
                    })
                  }}
                  className="btn-duo-sky hidden h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-black md:flex"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Start {quickTimerMinutes}-Min Quick Timer</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Folded iPhone One-Handed Floating Thumb-Zone Dock (hidden when unfolded since Start sits cleanly in Left Pane) */}
      {showFloatingStartDock && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.65rem+max(0.5rem,env(safe-area-inset-bottom)))] z-20 px-4 md:hidden">
          <div className="pointer-events-auto mx-auto max-w-[500px] rounded-3xl border border-zinc-800/90 bg-zinc-950/90 p-2 shadow-2xl shadow-black/70 backdrop-blur-xl">
            {isCore ? (
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  navigator.vibrate?.(15)
                  onStartStrengthTimer({
                    durationMinutes: 10,
                    includeRampUp: true,
                    format: dayConfig.defaultFormat,
                  })
                }}
                className="btn-duo-amber flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-base font-black tracking-tight"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>
                  Start 10-Min {dayConfig.title} ({dayConfig.defaultFormat.toUpperCase()})
                </span>
              </button>
            ) : isBikeDay ? (
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  navigator.vibrate?.(15)
                  onStartBike(bikeMode, includeAbsFinisher ? selectedFinisher : undefined)
                }}
                className="btn-duo-sky flex h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-black tracking-tight"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>
                  Start {bikeMode === 'hiit' ? '10-Min Bike HIIT' : '10-Min Steady Spin'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  navigator.vibrate?.(15)
                  onStartStrengthTimer({
                    durationMinutes: quickTimerMinutes,
                    includeRampUp: false,
                    format: dayConfig.defaultFormat,
                  })
                }}
                className="btn-duo-sky flex h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-black tracking-tight"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Start {quickTimerMinutes}-Min Quick Timer</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

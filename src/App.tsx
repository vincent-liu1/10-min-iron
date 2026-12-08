import { Play, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BikeTimerModal } from './components/BikeTimerModal'
import { DayPills } from './components/DayPills'
import { Header, type NavTab } from './components/Header'
import { HistoryView } from './components/HistoryView'
import { InstallAppCard } from './components/InstallAppCard'
import { LiveTimerModal } from './components/LiveTimerModal'
import { MobilityTimerModal } from './components/MobilityTimerModal'
import { PostWorkoutSummary } from './components/PostWorkoutSummary'
import { QuickLogModal } from './components/QuickLogModal'
import { SettingsView } from './components/SettingsView'
import { SwapModal } from './components/SwapModal'
import { TodayView } from './components/TodayView'
import {
  DEFAULT_SCHEDULE,
  formatDuration,
  getTodayDayOfWeek,
  parseDateKey,
  toDateKey,
} from './data/schedule'
import { useAppState } from './hooks/useAppState'
import { usePWAInstall } from './hooks/usePWAInstall'
import type {
  AbsFinisherId,
  ActiveWorkoutCheckpoint,
  BikeMode,
  DayOfWeek,
  MobilityRoutineKind,
  SessionDurationMinutes,
  StrengthFormat,
  WorkoutSession,
} from './types'
import { unlockAudio, unlockVoice } from './utils/audio'
import {
  calculateStreakStats,
  getLastExerciseSummary,
  type ExerciseProgressInsight,
} from './utils/overload'
import { clearActiveCheckpoint, loadActiveCheckpoint } from './utils/storage'

interface ActiveStrengthLaunch {
  dayOfWeek: DayOfWeek
  durationMinutes: SessionDurationMinutes
  includeRampUp: boolean
  format: StrengthFormat
  checkpoint?: ActiveWorkoutCheckpoint | null
}

interface ActiveBikeLaunch {
  scheduledDay: DayOfWeek
  mode: BikeMode
  standaloneAbsOnly?: boolean
  absFinisher: AbsFinisherId
}

export default function App() {
  const {
    state,
    getResolvedExercise,
    getDayConfig,
    getDayDuration,
    getExerciseWeight,
    setExerciseWeight,
    stepExerciseWeight,
    setDayFormat,
    setDayDuration,
    setDayTitle,
    swapDayExercise,
    resetDayExercises,
    saveCustomExercise,
    deleteCustomExercise,
    setExerciseRepTarget,
    recordSession,
    updateSession,
    deleteSession,
    dismissLevelUpSuggestion,
    setDayKind,
    resetScheduleDefaults,
    setDefaultMuted,
    setVoiceCuesEnabled,
    setRestTimerSeconds,
    setAutoRestOnLog,
    setDefaultAbsFinisher,
    setTrainerTheme,
    logRestDay,
    importState,
    resetAllData,
  } = useAppState()

  const [{ todayDay, todayKey }, setCalendarToday] = useState(() => {
    const now = new Date()
    return {
      todayDay: getTodayDayOfWeek(now),
      todayKey: toDateKey(now),
    }
  })

  const pwa = usePWAInstall()
  const [dismissedInstallBanner, setDismissedInstallBanner] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ten-min-iron:dismiss-install') === '1'
    } catch {
      return false
    }
  })

  const [savedCheckpoint, setSavedCheckpoint] =
    useState<ActiveWorkoutCheckpoint | null>(() => loadActiveCheckpoint())

  const [activeTab, setActiveTab] = useState<NavTab>('today')
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(todayDay)
  const [muted, setMuted] = useState<boolean>(state.settings.defaultMuted)

  // Refresh today automatically if PWA stays open past midnight
  useEffect(() => {
    const syncDate = () => {
      const now = new Date()
      const nextKey = toDateKey(now)
      const nextDow = getTodayDayOfWeek(now)
      setCalendarToday((prev) =>
        prev.todayKey === nextKey
          ? prev
          : { todayDay: nextDow, todayKey: nextKey },
      )
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncDate()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [])

  const [swapSlot, setSwapSlot] = useState<'A' | 'B' | null>(null)
  const [quickLogOpen, setQuickLogOpen] = useState<boolean>(false)
  const [activeStrength, setActiveStrength] = useState<ActiveStrengthLaunch | null>(null)
  const [activeBike, setActiveBike] = useState<ActiveBikeLaunch | null>(null)
  const [activeMobility, setActiveMobility] = useState<MobilityRoutineKind | null>(null)
  const [completedSummary, setCompletedSummary] = useState<{
    session: WorkoutSession
    insights: ExerciseProgressInsight[]
  } | null>(null)

  const dayConfig = getDayConfig(selectedDay)

  const streakStats = useMemo(
    () =>
      calculateStreakStats(
        state.sessions,
        state.settings.dayKinds,
        parseDateKey(todayKey),
      ),
    [state.sessions, state.settings.dayKinds, todayKey],
  )

  const handleToggleDefaultMuted = (nextMuted: boolean) => {
    setDefaultMuted(nextMuted)
    setMuted(nextMuted)
  }

  const handleSessionCompleted = (session: WorkoutSession) => {
    const insights = recordSession(session)
    clearActiveCheckpoint()
    setSavedCheckpoint(null)
    setActiveStrength(null)
    setActiveBike(null)
    setQuickLogOpen(false)
    setCompletedSummary({ session, insights })
  }

  const handleUpdateCompletedSummarySession = (updated: WorkoutSession) => {
    const refreshedInsights = updateSession(updated)
    setCompletedSummary({ session: updated, insights: refreshedInsights })
  }

  const handleResumeCheckpoint = () => {
    if (!savedCheckpoint) return
    unlockAudio()
    unlockVoice()
    setSelectedDay(savedCheckpoint.dayOfWeek)
    setActiveStrength({
      dayOfWeek: savedCheckpoint.dayOfWeek,
      durationMinutes: savedCheckpoint.durationMinutes,
      includeRampUp: savedCheckpoint.includeRampUp,
      format: savedCheckpoint.format,
      checkpoint: savedCheckpoint,
    })
  }

  const handleDiscardCheckpoint = () => {
    clearActiveCheckpoint()
    setSavedCheckpoint(null)
  }

  const handleMarkRestDay = () => {
    const restSession = logRestDay(selectedDay, todayKey)
    setCompletedSummary({ session: restSession, insights: [] })
  }

  const activeStrengthConfig = activeStrength
    ? getDayConfig(activeStrength.dayOfWeek)
    : null

  const activeStrengthLastA = activeStrengthConfig
    ? getLastExerciseSummary(activeStrengthConfig.exerciseAId, state.sessions)?.summary ??
      null
    : null
  const activeStrengthLastB = activeStrengthConfig
    ? getLastExerciseSummary(activeStrengthConfig.exerciseBId, state.sessions)?.summary ??
      null
    : null

  const quickLogLastA = getLastExerciseSummary(dayConfig.exerciseAId, state.sessions)?.summary ?? null
  const quickLogLastB = getLastExerciseSummary(dayConfig.exerciseBId, state.sessions)?.summary ?? null

  return (
    <div className="min-h-dvh bg-black text-white">
      {/* Sticky Header with Collapsible Apple Nav Menu */}
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        streakStats={streakStats}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onQuickLaunchBike={() =>
          setActiveBike({
            scheduledDay: todayDay,
            mode: 'hiit',
            absFinisher: state.settings.defaultAbsFinisher,
          })
        }
      />

      {/* Responsive iPhone Duo Shell (466px folded / 890px unfolded) */}
      <main className="duo-shell">
        {activeTab === 'today' && (
          <>
            {/* Mid-Workout Interruption Recovery Banner */}
            {savedCheckpoint && !activeStrength && (
              <div className="safe-x pt-3">
                <div className="ios-card flex items-center justify-between gap-3 border-[#FF9F0A]/35 p-3.5">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#FF9F0A]">
                      Interrupted Workout Saved
                    </div>
                    <div className="truncate text-[14px] font-semibold text-white">
                      {DEFAULT_SCHEDULE[savedCheckpoint.dayOfWeek].label} ·{' '}
                      {DEFAULT_SCHEDULE[savedCheckpoint.dayOfWeek].title}
                    </div>
                    <div className="text-[12px] text-[#8E8E93] tabular-nums">
                      {formatDuration(Math.ceil(savedCheckpoint.phaseRemainingMs / 1000))} left
                      {' · '}
                      {savedCheckpoint.loggedEntries.length}{' '}
                      {savedCheckpoint.loggedEntries.length === 1 ? 'set' : 'sets'} logged
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDiscardCheckpoint}
                      aria-label="Discard saved workout"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] active:bg-[#3A3A3C]"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleResumeCheckpoint}
                      className="flex h-10 items-center gap-1.5 rounded-full bg-[#FF9F0A] px-4 text-[13px] font-semibold text-black active:opacity-75"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Resume</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {!dismissedInstallBanner &&
              !pwa.isStandalone &&
              (pwa.canPromptInstall || pwa.isIOS) && (
                <div className="safe-x pt-3">
                  <InstallAppCard
                    pwa={pwa}
                    compact
                    onDismiss={() => {
                      setDismissedInstallBanner(true)
                      try {
                        window.localStorage.setItem('ten-min-iron:dismiss-install', '1')
                      } catch {
                        // Ignore storage errors
                      }
                    }}
                  />
                </div>
              )}

            <DayPills
              selectedDay={selectedDay}
              todayDay={todayDay}
              dayKinds={state.settings.dayKinds}
              currentWeek={streakStats.currentWeek}
              onSelectDay={setSelectedDay}
            />
            <TodayView
              selectedDay={selectedDay}
              todayDay={todayDay}
              todayKey={todayKey}
              dayConfig={dayConfig}
              dayDuration={getDayDuration(selectedDay)}
              state={state}
              muted={muted}
              onJumpToToday={() => setSelectedDay(todayDay)}
              onToggleMute={() => setMuted((m) => !m)}
              getExerciseWeight={getExerciseWeight}
              onSelectWeight={setExerciseWeight}
              onStepWeight={stepExerciseWeight}
              onSetFormat={(fmt) => setDayFormat(selectedDay, fmt)}
              onSetDayDuration={(override) => setDayDuration(selectedDay, override)}
              onUpdateRepTarget={setExerciseRepTarget}
              onOpenSwap={(slot) => setSwapSlot(slot)}
              onQuickSwapExercise={(slot, exId) =>
                swapDayExercise(selectedDay, slot, exId)
              }
              onDismissLevelUp={dismissLevelUpSuggestion}
              onStartStrengthTimer={(opts) => {
                clearActiveCheckpoint()
                setSavedCheckpoint(null)
                setActiveStrength({
                  dayOfWeek: selectedDay,
                  ...opts,
                })
              }}
              onOpenQuickLog={() => setQuickLogOpen(true)}
              onStartBike={(mode, chainAbs) =>
                setActiveBike({
                  scheduledDay: selectedDay,
                  mode,
                  absFinisher: chainAbs ?? state.settings.defaultAbsFinisher,
                })
              }
              onStartStandaloneAbsFinisher={(finisherId) =>
                setActiveBike({
                  scheduledDay: selectedDay,
                  mode: 'hiit',
                  standaloneAbsOnly: true,
                  absFinisher: finisherId,
                })
              }
              onSelectAbsFinisher={setDefaultAbsFinisher}
              onMarkRestDay={handleMarkRestDay}
              trainerTheme={state.settings.trainerTheme}
              onStartMobility={(kind: MobilityRoutineKind) => {
                unlockAudio()
                unlockVoice()
                setActiveMobility(kind)
              }}
            />
          </>
        )}

        {activeTab === 'history' && (
          <HistoryView
            state={state}
            todayKey={todayKey}
            streakStats={streakStats}
            onDeleteSession={deleteSession}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            pwa={pwa}
            onSetDayKind={setDayKind}
            onSetDayTitle={setDayTitle}
            onResetScheduleDefaults={resetScheduleDefaults}
            onSetDefaultMuted={handleToggleDefaultMuted}
            onSetVoiceCuesEnabled={setVoiceCuesEnabled}
            onSetRestTimerSeconds={setRestTimerSeconds}
            onSetAutoRestOnLog={setAutoRestOnLog}
            onSetTrainerTheme={setTrainerTheme}
            onSaveCustomExercise={saveCustomExercise}
            onDeleteCustomExercise={deleteCustomExercise}
            onImportState={importState}
            onResetAllData={() => {
              resetAllData()
              setSavedCheckpoint(null)
            }}
          />
        )}
      </main>

      {/* Exercise Swap Modal */}
      {swapSlot && (
        <SwapModal
          dayOfWeek={selectedDay}
          dayKind={dayConfig.kind}
          slot={swapSlot}
          currentExerciseId={
            swapSlot === 'A' ? dayConfig.exerciseAId : dayConfig.exerciseBId
          }
          pairedExerciseId={
            swapSlot === 'A' ? dayConfig.exerciseBId : dayConfig.exerciseAId
          }
          customExercises={state.settings.customExercises}
          isCustomized={Boolean(state.settings.customDayExercises[selectedDay])}
          onSelect={(newId) => {
            swapDayExercise(selectedDay, swapSlot, newId)
            setSwapSlot(null)
          }}
          onSaveCustomExercise={saveCustomExercise}
          onDeleteCustomExercise={deleteCustomExercise}
          onResetDayDefaults={() => resetDayExercises(selectedDay)}
          onClose={() => setSwapSlot(null)}
        />
      )}

      {/* Quick Log Without Timer Modal */}
      {quickLogOpen && (
        <QuickLogModal
          dayOfWeek={selectedDay}
          dayTitle={`${dayConfig.label} — ${dayConfig.title}`}
          dayKind={dayConfig.kind}
          todayKey={todayKey}
          format={dayConfig.defaultFormat}
          exerciseA={getResolvedExercise(dayConfig.exerciseAId)}
          exerciseB={getResolvedExercise(dayConfig.exerciseBId)}
          initialWeightA={getExerciseWeight(dayConfig.exerciseAId)}
          initialWeightB={getExerciseWeight(dayConfig.exerciseBId)}
          lastSummaryA={quickLogLastA}
          lastSummaryB={quickLogLastB}
          onSave={handleSessionCompleted}
          onClose={() => setQuickLogOpen(false)}
        />
      )}

      {/* Full-Screen Strength / Calisthenics Live Timer */}
      {activeStrength && activeStrengthConfig && (
        <LiveTimerModal
          dayOfWeek={activeStrength.dayOfWeek}
          dayTitle={`${activeStrengthConfig.label} — ${activeStrengthConfig.title}`}
          dayKind={activeStrengthConfig.kind}
          dateKey={activeStrength.checkpoint?.dateKey ?? todayKey}
          exerciseA={getResolvedExercise(activeStrengthConfig.exerciseAId)}
          exerciseB={getResolvedExercise(activeStrengthConfig.exerciseBId)}
          weightA={
            activeStrength.checkpoint?.weightA ??
            getExerciseWeight(activeStrengthConfig.exerciseAId)
          }
          weightB={
            activeStrength.checkpoint?.weightB ??
            getExerciseWeight(activeStrengthConfig.exerciseBId)
          }
          lastSummaryA={activeStrengthLastA}
          lastSummaryB={activeStrengthLastB}
          format={activeStrength.format}
          durationMinutes={activeStrength.durationMinutes}
          includeRampUp={activeStrength.includeRampUp}
          restTimerSeconds={state.settings.restTimerSeconds}
          autoRestOnLog={state.settings.autoRestOnLog}
          onToggleAutoRest={() => setAutoRestOnLog(!state.settings.autoRestOnLog)}
          initialCheckpoint={activeStrength.checkpoint}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          voiceCuesEnabled={state.settings.voiceCuesEnabled}
          onToggleVoiceCues={() =>
            setVoiceCuesEnabled(!state.settings.voiceCuesEnabled)
          }
          trainerTheme={state.settings.trainerTheme}
          onComplete={handleSessionCompleted}
          onCancel={() => {
            setSavedCheckpoint(null)
            setActiveStrength(null)
          }}
        />
      )}

      {/* Full-Screen Bike HIIT / Steady Spin + 2-Min Abs Finisher */}
      {activeBike && (
        <BikeTimerModal
          scheduledDay={activeBike.scheduledDay}
          dateKey={todayKey}
          initialMode={activeBike.mode}
          standaloneAbsOnly={activeBike.standaloneAbsOnly}
          defaultAbsFinisher={activeBike.absFinisher}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          voiceCuesEnabled={state.settings.voiceCuesEnabled}
          onToggleVoiceCues={() =>
            setVoiceCuesEnabled(!state.settings.voiceCuesEnabled)
          }
          onComplete={handleSessionCompleted}
          onCancel={() => setActiveBike(null)}
        />
      )}

      {/* Guided Mobility Warm-Up / Cooldown Timer */}
      {activeMobility && (
        <MobilityTimerModal
          kind={activeMobility}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          voiceCuesEnabled={state.settings.voiceCuesEnabled}
          onToggleVoiceCues={() =>
            setVoiceCuesEnabled(!state.settings.voiceCuesEnabled)
          }
          onClose={() => setActiveMobility(null)}
        />
      )}

      {/* Post-Workout Summary + Smart Level-Up Cards */}
      {completedSummary && (
        <PostWorkoutSummary
          session={completedSummary.session}
          insights={completedSummary.insights}
          streakStats={streakStats}
          customExercises={state.settings.customExercises}
          trainerTheme={state.settings.trainerTheme}
          onStartCooldown={() => {
            setCompletedSummary(null)
            unlockAudio()
            unlockVoice()
            setActiveMobility('cooldown')
          }}
          onUpdateSession={handleUpdateCompletedSummarySession}
          onClose={() => setCompletedSummary(null)}
        />
      )}
    </div>
  )
}

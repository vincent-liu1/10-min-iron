import { CalendarCheck2, Dumbbell, Settings } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BikeTimerModal } from './components/BikeTimerModal'
import { DayPills } from './components/DayPills'
import { Header } from './components/Header'
import { HistoryView } from './components/HistoryView'
import { InstallAppCard } from './components/InstallAppCard'
import { LiveTimerModal } from './components/LiveTimerModal'
import { PostWorkoutSummary } from './components/PostWorkoutSummary'
import { SettingsView } from './components/SettingsView'
import { SwapModal } from './components/SwapModal'
import { TodayView } from './components/TodayView'
import { getExercise } from './data/exercises'
import { getTodayDayOfWeek, parseDateKey, toDateKey } from './data/schedule'
import { useAppState } from './hooks/useAppState'
import { usePWAInstall } from './hooks/usePWAInstall'
import type {
  AbsFinisherId,
  BikeMode,
  DayOfWeek,
  StrengthFormat,
  WorkoutSession,
} from './types'
import {
  calculateStreakStats,
  type ExerciseProgressInsight,
} from './utils/overload'

type ActiveTab = 'today' | 'history' | 'settings'

interface ActiveStrengthLaunch {
  dayOfWeek: DayOfWeek
  durationMinutes: 5 | 10
  includeRampUp: boolean
  format: StrengthFormat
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
    getDayConfig,
    getExerciseWeight,
    stepExerciseWeight,
    setDayFormat,
    swapDayExercise,
    resetDayExercises,
    recordSession,
    updateSession,
    deleteSession,
    dismissLevelUpSuggestion,
    adjustParentModeCount,
    clearParentModeDraft,
    setDayKind,
    resetScheduleDefaults,
    setParentTarget,
    setDefaultMuted,
    setRestTimerSeconds,
    setDefaultAbsFinisher,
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

  const [activeTab, setActiveTab] = useState<ActiveTab>('today')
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
  const [activeStrength, setActiveStrength] = useState<ActiveStrengthLaunch | null>(null)
  const [activeBike, setActiveBike] = useState<ActiveBikeLaunch | null>(null)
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
    setActiveStrength(null)
    setActiveBike(null)
    setCompletedSummary({ session, insights })
  }

  const handleUpdateCompletedSummarySession = (updated: WorkoutSession) => {
    const refreshedInsights = updateSession(updated)
    setCompletedSummary({ session: updated, insights: refreshedInsights })
  }

  const handleSaveParentSession = () => {
    const key = `${todayKey}:${selectedDay}`
    const counts = state.parentDrafts[key]?.counts ?? {}
    const exIds = [dayConfig.exerciseAId, dayConfig.exerciseBId]
    const exercises = exIds
      .map((id) => {
        const def = getExercise(id)
        const total = counts[id] ?? 0
        return {
          exerciseId: id,
          sets: total > 0 ? [total] : [],
          totalValue: total,
          trackingUnit: def.trackingUnit,
        }
      })
      .filter((e) => e.totalValue > 0)

    if (exercises.length === 0) return

    const session: WorkoutSession = {
      id: `parent-${Date.now()}`,
      dateKey: todayKey,
      completedAt: Date.now(),
      scheduledDay: selectedDay,
      sessionKind: dayConfig.kind === 'core' ? 'core' : 'bonus-parent',
      title: `${dayConfig.title} (Parent Mode)`,
      format: 'parent',
      durationSeconds: 0,
      exercises,
    }

    const insights = recordSession(session)
    clearParentModeDraft(todayKey, selectedDay)
    setCompletedSummary({ session, insights })
  }

  const handleMarkRestDay = () => {
    const restSession = logRestDay(selectedDay, todayKey)
    setCompletedSummary({ session: restSession, insights: [] })
  }

  const activeStrengthConfig = activeStrength
    ? getDayConfig(activeStrength.dayOfWeek)
    : null

  return (
    <div className="min-h-dvh bg-zinc-950 text-zinc-100">
      {/* Sticky Header */}
      <Header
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
            {!dismissedInstallBanner &&
              !pwa.isStandalone &&
              (pwa.canPromptInstall || pwa.isIOS) && (
                <div className="safe-x pt-2.5">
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
              state={state}
              muted={muted}
              onJumpToToday={() => setSelectedDay(todayDay)}
              onToggleMute={() => setMuted((m) => !m)}
              getExerciseWeight={getExerciseWeight}
              onStepWeight={stepExerciseWeight}
              onSetFormat={(fmt) => setDayFormat(selectedDay, fmt)}
              onOpenSwap={(slot) => setSwapSlot(slot)}
              onQuickSwapExercise={(slot, exId) =>
                swapDayExercise(selectedDay, slot, exId)
              }
              onDismissLevelUp={dismissLevelUpSuggestion}
              onStartStrengthTimer={(opts) =>
                setActiveStrength({
                  dayOfWeek: selectedDay,
                  ...opts,
                })
              }
              onAdjustParentCount={(exerciseId, delta) =>
                adjustParentModeCount(todayKey, selectedDay, exerciseId, delta)
              }
              onClearParentDraft={() => clearParentModeDraft(todayKey, selectedDay)}
              onSaveParentSession={handleSaveParentSession}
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
            onResetScheduleDefaults={resetScheduleDefaults}
            onSetParentTarget={setParentTarget}
            onSetDefaultMuted={handleToggleDefaultMuted}
            onSetRestTimerSeconds={setRestTimerSeconds}
            onImportState={importState}
            onResetAllData={resetAllData}
          />
        )}
      </main>

      {/* iOS Frosted-Glass Bottom Tab Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-800/80 bg-zinc-950/90 backdrop-blur-xl safe-bottom">
        <div className="duo-shell safe-x grid grid-cols-3 gap-1.5 pt-2">
          {(
            [
              { id: 'today', label: 'Today', icon: Dumbbell },
              { id: 'history', label: 'History & PRs', icon: CalendarCheck2 },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 text-[11px] font-extrabold transition active:scale-95 ${
                  active
                    ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.6]' : ''}`} />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </nav>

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
          isCustomized={Boolean(state.settings.customDayExercises[selectedDay])}
          onSelect={(newId) => {
            swapDayExercise(selectedDay, swapSlot, newId)
            setSwapSlot(null)
          }}
          onResetDayDefaults={() => resetDayExercises(selectedDay)}
          onClose={() => setSwapSlot(null)}
        />
      )}

      {/* Full-Screen Strength / Calisthenics Live Timer */}
      {activeStrength && activeStrengthConfig && (
        <LiveTimerModal
          dayOfWeek={activeStrength.dayOfWeek}
          dayTitle={`${activeStrengthConfig.label} — ${activeStrengthConfig.title}`}
          dayKind={activeStrengthConfig.kind}
          dateKey={todayKey}
          exerciseA={getExercise(activeStrengthConfig.exerciseAId)}
          exerciseB={getExercise(activeStrengthConfig.exerciseBId)}
          weightA={getExerciseWeight(activeStrengthConfig.exerciseAId)}
          weightB={getExerciseWeight(activeStrengthConfig.exerciseBId)}
          format={activeStrength.format}
          durationMinutes={activeStrength.durationMinutes}
          includeRampUp={activeStrength.includeRampUp}
          restTimerSeconds={state.settings.restTimerSeconds}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onComplete={handleSessionCompleted}
          onCancel={() => setActiveStrength(null)}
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
          onComplete={handleSessionCompleted}
          onCancel={() => setActiveBike(null)}
        />
      )}

      {/* Post-Workout Summary + Smart Level-Up Cards */}
      {completedSummary && (
        <PostWorkoutSummary
          session={completedSummary.session}
          insights={completedSummary.insights}
          streakStats={streakStats}
          onUpdateSession={handleUpdateCompletedSummarySession}
          onClose={() => setCompletedSummary(null)}
        />
      )}
    </div>
  )
}

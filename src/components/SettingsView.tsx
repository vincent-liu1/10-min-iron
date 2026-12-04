import {
  AlertTriangle,
  CalendarCog,
  Download,
  Minus,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { EXERCISES } from '../data/exercises'
import { DEFAULT_SCHEDULE, toDateKey, WEEK_DAY_ORDER } from '../data/schedule'
import type { PWAInstallState } from '../hooks/usePWAInstall'
import type { AppDataState, DayKind, DayOfWeek } from '../types'
import { playTransitionChime, unlockAudio } from '../utils/audio'
import { exportBackupJson, parseImportBackupJson } from '../utils/storage'
import { InstallAppCard } from './InstallAppCard'

interface SettingsViewProps {
  state: AppDataState
  pwa: PWAInstallState
  onSetDayKind: (day: DayOfWeek, kind: DayKind) => void
  onResetScheduleDefaults: () => void
  onSetParentTarget: (exerciseId: string, target: number) => void
  onSetDefaultMuted: (muted: boolean) => void
  onSetRestTimerSeconds: (seconds: number) => void
  onImportState: (next: AppDataState) => void
  onResetAllData: () => void
}

const KID_SAFE_EXERCISES = EXERCISES.filter((ex) => ex.kidSafe)

export function SettingsView({
  state,
  pwa,
  onSetDayKind,
  onResetScheduleDefaults,
  onSetParentTarget,
  onSetDefaultMuted,
  onSetRestTimerSeconds,
  onImportState,
  onResetAllData,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const coreCount = WEEK_DAY_ORDER.filter(
    (dow) => state.settings.dayKinds[dow] === 'core',
  ).length

  const handleExport = () => {
    const json = exportBackupJson(state)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `10-min-iron-backup-${toDateKey(new Date())}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setStatusMessage({
      type: 'success',
      text: 'Exported JSON backup to your downloads folder.',
    })
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseImportBackupJson(text)
      if (!parsed.ok) {
        setStatusMessage({ type: 'error', text: parsed.error })
      } else {
        onImportState(parsed.state)
        setStatusMessage({
          type: 'success',
          text: `Restored ${parsed.state.sessions.length} workout sessions and settings.`,
        })
      }
    } catch {
      setStatusMessage({ type: 'error', text: 'Unable to read selected file.' })
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <div className="safe-x pb-28 pt-3 md:pb-24">
      <div className="duo-book-grid">
        {/* LEFT PANE (Unfolded): PWA Install + Audio/Timers + Backup */}
        <div className="space-y-4">
          {/* PWA Phone Install Status */}
          <InstallAppCard pwa={pwa} />

          {/* Audio & Timer Settings */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <div className="flex items-center gap-2">
          {state.settings.defaultMuted ? (
            <VolumeX className="h-4 w-4 text-zinc-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-emerald-400" />
          )}
          <h2 className="text-sm font-black uppercase tracking-wider text-zinc-100">
            Audio &amp; Timers
          </h2>
        </div>

        <div className="mt-3 space-y-3">
          {/* Default Audio Mute */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/75 p-3">
            <div>
              <div className="text-sm font-extrabold text-zinc-100">
                Start Sessions Muted
              </div>
              <div className="text-xs text-zinc-400">
                Great for quiet nap-time or early morning sessions
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSetDefaultMuted(!state.settings.defaultMuted)}
              className={`h-11 min-w-20 rounded-xl border px-3 text-xs font-black transition active:scale-95 ${
                state.settings.defaultMuted
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-400'
              }`}
            >
              {state.settings.defaultMuted ? 'Muted' : 'Sound On'}
            </button>
          </div>

          {/* Test Web Audio Chime */}
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              playTransitionChime(false)
            }}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 text-xs font-bold text-zinc-200 transition active:scale-95 hover:bg-zinc-800"
          >
            <Volume2 className="h-4 w-4 text-emerald-400" />
            <span>Test Web Audio Timer Chime</span>
          </button>

          {/* Rest Timer Duration */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/75 p-3">
            <div>
              <div className="text-sm font-extrabold text-zinc-100">
                Density Rest Timer
              </div>
              <div className="text-xs text-zinc-400">
                One-tap rest countdown on split-leg days
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onSetRestTimerSeconds(state.settings.restTimerSeconds - 5)
                }
                aria-label="Decrease rest timer"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 active:scale-95"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-12 text-center text-sm font-black text-amber-300 tabular-nums">
                {state.settings.restTimerSeconds}s
              </span>
              <button
                type="button"
                onClick={() =>
                  onSetRestTimerSeconds(state.settings.restTimerSeconds + 5)
                }
                aria-label="Increase rest timer"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 active:scale-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Local-First JSON Backup & Data Reset */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-zinc-100">
          Backup &amp; Local Data
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          All workouts live strictly in your browser&apos;s localStorage. Export a JSON backup anytime.
        </p>

        {statusMessage && (
          <div
            className={`mt-3 rounded-xl border px-3 py-2 text-xs font-bold ${
              statusMessage.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-black text-emerald-200 active:scale-95"
          >
            <Download className="h-4 w-4" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 text-xs font-black text-sky-200 active:scale-95"
          >
            <Upload className="h-4 w-4" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {/* Reset All Data */}
        <div className="mt-4 border-t border-zinc-800 pt-4">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs font-black text-rose-300 active:scale-95"
            >
              <Trash2 className="h-4 w-4" />
              <span>Reset All App Data</span>
            </button>
          ) : (
            <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-3">
              <div className="flex items-start gap-2 text-xs text-rose-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>
                  This permanently wipes all logged workouts, PRs, and custom settings from this device.
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData()
                    setConfirmReset(false)
                    setStatusMessage({
                      type: 'success',
                      text: 'All local data has been reset.',
                    })
                  }}
                  className="min-h-11 rounded-xl bg-rose-500 text-xs font-black text-white"
                >
                  Confirm Wipe
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-bold text-zinc-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
        </div>

        {/* RIGHT PANE (Unfolded): Core vs Optional Days + Parent Mode Daily Targets */}
        <div className="space-y-4">
          {/* Core vs Optional Weekly Schedule */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCog className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-black uppercase tracking-wider text-zinc-100">
              Core vs. Optional Days
            </h2>
          </div>
          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
            {coreCount} Core / Wk
          </span>
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          Completing all Core days wins the week. Skipping Optional days never breaks your streak.
        </p>

        <div className="mt-3 space-y-2">
          {WEEK_DAY_ORDER.map((dow) => {
            const base = DEFAULT_SCHEDULE[dow]
            const kind = state.settings.dayKinds[dow] ?? base.kind
            return (
              <div
                key={dow}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2"
              >
                <div>
                  <div className="text-sm font-extrabold text-zinc-100">
                    {base.label}{' '}
                    <span className="text-xs font-semibold text-zinc-500">
                      • {base.title}
                    </span>
                  </div>
                </div>
                <div className="flex rounded-xl bg-zinc-900 p-1">
                  <button
                    type="button"
                    onClick={() => onSetDayKind(dow, 'core')}
                    className={`min-h-9 rounded-lg px-3 text-xs font-black transition ${
                      kind === 'core'
                        ? 'bg-amber-500/25 text-amber-200'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Core
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetDayKind(dow, 'optional')}
                    className={`min-h-9 rounded-lg px-3 text-xs font-black transition ${
                      kind === 'optional'
                        ? 'bg-sky-500/25 text-sky-200'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Optional
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            onResetScheduleDefaults()
            setStatusMessage({
              type: 'success',
              text: 'Schedule reset to default (Fri–Mon Core, Tue–Thu Optional).',
            })
          }}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/70 text-xs font-bold text-zinc-300 active:scale-95"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Schedule &amp; Swaps to Defaults</span>
        </button>
      </section>

      {/* Parent Mode Daily Targets */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-black uppercase tracking-wider text-zinc-100">
            Parent Mode Daily Targets
          </h2>
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          Target total reps (or seconds) to chip away at on kid-safe days.
        </p>

        <div className="mt-3 space-y-2">
          {KID_SAFE_EXERCISES.map((ex) => {
            const isSec = ex.trackingUnit === 'seconds'
            const step = isSec ? 15 : 5
            const current =
              state.settings.parentTargets[ex.id] ?? (isSec ? 90 : 30)

            return (
              <div
                key={ex.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2"
              >
                <span className="text-sm font-bold text-zinc-200">
                  {ex.name}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSetParentTarget(ex.id, Math.max(step, current - step))
                    }
                    aria-label={`Decrease ${ex.name} target`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 active:scale-95"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-14 text-center text-xs font-black text-sky-300 tabular-nums">
                    {current}
                    {isSec ? 's' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetParentTarget(ex.id, current + step)}
                    aria-label={`Increase ${ex.name} target`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>
        </div>
      </div>
    </div>
  )
}

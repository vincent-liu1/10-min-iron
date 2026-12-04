import {
  AlertTriangle,
  Download,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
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
  onSetAutoRestOnLog: (enabled: boolean) => void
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
  onSetAutoRestOnLog,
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
      text: 'Backup JSON saved to Downloads.',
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
          text: `Restored ${parsed.state.sessions.length} workout sessions.`,
        })
      }
    } catch {
      setStatusMessage({ type: 'error', text: 'Unable to read selected file.' })
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <div className="safe-x pb-10 pt-3">
      <div className="duo-book-grid">
        {/* LEFT PANE */}
        <div className="space-y-4">
          <InstallAppCard pwa={pwa} />

          {/* Audio & Timers */}
          <section className="ios-card overflow-hidden">
            <div className="border-b border-white/[0.08] px-4 py-3">
              <h2 className="font-display text-[15px] font-semibold text-white">
                Audio &amp; Timers
              </h2>
            </div>

            <div className="divide-y divide-white/[0.08] px-4">
              {/* Native iOS Toggle Row */}
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-[14px] font-medium text-white">
                    Start Sessions Muted
                  </div>
                  <div className="text-[12px] text-[#8E8E93]">
                    Quiet mode around a sleeping child
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.settings.defaultMuted}
                  onClick={() => onSetDefaultMuted(!state.settings.defaultMuted)}
                  className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${
                    state.settings.defaultMuted ? 'bg-[#30D158]' : 'bg-[#39393D]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-transform ${
                      state.settings.defaultMuted ? 'translate-x-[20px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Density Rest Timer */}
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-[14px] font-medium text-white">
                    Density Rest Timer
                  </div>
                  <div className="text-[12px] text-[#8E8E93]">
                    One-tap rest between split-leg sets
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSetRestTimerSeconds(state.settings.restTimerSeconds - 5)
                    }
                    aria-label="Decrease rest timer"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-white active:bg-[#3A3A3C]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-[14px] font-semibold text-white tabular-nums">
                    {state.settings.restTimerSeconds}s
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSetRestTimerSeconds(state.settings.restTimerSeconds + 5)
                    }
                    aria-label="Increase rest timer"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-white active:bg-[#3A3A3C]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Auto-Rest on Log Toggle */}
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-[14px] font-medium text-white">
                    Auto-Rest in Density Mode
                  </div>
                  <div className="text-[12px] text-[#8E8E93]">
                    Starts {state.settings.restTimerSeconds}s rest automatically on Log Set
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.settings.autoRestOnLog}
                  onClick={() => onSetAutoRestOnLog(!state.settings.autoRestOnLog)}
                  className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${
                    state.settings.autoRestOnLog ? 'bg-[#30D158]' : 'bg-[#39393D]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-transform ${
                      state.settings.autoRestOnLog ? 'translate-x-[20px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Test Sound */}
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  playTransitionChime(false)
                }}
                className="flex min-h-12 w-full items-center justify-center gap-2 py-2.5 text-[14px] font-semibold text-[#0A84FF] active:opacity-60"
              >
                <Volume2 className="h-4 w-4" />
                <span>Test Timer Chime</span>
              </button>
            </div>
          </section>

          {/* Local Backup & Reset */}
          <section className="ios-card p-4">
            <h2 className="font-display text-[15px] font-semibold text-white">
              Backup &amp; Storage
            </h2>
            <p className="mt-1 text-[12px] text-[#8E8E93]">
              All logs are stored locally on this device. Export JSON anytime to transfer or back up.
            </p>

            {statusMessage && (
              <div
                className={`mt-3 rounded-[12px] px-3 py-2 text-[12px] font-medium ${
                  statusMessage.type === 'success'
                    ? 'bg-[#30D158]/15 text-[#30D158]'
                    : 'bg-[#FF453A]/15 text-[#FF453A]'
                }`}
              >
                {statusMessage.text}
              </div>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-[#2C2C2E] px-3 text-[13px] font-semibold text-white active:bg-[#3A3A3C]"
              >
                <Download className="h-4 w-4 text-[#30D158]" />
                <span>Export JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-[#2C2C2E] px-3 text-[13px] font-semibold text-white active:bg-[#3A3A3C]"
              >
                <Upload className="h-4 w-4 text-[#0A84FF]" />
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

            <div className="mt-4 border-t border-white/[0.08] pt-3">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#FF453A]/12 text-[13px] font-semibold text-[#FF453A] active:bg-[#FF453A]/20"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Reset All Local Data</span>
                </button>
              ) : (
                <div className="rounded-[14px] bg-[#FF453A]/12 p-3">
                  <div className="flex items-start gap-2 text-[12px] text-white">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF453A]" />
                    <span>
                      Permanently deletes all workouts, PRs, and custom settings from this device.
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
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
                      className="h-10 rounded-[10px] bg-[#FF453A] text-[13px] font-semibold text-white"
                    >
                      Delete Everything
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="h-10 rounded-[10px] bg-[#2C2C2E] text-[13px] font-semibold text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT PANE */}
        <div className="space-y-4">
          {/* Core vs Optional Schedule */}
          <section className="ios-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-white">
                  Weekly Schedule
                </h2>
                <p className="text-[12px] text-[#8E8E93]">
                  {coreCount} Core days required to win the week
                </p>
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
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0A84FF] active:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>

            <div className="divide-y divide-white/[0.08] px-4">
              {WEEK_DAY_ORDER.map((dow) => {
                const base = DEFAULT_SCHEDULE[dow]
                const kind = state.settings.dayKinds[dow] ?? base.kind
                return (
                  <div
                    key={dow}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium text-white">
                        {base.label}
                      </div>
                      <div className="text-[11px] text-[#8E8E93]">{base.title}</div>
                    </div>
                    <div className="flex rounded-[10px] bg-[#2C2C2E] p-0.5">
                      <button
                        type="button"
                        onClick={() => onSetDayKind(dow, 'core')}
                        className={`min-h-8 rounded-[8px] px-3 text-[12px] font-semibold transition ${
                          kind === 'core'
                            ? 'bg-[#FF9F0A] text-black'
                            : 'text-[#8E8E93]'
                        }`}
                      >
                        Core
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetDayKind(dow, 'optional')}
                        className={`min-h-8 rounded-[8px] px-3 text-[12px] font-semibold transition ${
                          kind === 'optional'
                            ? 'bg-[#48484A] text-white'
                            : 'text-[#8E8E93]'
                        }`}
                      >
                        Optional
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Parent Mode Daily Targets */}
          <section className="ios-card overflow-hidden">
            <div className="border-b border-white/[0.08] px-4 py-3">
              <h2 className="font-display text-[15px] font-semibold text-white">
                Parent Mode Daily Targets
              </h2>
              <p className="text-[12px] text-[#8E8E93]">
                Daily rep or hold goals on kid-safe days
              </p>
            </div>

            <div className="divide-y divide-white/[0.08] px-4">
              {KID_SAFE_EXERCISES.map((ex) => {
                const isSec = ex.trackingUnit === 'seconds'
                const step = isSec ? 15 : 5
                const current =
                  state.settings.parentTargets[ex.id] ?? (isSec ? 90 : 30)

                return (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <span className="text-[14px] font-medium text-white">
                      {ex.name}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSetParentTarget(ex.id, Math.max(step, current - step))
                        }
                        aria-label={`Decrease ${ex.name} target`}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-white active:bg-[#3A3A3C]"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-12 text-center text-[13px] font-semibold text-[#64D2FF] tabular-nums">
                        {current}
                        {isSec ? 's' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSetParentTarget(ex.id, current + step)}
                        aria-label={`Increase ${ex.name} target`}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2C2C2E] text-white active:bg-[#3A3A3C]"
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

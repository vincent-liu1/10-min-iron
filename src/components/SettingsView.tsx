import {
  AlertTriangle,
  AudioLines,
  Calendar,
  Check,
  Download,
  FileSpreadsheet,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EQUIPMENT_SHORT_LABELS } from '../data/bowflex'
import { getTrainerThemePreviewUrl, TRAINER_THEMES } from '../data/demoVideos'
import { CATEGORY_LABELS } from '../data/exercises'
import { DEFAULT_SCHEDULE, toDateKey, WEEK_DAY_ORDER } from '../data/schedule'
import type { PWAInstallState } from '../hooks/usePWAInstall'
import type {
  AppDataState,
  DayKind,
  DayOfWeek,
  ExerciseDefinition,
  TrainerTheme,
} from '../types'
import {
  playTransitionChime,
  speakCue,
  unlockAudio,
  unlockVoice,
} from '../utils/audio'
import {
  downloadWorkoutCalendarIcs,
  getCoreScheduleDays,
} from '../utils/calendarIcs'
import {
  exportBackupJson,
  exportWorkoutsCsv,
  parseImportBackupJson,
} from '../utils/storage'
import { CustomExerciseModal } from './CustomExerciseModal'
import { InstallAppCard } from './InstallAppCard'
import { OfflineVideoCacheCard } from './OfflineVideoCacheCard'

interface SettingsViewProps {
  state: AppDataState
  pwa: PWAInstallState
  onSetDayKind: (day: DayOfWeek, kind: DayKind) => void
  onSetDayTitle: (day: DayOfWeek, title: string | null) => void
  onResetScheduleDefaults: () => void
  onSetDefaultMuted: (muted: boolean) => void
  onSetVoiceCuesEnabled: (enabled: boolean) => void
  onSetRestTimerSeconds: (seconds: number) => void
  onSetAutoRestOnLog: (enabled: boolean) => void
  onSetTrainerTheme: (theme: TrainerTheme) => void
  onSetReminderTime?: (time: string) => void
  onSaveCustomExercise: (exercise: ExerciseDefinition) => void
  onDeleteCustomExercise: (exerciseId: string) => void
  onImportState: (next: AppDataState) => void
  onResetAllData: () => void
}

interface StatusToast {
  id: number
  type: 'success' | 'error'
  text: string
}

export function SettingsView({
  state,
  pwa,
  onSetDayKind,
  onSetDayTitle,
  onResetScheduleDefaults,
  onSetDefaultMuted,
  onSetVoiceCuesEnabled,
  onSetRestTimerSeconds,
  onSetAutoRestOnLog,
  onSetTrainerTheme,
  onSetReminderTime,
  onSaveCustomExercise,
  onDeleteCustomExercise,
  onImportState,
  onResetAllData,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const skipTitleBlurRef = useRef(false)
  const [statusMessage, setStatusMessage] = useState<StatusToast | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmScheduleReset, setConfirmScheduleReset] = useState(false)
  const [creatingCustom, setCreatingCustom] = useState(false)
  const [editingCustom, setEditingCustom] = useState<ExerciseDefinition | null>(null)
  const [editingDayTitle, setEditingDayTitle] = useState<DayOfWeek | null>(null)
  const [dayTitleDraft, setDayTitleDraft] = useState<string>('')
  const [localReminderTime, setLocalReminderTime] = useState<string>(
    () => state.settings.reminderTime ?? '12:15',
  )
  const [calendarSavedNote, setCalendarSavedNote] = useState<string | null>(null)
  const [failedThemeImages, setFailedThemeImages] = useState<
    Partial<Record<TrainerTheme, boolean>>
  >({})

  const reminderTime = onSetReminderTime
    ? (state.settings.reminderTime ?? localReminderTime)
    : localReminderTime

  const showStatus = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ id: Date.now(), type, text })
  }

  // Auto-dismiss floating toast after 3.5s
  useEffect(() => {
    if (!statusMessage) return
    const timer = window.setTimeout(() => {
      setStatusMessage(null)
    }, 3500)
    return () => window.clearTimeout(timer)
  }, [statusMessage])

  const coreDays = getCoreScheduleDays(state.settings.dayKinds)
  const coreCount = coreDays.length
  const coreDurations = coreDays.map(
    (dow) => state.settings.customDayDurations[dow]?.durationMinutes ?? 10,
  )
  const uniqueCoreDurations = Array.from(new Set(coreDurations))
  const coreDurationSummary =
    uniqueCoreDurations.length === 1
      ? `${uniqueCoreDurations[0]} min`
      : 'Custom durations'
  const coreDaysSummary =
    coreDays.length > 0
      ? `${coreDays.map((dow) => DEFAULT_SCHEDULE[dow].shortLabel).join(', ')} · ${coreDurationSummary}`
      : 'No Core days selected'

  const activeTrainerTheme =
    TRAINER_THEMES.find((theme) => theme.id === state.settings.trainerTheme) ??
    TRAINER_THEMES[0]

  const commitDayTitle = (dow: DayOfWeek) => {
    onSetDayTitle(dow, dayTitleDraft)
    setEditingDayTitle(null)
  }

  const cancelDayTitleEdit = () => {
    setEditingDayTitle(null)
  }

  const handleDownloadCalendar = async () => {
    const [rawH, rawM] = reminderTime.split(':')
    const parsedHour = Number.parseInt(rawH ?? '', 10)
    const parsedMinute = Number.parseInt(rawM ?? '', 10)
    const hour = Number.isFinite(parsedHour) ? parsedHour : 12
    const minute = Number.isFinite(parsedMinute) ? parsedMinute : 15

    try {
      const outcome = await downloadWorkoutCalendarIcs({
        dayKinds: state.settings.dayKinds,
        customDayTitles: state.settings.customDayTitles,
        customDayDurations: state.settings.customDayDurations,
        customDayExercises: state.settings.customDayExercises,
        customExercises: state.settings.customExercises,
        hour,
        minute,
        durationMinutes: 10,
      })

      const period = hour >= 12 ? 'PM' : 'AM'
      const displayHour = hour % 12 === 0 ? 12 : hour % 12
      const formattedTime = `${displayHour}:${String(minute).padStart(2, '0')} ${period}`
      const dayLabels = coreDays
        .map((dow) => DEFAULT_SCHEDULE[dow].shortLabel)
        .join(', ')

      if (outcome === 'shared') {
        setCalendarSavedNote(
          `Shared .ics for ${formattedTime} — choose Apple Calendar to add.`,
        )
        showStatus(
          'success',
          `Calendar share sheet opened for ${dayLabels} at ${formattedTime}.`,
        )
      } else {
        setCalendarSavedNote(
          `Saved .ics for ${formattedTime} — open to add to Calendar.`,
        )
        showStatus(
          'success',
          `Apple Calendar reminder (.ics) saved for ${dayLabels} at ${formattedTime}.`,
        )
      }
    } catch {
      showStatus('error', 'Unable to export Apple Calendar reminder right now.')
    }
  }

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
    // Delay revocation generously for iOS Safari's download confirmation sheet
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    showStatus('success', 'Backup JSON saved to Downloads.')
  }

  const handleExportCsv = () => {
    const csv = exportWorkoutsCsv(state.sessions, state.settings.customExercises)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `10-min-iron-workouts-${toDateKey(new Date())}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    // Delay revocation generously for iOS Safari's download confirmation sheet
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    showStatus(
      'success',
      `Exported ${state.sessions.length} ${state.sessions.length === 1 ? 'session' : 'sessions'} to CSV.`,
    )
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseImportBackupJson(text)
      if (!parsed.ok) {
        showStatus('error', parsed.error)
      } else {
        onImportState(parsed.state)
        setLocalReminderTime(parsed.state.settings.reminderTime ?? '12:15')
        showStatus(
          'success',
          `Restored ${parsed.state.sessions.length} workout sessions.`,
        )
      }
    } catch {
      showStatus('error', 'Unable to read selected file.')
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <div className="safe-x pb-14 pt-3">
      <div className="duo-book-grid">
        {/* LEFT PANE */}
        <div className="space-y-4">
          <InstallAppCard pwa={pwa} />

          {/* Trainer Studio Theme Picker */}
          <section className="ios-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-[15px] font-semibold text-white">
                Trainer Studio Theme
              </h2>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FF9F0A]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF9F0A]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full ring-1 ring-white/30"
                  style={{ backgroundColor: activeTrainerTheme.swatchHex }}
                />
                <span>{activeTrainerTheme.name}</span>
              </span>
            </div>
            <p className="mt-1 text-[12px] leading-snug text-[#8E8E93]">
              Applies to Ready, Active Recovery &amp; Victory coach clips. Strength lifts &amp; mobility stay in Signature Wine Burgundy.
            </p>

            <div
              role="radiogroup"
              aria-label="Trainer Studio Theme"
              className="mt-3.5 grid grid-cols-3 gap-2.5"
            >
              {TRAINER_THEMES.map((opt) => {
                const isSelected = state.settings.trainerTheme === opt.id
                const imgFailed = Boolean(failedThemeImages[opt.id])
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onSetTrainerTheme(opt.id)}
                    className={`group flex flex-col overflow-hidden rounded-xl bg-[#141416] text-left transition active:scale-[0.98] ${
                      isSelected
                        ? 'border border-transparent ring-2 ring-[#FF9F0A] shadow-[0_8px_22px_-8px_rgba(255,159,10,0.45)]'
                        : 'border border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="relative w-full overflow-hidden rounded-t-xl bg-[#111113]">
                      {imgFailed ? (
                        <div
                          className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 px-2 text-center"
                          style={{
                            background: `radial-gradient(circle at 50% 35%, ${opt.swatchHex} 0%, #141416 82%)`,
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="h-9 w-9 rounded-full shadow-inner ring-2 ring-white/25"
                            style={{ backgroundColor: opt.swatchHex }}
                          />
                          <span
                            className="text-[10px] font-semibold tracking-wide uppercase"
                            style={{ color: opt.accentHex }}
                          >
                            Studio Kit
                          </span>
                        </div>
                      ) : (
                        <img
                          src={getTrainerThemePreviewUrl(opt.id)}
                          alt={opt.name}
                          onError={() =>
                            setFailedThemeImages((prev) => ({
                              ...prev,
                              [opt.id]: true,
                            }))
                          }
                          className="aspect-[4/5] w-full object-cover object-top transition duration-300 group-hover:scale-[1.03]"
                        />
                      )}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#FF9F0A] text-black shadow-md"
                        >
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-0.5 px-2 py-2">
                      <div className="flex items-start gap-1.5">
                        <span
                          aria-hidden="true"
                          className="mt-[3px] h-2 w-2 shrink-0 rounded-full ring-1 ring-white/25"
                          style={{ backgroundColor: opt.swatchHex }}
                        />
                        <span className="text-[11px] font-semibold leading-tight text-white">
                          {opt.name}
                        </span>
                      </div>
                      <span className="line-clamp-2 text-[10px] leading-tight text-[#8E8E93]">
                        {opt.tagline}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          <OfflineVideoCacheCard state={state} />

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

              {/* Spoken Voice Cues Toggle */}
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-[14px] font-medium text-white">
                    Spoken Voice Cues
                  </div>
                  <div className="text-[12px] text-[#8E8E93]">
                    Announces exercise switches, sprints &amp; rest timers
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.settings.voiceCuesEnabled}
                  onClick={() => {
                    unlockVoice()
                    onSetVoiceCuesEnabled(!state.settings.voiceCuesEnabled)
                  }}
                  className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${
                    state.settings.voiceCuesEnabled ? 'bg-[#30D158]' : 'bg-[#39393D]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-transform ${
                      state.settings.voiceCuesEnabled ? 'translate-x-[20px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Test Sound & Voice */}
              <div className="grid grid-cols-2 divide-x divide-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio()
                    playTransitionChime(false)
                  }}
                  className="flex min-h-12 items-center justify-center gap-1.5 py-2.5 text-[13px] font-semibold text-[#0A84FF] active:opacity-60"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>Test Chime</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockVoice()
                    speakCue('Minute 2. Barbell Row', false, true)
                  }}
                  className="flex min-h-12 items-center justify-center gap-1.5 py-2.5 text-[13px] font-semibold text-[#64D2FF] active:opacity-60"
                >
                  <AudioLines className="h-4 w-4" />
                  <span>Test Voice</span>
                </button>
              </div>
            </div>
          </section>

          {/* Local Backup, CSV Export & Reset */}
          <section className="ios-card p-4">
            <h2 className="font-display text-[15px] font-semibold text-white">
              Backup &amp; Export
            </h2>
            <p className="mt-1 text-[12px] text-[#8E8E93]">
              All logs stay local on this device. Export CSV for Sheets/Excel or JSON for full restore.
            </p>

            <button
              type="button"
              onClick={handleExportCsv}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#FF9F0A]/15 px-3 text-[13px] font-semibold text-[#FF9F0A] active:bg-[#FF9F0A]/25"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Export Workouts CSV ({state.sessions.length})</span>
            </button>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-[#2C2C2E] px-3 text-[13px] font-semibold text-white active:bg-[#3A3A3C]"
              >
                <Download className="h-4 w-4 text-[#30D158]" />
                <span>Backup JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-[#2C2C2E] px-3 text-[13px] font-semibold text-white active:bg-[#3A3A3C]"
              >
                <Upload className="h-4 w-4 text-[#0A84FF]" />
                <span>Restore JSON</span>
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
                        setLocalReminderTime('12:15')
                        setCalendarSavedNote(null)
                        setConfirmReset(false)
                        showStatus('success', 'All local data has been reset.')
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
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
              <div className="min-w-0">
                <h2 className="font-display text-[15px] font-semibold text-white">
                  Weekly Schedule
                </h2>
                <p className="text-[12px] text-[#8E8E93]">
                  {coreCount} Core {coreCount === 1 ? 'day' : 'days'} required to win the week
                  {coreCount <= 1 ? ' · At least 1 Core day required' : ''}
                </p>
              </div>
              {confirmScheduleReset ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetScheduleDefaults()
                      setConfirmScheduleReset(false)
                      setEditingDayTitle(null)
                      showStatus(
                        'success',
                        'Reset schedule, swapped lifts, durations & titles to defaults.',
                      )
                    }}
                    className="h-8 rounded-full bg-[#FF453A] px-3 text-[11px] font-semibold text-white active:opacity-80"
                  >
                    Reset All?
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmScheduleReset(false)}
                    className="h-8 rounded-full bg-[#2C2C2E] px-2.5 text-[11px] font-medium text-[#EBEBF5]/80 active:bg-[#3A3A3C]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmScheduleReset(true)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-[12px] font-semibold text-[#0A84FF] active:bg-white/[0.06] active:opacity-75"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              )}
            </div>

            <div className="divide-y divide-white/[0.08] px-4">
              {WEEK_DAY_ORDER.map((dow) => {
                const base = DEFAULT_SCHEDULE[dow]
                const kind = state.settings.dayKinds[dow] ?? base.kind
                const isLastCoreDay = kind === 'core' && coreCount <= 1
                const activeTitle =
                  state.settings.customDayTitles[dow]?.trim() || base.title
                const isEditingTitle = editingDayTitle === dow
                return (
                  <div
                    key={dow}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-medium text-white">
                        {base.label}
                      </div>
                      {isEditingTitle ? (
                        <div className="mt-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={dayTitleDraft}
                            onChange={(e) => setDayTitleDraft(e.target.value)}
                            maxLength={32}
                            autoFocus
                            aria-label={`Edit ${base.label} workout title`}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                skipTitleBlurRef.current = true
                                commitDayTitle(dow)
                              } else if (e.key === 'Escape') {
                                e.preventDefault()
                                skipTitleBlurRef.current = true
                                cancelDayTitleEdit()
                              }
                            }}
                            onBlur={() => {
                              if (skipTitleBlurRef.current) {
                                skipTitleBlurRef.current = false
                                return
                              }
                              commitDayTitle(dow)
                            }}
                            className="h-8 w-full max-w-[168px] rounded-[8px] bg-[#2C2C2E] px-2.5 text-[12px] text-white outline-none ring-1 ring-[#FF9F0A]"
                          />
                          <button
                            type="button"
                            onPointerDown={() => {
                              skipTitleBlurRef.current = true
                            }}
                            onMouseDown={(e) => {
                              e.preventDefault()
                              skipTitleBlurRef.current = true
                            }}
                            onClick={() => {
                              skipTitleBlurRef.current = false
                              commitDayTitle(dow)
                            }}
                            aria-label="Save day title"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#30D158] text-black active:opacity-80"
                          >
                            <Check className="h-4 w-4 stroke-[2.8]" />
                          </button>
                          <button
                            type="button"
                            onPointerDown={() => {
                              skipTitleBlurRef.current = true
                            }}
                            onMouseDown={(e) => {
                              e.preventDefault()
                              skipTitleBlurRef.current = true
                            }}
                            onClick={() => {
                              skipTitleBlurRef.current = false
                              cancelDayTitleEdit()
                            }}
                            aria-label="Cancel editing day title"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2C2C2E] text-[#8E8E93] active:bg-[#3A3A3C] active:text-white"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            skipTitleBlurRef.current = false
                            setEditingDayTitle(dow)
                            setDayTitleDraft(activeTitle)
                          }}
                          className="-ml-1 inline-flex max-w-full items-center gap-1.5 rounded-[8px] px-1 py-1.5 text-left text-[12px] text-[#8E8E93] transition active:bg-white/[0.06] active:text-white"
                        >
                          <span className="truncate">{activeTitle}</span>
                          <Pencil className="h-3 w-3 shrink-0 opacity-70" />
                        </button>
                      )}
                    </div>
                    <div className="flex shrink-0 rounded-[10px] bg-[#2C2C2E] p-0.5">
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
                        disabled={isLastCoreDay}
                        title={
                          isLastCoreDay
                            ? 'At least 1 Core day required'
                            : undefined
                        }
                        aria-label={
                          isLastCoreDay
                            ? `Optional for ${base.label} disabled: at least 1 Core day required`
                            : `Set ${base.label} to Optional`
                        }
                        onClick={() => onSetDayKind(dow, 'optional')}
                        className={`min-h-8 rounded-[8px] px-3 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35 ${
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

          {/* WFH Daily Reminder (Calendar) */}
          <section className="ios-card p-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/15 text-[#0A84FF]">
                <Calendar className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[15px] font-semibold text-white">
                  WFH Daily Reminder (Calendar)
                </h2>
                <p className="mt-0.5 text-[12px] font-medium text-[#FF9F0A]">
                  {coreDaysSummary}
                </p>
                <p className="mt-1 text-[12px] leading-snug text-[#8E8E93]">
                  {uniqueCoreDurations.length === 1
                    ? `Blocks a recurring ${uniqueCoreDurations[0]}-minute focus slot on your Core days with a 5-min Bowflex pre-dial alert.`
                    : 'Blocks recurring focus slots using each Core day’s custom duration with a 5-min Bowflex pre-dial alert.'}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-[12px] bg-[#2C2C2E] px-3 py-2.5">
              <label
                htmlFor="wfh-reminder-time"
                className="text-[13px] font-medium text-white"
              >
                Workout Time
              </label>
              <input
                id="wfh-reminder-time"
                type="time"
                value={reminderTime}
                onChange={(e) => {
                  const nextTime = e.target.value || '12:15'
                  setLocalReminderTime(nextTime)
                  onSetReminderTime?.(nextTime)
                  setCalendarSavedNote(null)
                }}
                className="rounded-[9px] bg-[#1C1C1E] px-2.5 py-1.5 text-[14px] font-semibold text-white tabular-nums outline-none ring-1 ring-white/[0.1] focus:ring-[#0A84FF]"
              />
            </div>

            <button
              type="button"
              disabled={coreCount === 0}
              onClick={() => void handleDownloadCalendar()}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#0A84FF] px-4 text-[13px] font-semibold text-white transition active:opacity-75 disabled:opacity-35"
            >
              <Calendar className="h-4 w-4" />
              <span>Add to Apple Calendar (.ics)</span>
            </button>

            {calendarSavedNote && (
              <p className="mt-2 text-center text-[11px] font-medium text-[#30D158]">
                {calendarSavedNote}
              </p>
            )}
          </section>

          {/* Custom Exercises Library */}
          <section className="ios-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-white">
                  Custom Exercises
                </h2>
                <p className="text-[12px] text-[#8E8E93]">
                  Add bilateral lifts available in Swap &amp; PRs
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreatingCustom(true)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#FF9F0A] px-3 text-[12px] font-semibold text-black active:opacity-75"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Add</span>
              </button>
            </div>

            {state.settings.customExercises.length === 0 ? (
              <p className="px-4 py-5 text-center text-[12px] text-[#8E8E93]">
                No custom exercises yet. Tap Add or create one right from any Swap sheet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.08] px-4">
                {state.settings.customExercises.map((ex) => {
                  const repOverride = state.settings.exerciseRepTargets[ex.id]
                  const effectiveTarget =
                    repOverride?.defaultRepsPerSet ??
                    ex.levelUpRepTarget ??
                    ex.defaultRepsPerSet
                  const targetUnit =
                    ex.trackingUnit === 'seconds'
                      ? 's'
                      : ex.perLegSet
                        ? 'r/leg'
                        : 'r'
                  const resolvedForModal: ExerciseDefinition = repOverride
                    ? {
                        ...ex,
                        defaultRepsPerSet: repOverride.defaultRepsPerSet,
                        levelUpRepTarget:
                          repOverride.levelUpRepTarget ?? ex.levelUpRepTarget,
                      }
                    : ex

                  return (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-medium text-white">
                          {ex.name}
                        </div>
                        <div className="text-[11px] text-[#8E8E93]">
                          {CATEGORY_LABELS[ex.category]} ·{' '}
                          {EQUIPMENT_SHORT_LABELS[ex.equipment]} · Target{' '}
                          {effectiveTarget}
                          {targetUnit}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingCustom(resolvedForModal)}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#2C2C2E] px-2.5 text-[11px] font-semibold text-white active:bg-[#3A3A3C]"
                      >
                        <Pencil className="h-3 w-3 text-[#8E8E93]" />
                        <span>Edit</span>
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Floating Fixed Bottom Status Toast (Always Visible from Left & Right Panes) */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 items-center justify-between gap-2.5 rounded-full border px-4 py-2.5 text-[12.5px] font-medium shadow-2xl backdrop-blur-xl ${
            statusMessage.type === 'success'
              ? 'border-[#30D158]/35 bg-[#16221A]/95 text-[#30D158]'
              : 'border-[#FF453A]/35 bg-[#261616]/95 text-[#FF453A]'
          }`}
        >
          <span className="min-w-0 leading-snug">{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss notification"
            className="-mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-current opacity-75 transition hover:opacity-100 active:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {(creatingCustom || editingCustom) && (
        <CustomExerciseModal
          initialExercise={editingCustom}
          onSave={(saved) => {
            onSaveCustomExercise(saved)
            setCreatingCustom(false)
            setEditingCustom(null)
            showStatus('success', `Saved custom exercise "${saved.name}".`)
          }}
          onDelete={(id) => {
            onDeleteCustomExercise(id)
            setEditingCustom(null)
            showStatus('success', 'Custom exercise deleted.')
          }}
          onClose={() => {
            setCreatingCustom(false)
            setEditingCustom(null)
          }}
        />
      )}
    </div>
  )
}

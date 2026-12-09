import {
  EQUIPMENT_SHORT_LABELS,
  getTotalLoadLbs,
  isBowflexEquipment,
} from '../data/bowflex'
import {
  CATEGORY_LABELS,
  DEFAULT_PARENT_TARGETS,
  EXERCISES,
} from '../data/exercises'
import { DEFAULT_DAY_KINDS, DEFAULT_SCHEDULE } from '../data/schedule'
import type {
  ActiveWorkoutCheckpoint,
  AppDataState,
  AppSettings,
  DayDurationOverride,
  DayOfWeek,
  EquipmentId,
  ExerciseCategory,
  ExerciseDefinition,
  ExerciseRepTargetOverride,
  ExerciseSessionSummary,
  SessionDurationMinutes,
  SessionFeel,
  SessionKind,
  StrengthFormat,
  WorkoutSession,
} from '../types'
import { compareSessionsChronoDesc, resolveExerciseForSummary } from './overload'

const STORAGE_KEY = 'ten-min-iron:v1'
const CHECKPOINT_KEY = 'ten-min-iron:active-workout:v1'
const CHECKPOINT_MAX_AGE_MS = 12 * 60 * 60 * 1000 // 12 hours
const CURRENT_VERSION = 1

export function createDefaultSettings(): AppSettings {
  const exerciseWeights: Record<string, number> = {}
  for (const ex of EXERCISES) {
    if (ex.defaultWeight !== undefined) {
      exerciseWeights[ex.id] = ex.defaultWeight
    }
  }

  return {
    dayKinds: { ...DEFAULT_DAY_KINDS },
    customDayExercises: {},
    customDayTitles: {},
    customDayDurations: {},
    dayFormats: {},
    customExercises: [],
    exerciseRepTargets: {},
    exerciseWeights,
    levelUpSuggestions: {},
    parentTargets: { ...DEFAULT_PARENT_TARGETS },
    defaultMuted: false,
    voiceCuesEnabled: true,
    restTimerSeconds: 25,
    autoRestOnLog: true,
    defaultAbsFinisher: 'dead-bugs',
    trainerTheme: 'wine-burgundy',
    reminderTime: '12:15',
  }
}

const VALID_DURATIONS: readonly SessionDurationMinutes[] = [5, 8, 10, 12, 15]
const VALID_CATEGORIES = new Set<ExerciseCategory>([
  'upper-push',
  'upper-pull',
  'arms-shoulders',
  'lower-quad',
  'lower-hinge',
  'core',
])
const VALID_EQUIPMENT = new Set<EquipmentId>([
  'bowflex-552',
  'bowflex-2080',
  'bowflex-840',
  'pullup-bar',
  'dip-bar',
  'stationary-bike',
  'bodyweight',
])
const VALID_SESSION_KINDS = new Set<SessionKind>([
  'core',
  'bonus-strength',
  'bonus-parent',
  'bonus-bike',
  'rest',
])
const VALID_FEELS = new Set<SessionFeel>(['easy', 'solid', 'hard'])
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const REMINDER_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

function sanitizeSessions(raw: unknown): WorkoutSession[] {
  if (!Array.isArray(raw)) return []
  const out: WorkoutSession[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const s = item as Partial<WorkoutSession>
    if (
      typeof s.id !== 'string' ||
      !s.id.trim() ||
      typeof s.dateKey !== 'string' ||
      !DATE_KEY_RE.test(s.dateKey) ||
      typeof s.completedAt !== 'number' ||
      !Number.isFinite(s.completedAt) ||
      typeof s.scheduledDay !== 'number' ||
      s.scheduledDay < 0 ||
      s.scheduledDay > 6 ||
      !VALID_SESSION_KINDS.has(s.sessionKind as SessionKind)
    ) {
      continue
    }
    const cleanExercises: ExerciseSessionSummary[] = Array.isArray(s.exercises)
      ? s.exercises
          .filter(
            (ex): ex is ExerciseSessionSummary =>
              Boolean(ex) &&
              typeof ex === 'object' &&
              typeof ex.exerciseId === 'string' &&
              ex.exerciseId.length > 0 &&
              Array.isArray(ex.sets),
          )
          .map((ex) => {
            const cleanSets = ex.sets
              .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
              .map((v) => Math.round(v))
            const computedTotal =
              typeof ex.totalValue === 'number' && Number.isFinite(ex.totalValue) && ex.totalValue >= 0
                ? Math.round(ex.totalValue)
                : cleanSets.reduce((a, b) => a + b, 0)
            return {
              exerciseId: ex.exerciseId,
              weight:
                typeof ex.weight === 'number' && Number.isFinite(ex.weight) && ex.weight > 0
                  ? ex.weight
                  : undefined,
              sets: cleanSets,
              totalValue: computedTotal,
              trackingUnit: ex.trackingUnit === 'seconds' ? 'seconds' : 'reps',
              name: typeof ex.name === 'string' ? ex.name : undefined,
              equipment: VALID_EQUIPMENT.has(ex.equipment as EquipmentId)
                ? ex.equipment
                : undefined,
              category: VALID_CATEGORIES.has(ex.category as ExerciseCategory)
                ? ex.category
                : undefined,
              singleDumbbell:
                typeof ex.singleDumbbell === 'boolean' ? ex.singleDumbbell : undefined,
              perLegSet: typeof ex.perLegSet === 'boolean' ? ex.perLegSet : undefined,
            }
          })
      : []

    out.push({
      id: s.id,
      dateKey: s.dateKey,
      completedAt: s.completedAt,
      scheduledDay: Math.round(s.scheduledDay) as DayOfWeek,
      sessionKind: s.sessionKind as SessionKind,
      title: typeof s.title === 'string' && s.title.trim() ? s.title : 'Workout',
      format: s.format,
      durationSeconds:
        typeof s.durationSeconds === 'number' &&
        Number.isFinite(s.durationSeconds) &&
        s.durationSeconds >= 0
          ? Math.round(s.durationSeconds)
          : 0,
      exercises: cleanExercises,
      bikeMode: s.bikeMode === 'hiit' || s.bikeMode === 'steady' ? s.bikeMode : undefined,
      absFinisherId:
        s.absFinisherId === 'dead-bugs' ||
        s.absFinisherId === 'hollow-body-hold' ||
        s.absFinisherId === 'forearm-plank'
          ? s.absFinisherId
          : undefined,
      absFinisherSeconds:
        typeof s.absFinisherSeconds === 'number' && Number.isFinite(s.absFinisherSeconds)
          ? Math.max(0, Math.round(s.absFinisherSeconds))
          : undefined,
      feel: VALID_FEELS.has(s.feel as SessionFeel) ? s.feel : undefined,
      notes: typeof s.notes === 'string' ? s.notes : undefined,
    })
  }
  return out
}

function sanitizeCustomDayTitles(
  raw: Partial<Record<DayOfWeek, string>> | undefined,
): Partial<Record<DayOfWeek, string>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Partial<Record<DayOfWeek, string>> = {}
  for (const key of Object.keys(raw)) {
    const dow = Number(key) as DayOfWeek
    const val = raw[dow]
    if (dow >= 0 && dow <= 6 && typeof val === 'string' && val.trim()) {
      out[dow] = val.trim()
    }
  }
  return out
}

function sanitizeCustomDayExercises(
  raw: Partial<Record<DayOfWeek, { exerciseAId: string; exerciseBId: string }>> | undefined,
): Partial<Record<DayOfWeek, { exerciseAId: string; exerciseBId: string }>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Partial<Record<DayOfWeek, { exerciseAId: string; exerciseBId: string }>> = {}
  for (const key of Object.keys(raw)) {
    const dow = Number(key) as DayOfWeek
    const entry = raw[dow]
    if (
      dow >= 0 &&
      dow <= 6 &&
      entry &&
      typeof entry === 'object' &&
      typeof entry.exerciseAId === 'string' &&
      entry.exerciseAId.trim() &&
      typeof entry.exerciseBId === 'string' &&
      entry.exerciseBId.trim()
    ) {
      out[dow] = {
        exerciseAId: entry.exerciseAId,
        exerciseBId: entry.exerciseBId,
      }
    }
  }
  return out
}

function sanitizeDayFormats(
  raw: Partial<Record<DayOfWeek, StrengthFormat>> | undefined,
): Partial<Record<DayOfWeek, StrengthFormat>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Partial<Record<DayOfWeek, StrengthFormat>> = {}
  for (const key of Object.keys(raw)) {
    const dow = Number(key) as DayOfWeek
    const val = raw[dow]
    if (dow >= 0 && dow <= 6 && (val === 'emom' || val === 'density')) {
      out[dow] = val
    }
  }
  return out
}

function sanitizeExerciseWeights(
  defaults: Record<string, number>,
  raw: Record<string, number> | undefined,
): Record<string, number> {
  const out = { ...defaults }
  if (!raw || typeof raw !== 'object') return out
  for (const [id, val] of Object.entries(raw)) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      out[id] = val
    }
  }
  return out
}

function sanitizeCustomDurations(
  raw: Partial<Record<DayOfWeek, DayDurationOverride>> | undefined,
): Partial<Record<DayOfWeek, DayDurationOverride>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Partial<Record<DayOfWeek, DayDurationOverride>> = {}
  for (const key of Object.keys(raw)) {
    const dow = Number(key) as DayOfWeek
    const item = raw[dow]
    if (
      item &&
      typeof item === 'object' &&
      VALID_DURATIONS.includes(item.durationMinutes) &&
      typeof item.includeRampUp === 'boolean'
    ) {
      out[dow] = {
        durationMinutes: item.durationMinutes,
        includeRampUp: item.includeRampUp,
      }
    }
  }
  return out
}

function sanitizeRepTargets(
  raw: Record<string, ExerciseRepTargetOverride> | undefined,
): Record<string, ExerciseRepTargetOverride> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, ExerciseRepTargetOverride> = {}
  for (const [id, val] of Object.entries(raw)) {
    if (val && typeof val === 'object' && typeof val.defaultRepsPerSet === 'number' && val.defaultRepsPerSet > 0) {
      out[id] = {
        defaultRepsPerSet: Math.round(val.defaultRepsPerSet),
        levelUpRepTarget:
          typeof val.levelUpRepTarget === 'number' && val.levelUpRepTarget > 0
            ? Math.round(val.levelUpRepTarget)
            : undefined,
      }
    }
  }
  return out
}

function sanitizeCustomExercises(
  raw: ExerciseDefinition[] | undefined,
): ExerciseDefinition[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(
      (ex): ex is ExerciseDefinition =>
        Boolean(ex) &&
        typeof ex === 'object' &&
        typeof ex.id === 'string' &&
        ex.id.trim().length > 0 &&
        typeof ex.name === 'string' &&
        ex.name.trim().length > 0 &&
        VALID_CATEGORIES.has(ex.category) &&
        VALID_EQUIPMENT.has(ex.equipment),
    )
    .map((ex) => ({
      ...ex,
      shortName:
        typeof ex.shortName === 'string' && ex.shortName.trim()
          ? ex.shortName
          : ex.name.slice(0, 22),
      trackingUnit: ex.trackingUnit === 'seconds' ? 'seconds' : 'reps',
      defaultRepsPerSet: Math.max(1, Math.round(ex.defaultRepsPerSet || 10)),
      levelUpRepTarget:
        ex.trackingUnit === 'seconds'
          ? undefined
          : typeof ex.levelUpRepTarget === 'number' &&
              Number.isFinite(ex.levelUpRepTarget) &&
              ex.levelUpRepTarget > 0
            ? Math.round(ex.levelUpRepTarget)
            : undefined,
      cues: Array.isArray(ex.cues) && ex.cues.length > 0 ? ex.cues : ['Controlled reps'],
      isCustom: true,
    }))
}

export function createInitialState(): AppDataState {
  return {
    version: CURRENT_VERSION,
    sessions: [],
    parentDrafts: {},
    settings: createDefaultSettings(),
  }
}

function mergeSettings(raw: Partial<AppSettings> | undefined): AppSettings {
  const defaults = createDefaultSettings()
  if (!raw || typeof raw !== 'object') return defaults

  const mergedDayKinds = { ...defaults.dayKinds }
  if (raw.dayKinds && typeof raw.dayKinds === 'object') {
    for (const key of Object.keys(mergedDayKinds)) {
      const dow = Number(key) as DayOfWeek
      const val = raw.dayKinds[dow]
      if (val === 'core' || val === 'optional') {
        mergedDayKinds[dow] = val
      }
    }
  }

  // Ensure at least 1 Core day exists so Core Weeks can always be won
  const hasCore = Object.values(mergedDayKinds).some((k) => k === 'core')
  if (!hasCore) {
    Object.assign(mergedDayKinds, defaults.dayKinds)
  }

  return {
    dayKinds: mergedDayKinds,
    customDayExercises: sanitizeCustomDayExercises(raw.customDayExercises),
    customDayTitles: sanitizeCustomDayTitles(raw.customDayTitles),
    customDayDurations: sanitizeCustomDurations(raw.customDayDurations),
    dayFormats: sanitizeDayFormats(raw.dayFormats),
    customExercises: sanitizeCustomExercises(raw.customExercises),
    exerciseRepTargets: sanitizeRepTargets(raw.exerciseRepTargets),
    exerciseWeights: sanitizeExerciseWeights(defaults.exerciseWeights, raw.exerciseWeights),
    levelUpSuggestions:
      raw.levelUpSuggestions &&
      typeof raw.levelUpSuggestions === 'object' &&
      !Array.isArray(raw.levelUpSuggestions)
        ? raw.levelUpSuggestions
        : {},
    parentTargets: {
      ...defaults.parentTargets,
      ...(raw.parentTargets &&
      typeof raw.parentTargets === 'object' &&
      !Array.isArray(raw.parentTargets)
        ? raw.parentTargets
        : {}),
    },
    defaultMuted: Boolean(raw.defaultMuted),
    voiceCuesEnabled:
      typeof raw.voiceCuesEnabled === 'boolean'
        ? raw.voiceCuesEnabled
        : defaults.voiceCuesEnabled,
    restTimerSeconds:
      typeof raw.restTimerSeconds === 'number' &&
      raw.restTimerSeconds >= 10 &&
      raw.restTimerSeconds <= 90
        ? raw.restTimerSeconds
        : defaults.restTimerSeconds,
    autoRestOnLog:
      typeof raw.autoRestOnLog === 'boolean'
        ? raw.autoRestOnLog
        : defaults.autoRestOnLog,
    defaultAbsFinisher:
      raw.defaultAbsFinisher === 'dead-bugs' ||
      raw.defaultAbsFinisher === 'hollow-body-hold' ||
      raw.defaultAbsFinisher === 'forearm-plank'
        ? raw.defaultAbsFinisher
        : defaults.defaultAbsFinisher,
    trainerTheme:
      raw.trainerTheme === 'wine-burgundy' ||
      raw.trainerTheme === 'jet-black' ||
      raw.trainerTheme === 'warm-ivory'
        ? raw.trainerTheme
        : defaults.trainerTheme,
    reminderTime:
      typeof raw.reminderTime === 'string' && REMINDER_TIME_RE.test(raw.reminderTime)
        ? raw.reminderTime
        : defaults.reminderTime,
  }
}

export function loadAppState(): AppDataState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createInitialState()
    const parsed = JSON.parse(raw) as Partial<AppDataState>
    return {
      version: CURRENT_VERSION,
      sessions: sanitizeSessions(parsed.sessions),
      parentDrafts:
        parsed.parentDrafts &&
        typeof parsed.parentDrafts === 'object' &&
        !Array.isArray(parsed.parentDrafts)
          ? parsed.parentDrafts
          : {},
      settings: mergeSettings(parsed.settings),
    }
  } catch {
    return createInitialState()
  }
}

export function saveAppState(state: AppDataState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage quota or private browsing restriction; fail gracefully without crashing timer
  }
}

export function clearAppState(): AppDataState {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
    window.localStorage.removeItem(CHECKPOINT_KEY)
  } catch {
    // Ignore storage error
  }
  return createInitialState()
}

export function loadActiveCheckpoint(): ActiveWorkoutCheckpoint | null {
  try {
    const raw = window.localStorage.getItem(CHECKPOINT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ActiveWorkoutCheckpoint>
    if (
      typeof parsed.dayOfWeek !== 'number' ||
      typeof parsed.dateKey !== 'string' ||
      typeof parsed.phaseRemainingMs !== 'number' ||
      typeof parsed.savedAt !== 'number'
    ) {
      return null
    }
    if (Date.now() - parsed.savedAt > CHECKPOINT_MAX_AGE_MS) {
      window.localStorage.removeItem(CHECKPOINT_KEY)
      return null
    }
    return parsed as ActiveWorkoutCheckpoint
  } catch {
    return null
  }
}

export function saveActiveCheckpoint(checkpoint: ActiveWorkoutCheckpoint): void {
  try {
    window.localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(checkpoint))
  } catch {
    // Ignore storage errors
  }
}

export function clearActiveCheckpoint(): void {
  try {
    window.localStorage.removeItem(CHECKPOINT_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function exportBackupJson(state: AppDataState): string {
  return JSON.stringify(
    {
      app: '10-Min Iron',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2,
  )
}

export function parseImportBackupJson(text: string): {
  ok: true
  state: AppDataState
} | {
  ok: false
  error: string
} {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const payload =
      parsed && typeof parsed === 'object' && 'data' in parsed
        ? (parsed.data as Partial<AppDataState>)
        : (parsed as Partial<AppDataState>)

    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.sessions)) {
      return {
        ok: false,
        error: 'Invalid backup file: expected a 10-Min Iron JSON backup with sessions.',
      }
    }

    const cleanSessions = sanitizeSessions(payload.sessions)
    if (payload.sessions.length > 0 && cleanSessions.length === 0) {
      return {
        ok: false,
        error: 'Backup contains no valid workout sessions. Please verify the file and try again.',
      }
    }

    const restored: AppDataState = {
      version: CURRENT_VERSION,
      sessions: cleanSessions,
      parentDrafts:
        payload.parentDrafts &&
        typeof payload.parentDrafts === 'object' &&
        !Array.isArray(payload.parentDrafts)
          ? payload.parentDrafts
          : {},
      settings: mergeSettings(payload.settings),
    }
    return { ok: true, state: restored }
  } catch {
    return { ok: false, error: 'Could not parse JSON file. Please select a valid backup.' }
  }
}

function escapeCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return ''
  let str = String(value)
  // Neutralize spreadsheet formula prefixes to prevent CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Generates an RFC-4180 CSV spreadsheet export of every workout session & exercise
 * (compatible with Excel, Google Sheets, Numbers, and Apple Health log imports).
 */
export function exportWorkoutsCsv(
  sessions: readonly WorkoutSession[],
  customExercises: readonly ExerciseDefinition[] = [],
): string {
  const headers = [
    'Date',
    'Completed At',
    'Scheduled Day',
    'Session Type',
    'Workout Title',
    'Format',
    'Duration (sec)',
    'Exercise',
    'Muscle Group',
    'Equipment',
    'Dial Weight (lbs)',
    'Total Load (lbs)',
    'Sets',
    'Set Count',
    'Total Value',
    'Unit',
    'Est. 1RM (lbs)',
    'Session Volume (lbs)',
    'Feel',
    'Notes',
  ]

  const rows: string[] = [headers.join(',')]
  const sorted = [...sessions].sort(compareSessionsChronoDesc)

  for (const session of sorted) {
    const dayLabel = DEFAULT_SCHEDULE[session.scheduledDay]?.label ?? ''
    const completedIso = new Date(session.completedAt).toISOString()

    if (session.exercises.length === 0) {
      rows.push(
        [
          session.dateKey,
          completedIso,
          dayLabel,
          session.sessionKind,
          session.title,
          session.format ?? '',
          session.durationSeconds,
          '',
          '',
          '',
          '',
          '',
          '',
          0,
          '',
          '',
          '',
          '',
          session.feel ?? '',
          session.notes ?? '',
        ]
          .map(escapeCsvCell)
          .join(','),
      )
      continue
    }

    for (const ex of session.exercises) {
      const def = resolveExerciseForSummary(ex, customExercises)
      const usesBowflex = isBowflexEquipment(def.equipment)
      const totalLoad = usesBowflex ? getTotalLoadLbs(def, ex.weight) : undefined
      const bestSet = ex.sets.length > 0 ? Math.max(...ex.sets) : ex.totalValue
      const est1RM =
        totalLoad !== undefined && def.trackingUnit === 'reps' && bestSet > 0
          ? bestSet <= 1
            ? Math.round(totalLoad)
            : Math.round(totalLoad * (1 + bestSet / 30))
          : ''
      const volume =
        totalLoad !== undefined && def.trackingUnit === 'reps' && ex.totalValue > 0
          ? Math.round(totalLoad * ex.totalValue * (def.perLegSet ? 2 : 1))
          : ''

      rows.push(
        [
          session.dateKey,
          completedIso,
          dayLabel,
          session.sessionKind,
          session.title,
          session.format ?? '',
          session.durationSeconds,
          def.name,
          CATEGORY_LABELS[def.category],
          EQUIPMENT_SHORT_LABELS[def.equipment],
          usesBowflex ? ex.weight : '',
          totalLoad ?? '',
          ex.sets.join(' / '),
          ex.sets.length,
          ex.totalValue,
          def.trackingUnit === 'seconds' ? 'seconds' : def.perLegSet ? 'reps/leg' : 'reps',
          est1RM,
          volume,
          session.feel ?? '',
          session.notes ?? '',
        ]
          .map(escapeCsvCell)
          .join(','),
      )
    }
  }

  return rows.join('\r\n')
}

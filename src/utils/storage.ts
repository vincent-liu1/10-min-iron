import {
  EQUIPMENT_SHORT_LABELS,
  getTotalLoadLbs,
  isBowflexEquipment,
} from '../data/bowflex'
import {
  CATEGORY_LABELS,
  DEFAULT_PARENT_TARGETS,
  EXERCISES,
  getExercise,
} from '../data/exercises'
import { DEFAULT_DAY_KINDS, DEFAULT_SCHEDULE } from '../data/schedule'
import type {
  ActiveWorkoutCheckpoint,
  AppDataState,
  AppSettings,
  DayDurationOverride,
  DayOfWeek,
  ExerciseDefinition,
  ExerciseRepTargetOverride,
  SessionDurationMinutes,
  WorkoutSession,
} from '../types'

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
  }
}

const VALID_DURATIONS: readonly SessionDurationMinutes[] = [5, 8, 10, 12, 15]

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
        typeof ex.name === 'string' &&
        typeof ex.category === 'string' &&
        typeof ex.equipment === 'string',
    )
    .map((ex) => ({
      ...ex,
      shortName: ex.shortName || ex.name.slice(0, 22),
      trackingUnit: ex.trackingUnit === 'seconds' ? 'seconds' : 'reps',
      defaultRepsPerSet: Math.max(1, Math.round(ex.defaultRepsPerSet || 10)),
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

  return {
    dayKinds: mergedDayKinds,
    customDayExercises: raw.customDayExercises ?? {},
    customDayTitles: raw.customDayTitles ?? {},
    customDayDurations: sanitizeCustomDurations(raw.customDayDurations),
    dayFormats: raw.dayFormats ?? {},
    customExercises: sanitizeCustomExercises(raw.customExercises),
    exerciseRepTargets: sanitizeRepTargets(raw.exerciseRepTargets),
    exerciseWeights: {
      ...defaults.exerciseWeights,
      ...(raw.exerciseWeights ?? {}),
    },
    levelUpSuggestions: raw.levelUpSuggestions ?? {},
    parentTargets: {
      ...defaults.parentTargets,
      ...(raw.parentTargets ?? {}),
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
  }
}

export function loadAppState(): AppDataState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createInitialState()
    const parsed = JSON.parse(raw) as Partial<AppDataState>
    return {
      version: CURRENT_VERSION,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      parentDrafts:
        parsed.parentDrafts && typeof parsed.parentDrafts === 'object'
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

    const restored: AppDataState = {
      version: CURRENT_VERSION,
      sessions: payload.sessions,
      parentDrafts:
        payload.parentDrafts && typeof payload.parentDrafts === 'object'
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
  const str = String(value)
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
  const sorted = [...sessions].sort((a, b) => b.completedAt - a.completedAt)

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
      const def = getExercise(ex.exerciseId, customExercises)
      const usesBowflex = isBowflexEquipment(def.equipment)
      const totalLoad = usesBowflex ? getTotalLoadLbs(def, ex.weight) : undefined
      const bestSet = ex.sets.length > 0 ? Math.max(...ex.sets) : ex.totalValue
      const est1RM =
        totalLoad !== undefined && def.trackingUnit === 'reps' && bestSet > 0
          ? bestSet <= 1
            ? totalLoad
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

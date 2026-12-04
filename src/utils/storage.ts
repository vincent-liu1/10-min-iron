import { DEFAULT_PARENT_TARGETS, EXERCISES } from '../data/exercises'
import { DEFAULT_DAY_KINDS } from '../data/schedule'
import type { AppDataState, AppSettings, DayOfWeek } from '../types'

const STORAGE_KEY = 'ten-min-iron:v1'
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
    dayFormats: {},
    exerciseWeights,
    levelUpSuggestions: {},
    parentTargets: { ...DEFAULT_PARENT_TARGETS },
    defaultMuted: false,
    restTimerSeconds: 25,
    defaultAbsFinisher: 'dead-bugs',
  }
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
    dayFormats: raw.dayFormats ?? {},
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
    restTimerSeconds:
      typeof raw.restTimerSeconds === 'number' &&
      raw.restTimerSeconds >= 10 &&
      raw.restTimerSeconds <= 90
        ? raw.restTimerSeconds
        : defaults.restTimerSeconds,
    defaultAbsFinisher:
      raw.defaultAbsFinisher === 'dead-bugs' ||
      raw.defaultAbsFinisher === 'hollow-body-hold' ||
      raw.defaultAbsFinisher === 'forearm-plank'
        ? raw.defaultAbsFinisher
        : defaults.defaultAbsFinisher,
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
  } catch {
    // Ignore storage error
  }
  return createInitialState()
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

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0=Sun ... 6=Sat

export type BowflexEquipmentId = 'bowflex-552' | 'bowflex-2080' | 'bowflex-840'

export type EquipmentId =
  | BowflexEquipmentId
  | 'pullup-bar'
  | 'dip-bar'
  | 'stationary-bike'
  | 'bodyweight'

export type ExerciseCategory =
  | 'upper-push'
  | 'upper-pull'
  | 'arms-shoulders'
  | 'lower-quad'
  | 'lower-hinge'
  | 'core'

export type TrackingUnit = 'reps' | 'seconds'

export type DayKind = 'core' | 'optional'

export type StrengthFormat = 'emom' | 'density'

export type SessionDurationMinutes = 5 | 8 | 10 | 12 | 15

export type OptionalMode = 'timer' | 'parent'

export type BikeMode = 'hiit' | 'steady'

export type AbsFinisherId = 'dead-bugs' | 'hollow-body-hold' | 'forearm-plank'

export type TrainerTheme = 'wine-burgundy' | 'jet-black' | 'warm-ivory'

export type MobilityRoutineKind = 'warmup' | 'cooldown'

export interface ExerciseDefinition {
  id: string
  name: string
  shortName: string
  category: ExerciseCategory
  equipment: EquipmentId
  /** Optional secondary apparatus (e.g., flat bench or incline bench) */
  benchRequirement?: 'flat-bench' | 'incline-bench' | 'bench-rear-foot'
  /** For bowflex-552: false/undefined means PAIR (per-hand dial); true means single DB held two-handed (e.g. Goblet Squat) */
  singleDumbbell?: boolean
  /** True for split-leg lower exercises where each set covers both left and right legs */
  perLegSet?: boolean
  /** True if safe with zero loose weights around kids */
  kidSafe: boolean
  trackingUnit: TrackingUnit
  defaultWeight?: number
  defaultRepsPerSet: number
  /** Threshold per set to trigger Bowflex dial Level-Up on weighted exercises */
  levelUpRepTarget?: number
  cues: string[]
  notes?: string
  /** True for user-created custom exercises stored in local settings */
  isCustom?: boolean
  /** Optional built-in exercise ID whose SVG animation should be used */
  animationPresetId?: string
}

export interface ExerciseRepTargetOverride {
  defaultRepsPerSet: number
  levelUpRepTarget?: number
}

export interface DayDurationOverride {
  durationMinutes: SessionDurationMinutes
  includeRampUp: boolean
}

export interface DaySlotConfig {
  dayOfWeek: DayOfWeek
  label: string
  shortLabel: string
  scheduleTag: string // e.g., "WFH", "Off", "Kid-Safe"
  title: string
  kind: DayKind
  isBikeDay?: boolean
  defaultFormat: StrengthFormat
  exerciseAId: string
  exerciseBId: string
}

export interface LoggedSet {
  id: string
  exerciseId: string
  value: number // reps or seconds
  weight?: number // lbs (per dumbbell for pair of 552s, total for 2080/840)
  timestamp: number
}

export interface ExerciseSessionSummary {
  exerciseId: string
  weight?: number
  sets: number[] // array of reps or seconds per working set
  totalValue: number
  trackingUnit: TrackingUnit
  /** Optional metadata snapshot so deleting a custom exercise never breaks historical stats/PRs/CSV */
  name?: string
  equipment?: EquipmentId
  category?: ExerciseCategory
  singleDumbbell?: boolean
  perLegSet?: boolean
}

export type SessionKind = 'core' | 'bonus-strength' | 'bonus-parent' | 'bonus-bike' | 'rest'

export type SessionFeel = 'easy' | 'solid' | 'hard'

export interface WorkoutSession {
  id: string
  dateKey: string // YYYY-MM-DD in local time
  completedAt: number
  scheduledDay: DayOfWeek
  sessionKind: SessionKind
  title: string
  format?: StrengthFormat | 'parent' | 'bike-hiit' | 'bike-steady' | 'rest'
  durationSeconds: number
  exercises: ExerciseSessionSummary[]
  bikeMode?: BikeMode
  absFinisherId?: AbsFinisherId
  absFinisherSeconds?: number
  feel?: SessionFeel
  notes?: string
}

export interface ActiveWorkoutCheckpoint {
  dayOfWeek: DayOfWeek
  dateKey: string
  format: StrengthFormat
  durationMinutes: SessionDurationMinutes
  includeRampUp: boolean
  phase: 'ramp-up' | 'work'
  phaseRemainingMs: number
  totalElapsedSec: number
  manualSlot: 'A' | 'B'
  loggedEntries: { id: string; slot: 'A' | 'B'; value: number }[]
  exerciseAId?: string
  exerciseBId?: string
  weightA?: number
  weightB?: number
  restRemainingMs?: number
  savedAt: number
}

export interface LevelUpSuggestion {
  exerciseId: string
  previousWeight: number
  suggestedWeight: number
  equipment: BowflexEquipmentId
  reason: string
  atMaxDial?: boolean
  createdAt: number
}

export interface ParentModeDayDraft {
  dateKey: string
  dayOfWeek: DayOfWeek
  counts: Record<string, number> // exerciseId -> accumulated reps or seconds
  updatedAt: number
}

export interface AppSettings {
  /** Overrides for whether each day of week is Core vs Optional */
  dayKinds: Record<DayOfWeek, DayKind>
  /** Custom swapped exercises per day */
  customDayExercises: Partial<Record<DayOfWeek, { exerciseAId: string; exerciseBId: string }>>
  /** Custom display titles per day */
  customDayTitles: Partial<Record<DayOfWeek, string>>
  /** Custom session duration & ramp-up toggles per day */
  customDayDurations: Partial<Record<DayOfWeek, DayDurationOverride>>
  /** Preferred workout format per day */
  dayFormats: Partial<Record<DayOfWeek, StrengthFormat>>
  /** User-created custom exercises */
  customExercises: ExerciseDefinition[]
  /** Custom rep targets / level-up thresholds per exercise */
  exerciseRepTargets: Record<string, ExerciseRepTargetOverride>
  /** Last selected dial weight per exercise */
  exerciseWeights: Record<string, number>
  /** Pending Bowflex level-up suggestions per exercise */
  levelUpSuggestions: Record<string, LevelUpSuggestion>
  /** Daily Parent Mode rep/second targets by exerciseId */
  parentTargets: Record<string, number>
  /** Default audio mute preference */
  defaultMuted: boolean
  /** Enable spoken Web Speech API voice cues during live timers */
  voiceCuesEnabled: boolean
  /** Default density rest timer in seconds (default 25s) */
  restTimerSeconds: number
  /** Automatically start rest timer upon logging a set in Density mode */
  autoRestOnLog: boolean
  /** Preferred Thursday abs finisher */
  defaultAbsFinisher: AbsFinisherId
  /** Studio Trainer outfit & accent theme */
  trainerTheme: TrainerTheme
  /** Preferred WFH Apple Calendar reminder wall-clock time (HH:MM, 24h) */
  reminderTime?: string
}

export interface AppDataState {
  version: number
  sessions: WorkoutSession[]
  parentDrafts: Record<string, ParentModeDayDraft> // keyed by `${dateKey}:${dayOfWeek}`
  settings: AppSettings
}

export interface ExercisePR {
  exerciseId: string
  bestWeight?: number
  repsAtBestWeight?: number
  bestEstimated1RM?: number
  bestSessionVolume?: number
  bestSingleSetValue: number
  bestSessionTotal: number
  dateKey: string
}

export interface WeekSummary {
  weekStartKey: string // Friday YYYY-MM-DD
  weekEndKey: string // Thursday YYYY-MM-DD
  coreTarget: number
  coreCompletedDays: DayOfWeek[]
  coreCount: number
  wonWeek: boolean
  bonusCount: number
  restCount: number
  sessions: WorkoutSession[]
}

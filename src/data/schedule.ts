import type { DayKind, DayOfWeek, DaySlotConfig } from '../types'

/**
 * Training week starts Friday and ends Thursday so the 4 Core Days (Fri-Mon)
 * always stay together inside one contiguous training week.
 */
export const WEEK_DAY_ORDER: readonly DayOfWeek[] = [5, 6, 0, 1, 2, 3, 4]

export const DEFAULT_SCHEDULE: Record<DayOfWeek, DaySlotConfig> = {
  5: {
    dayOfWeek: 5,
    label: 'Friday',
    shortLabel: 'Fri',
    scheduleTag: 'WFH',
    title: 'Upper A',
    kind: 'core',
    defaultFormat: 'emom',
    exerciseAId: 'db-bench-press',
    exerciseBId: 'barbell-bent-over-row',
  },
  6: {
    dayOfWeek: 6,
    label: 'Saturday',
    shortLabel: 'Sat',
    scheduleTag: 'Off',
    title: 'Lower A',
    kind: 'core',
    defaultFormat: 'density',
    exerciseAId: 'db-bulgarian-split-squat',
    exerciseBId: 'kettlebell-swings',
  },
  0: {
    dayOfWeek: 0,
    label: 'Sunday',
    shortLabel: 'Sun',
    scheduleTag: 'Off',
    title: 'Upper B',
    kind: 'core',
    defaultFormat: 'emom',
    exerciseAId: 'barbell-overhead-press',
    exerciseBId: 'chest-supported-incline-db-row',
  },
  1: {
    dayOfWeek: 1,
    label: 'Monday',
    shortLabel: 'Mon',
    scheduleTag: 'WFH',
    title: 'Lower B',
    kind: 'core',
    defaultFormat: 'density',
    exerciseAId: 'barbell-b-stance-rdl',
    exerciseBId: 'heels-elevated-db-squat',
  },
  2: {
    dayOfWeek: 2,
    label: 'Tuesday',
    shortLabel: 'Tue',
    scheduleTag: 'Kid-Safe',
    title: 'Upper Calisthenics',
    kind: 'optional',
    defaultFormat: 'density',
    exerciseAId: 'pull-ups',
    exerciseBId: 'dip-bar-dips',
  },
  3: {
    dayOfWeek: 3,
    label: 'Wednesday',
    shortLabel: 'Wed',
    scheduleTag: 'Kid-Safe',
    title: 'Lower & Core',
    kind: 'optional',
    defaultFormat: 'density',
    exerciseAId: 'bodyweight-squats',
    exerciseBId: 'hanging-knee-raises',
  },
  4: {
    dayOfWeek: 4,
    label: 'Thursday',
    shortLabel: 'Thu',
    scheduleTag: 'Kid-Safe',
    title: 'Bike & Core',
    kind: 'optional',
    isBikeDay: true,
    defaultFormat: 'density',
    exerciseAId: 'dead-bugs',
    exerciseBId: 'forearm-plank',
  },
}

export const DEFAULT_DAY_KINDS: Record<DayOfWeek, DayKind> = {
  5: 'core',
  6: 'core',
  0: 'core',
  1: 'core',
  2: 'optional',
  3: 'optional',
  4: 'optional',
}

/** Local YYYY-MM-DD key (avoids UTC date-shift bugs in evening sessions) */
export function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
  return next
}

export function getTodayDayOfWeek(now = new Date()): DayOfWeek {
  return now.getDay() as DayOfWeek
}

/**
 * Returns the Friday (local midnight) that starts the Fri-Thu training week containing `date`.
 */
export function getTrainingWeekStart(date: Date): Date {
  const dow = date.getDay() // 0=Sun..6=Sat
  const daysSinceFriday = (dow - 5 + 7) % 7
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceFriday)
}

export function getTrainingWeekDateKeys(weekStartFriday: Date): {
  dayOfWeek: DayOfWeek
  dateKey: string
  date: Date
}[] {
  return WEEK_DAY_ORDER.map((dayOfWeek, index) => {
    const date = addDays(weekStartFriday, index)
    return {
      dayOfWeek,
      dateKey: toDateKey(date),
      date,
    }
  })
}

export function formatShortDate(dateKey: string): string {
  const date = parseDateKey(dateKey)
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function formatWeekdayShortDate(dateKey: string): string {
  const date = parseDateKey(dateKey)
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDuration(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(clamped / 60)
  const secs = clamped % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

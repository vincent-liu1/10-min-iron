import { getExercise } from '../data/exercises'
import { DEFAULT_SCHEDULE, WEEK_DAY_ORDER } from '../data/schedule'
import type {
  DayDurationOverride,
  DayKind,
  DayOfWeek,
  ExerciseDefinition,
} from '../types'

export interface WorkoutCalendarIcsParams {
  dayKinds: Record<DayOfWeek, DayKind>
  customDayTitles?: Partial<Record<DayOfWeek, string>>
  customDayDurations?: Partial<Record<DayOfWeek, DayDurationOverride>>
  customDayExercises?: Partial<
    Record<DayOfWeek, { exerciseAId: string; exerciseBId: string }>
  >
  customExercises?: readonly ExerciseDefinition[]
  hour: number
  minute: number
  durationMinutes?: number
}

const ICS_BYDAY_CODES: Record<DayOfWeek, string> = {
  0: 'SU',
  1: 'MO',
  2: 'TU',
  3: 'WE',
  4: 'TH',
  5: 'FR',
  6: 'SA',
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** Floating local RFC-5545 timestamp (YYYYMMDDTHHMMSS) — avoids timezone drift on iOS & macOS */
function formatLocalDateTime(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  )
}

/** UTC RFC-5545 timestamp for DTSTAMP (YYYYMMDDTHHMMSSZ) */
function formatUtcDateTime(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  )
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\\n')
    .replace(/\r/g, '\\n')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function utf8ByteLength(char: string): number {
  const code = char.codePointAt(0) ?? 0
  if (code <= 0x7f) return 1
  if (code <= 0x7ff) return 2
  if (code <= 0xffff) return 3
  return 4
}

/** RFC-5545 Section 3.1 line folding at 75 octets */
function foldIcsLine(line: string): string {
  const maxBytes = 75
  const chunks: string[] = []
  let current = ''
  let currentBytes = 0

  for (const char of line) {
    const charBytes = utf8ByteLength(char)
    const limit = chunks.length === 0 ? maxBytes : maxBytes - 1
    if (currentBytes + charBytes > limit && current.length > 0) {
      chunks.push(current)
      current = char
      currentBytes = charBytes
    } else {
      current += char
      currentBytes += charBytes
    }
  }
  if (current.length > 0 || chunks.length === 0) {
    chunks.push(current)
  }

  return chunks.join('\r\n ')
}

/** Returns user's Core days ordered by the Fri-Thu training week */
export function getCoreScheduleDays(dayKinds: Record<DayOfWeek, DayKind>): DayOfWeek[] {
  return WEEK_DAY_ORDER.filter((dow) => dayKinds[dow] === 'core')
}

function findNextOccurrenceOfDay(
  dow: DayOfWeek,
  hour: number,
  minute: number,
  now: Date,
): Date {
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      hour,
      minute,
      0,
      0,
    )
    if (candidate.getDay() !== dow) continue
    if (offset === 0 && candidate.getTime() <= now.getTime()) continue
    return candidate
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, minute, 0, 0)
}

/**
 * Pure zero-dependency RFC-5545 `.ics` calendar generator emitting per-day recurring VEVENTs
 * with each Core day's actual workout title, paired exercises, and duration.
 */
export function generateWorkoutCalendarIcs(params: WorkoutCalendarIcsParams): string {
  const configuredCoreDays = getCoreScheduleDays(params.dayKinds)
  const coreDays: DayOfWeek[] =
    configuredCoreDays.length > 0
      ? configuredCoreDays
      : WEEK_DAY_ORDER.filter((dow) => DEFAULT_SCHEDULE[dow].kind === 'core')

  const hour = Math.max(0, Math.min(23, Math.floor(params.hour)))
  const minute = Math.max(0, Math.min(59, Math.floor(params.minute)))
  const fallbackDuration = Math.max(
    1,
    Math.min(180, Math.round(params.durationMinutes ?? 10)),
  )

  const now = new Date()
  const dtStamp = formatUtcDateTime(now)
  // Unix-minute sequence ensures Calendar accepts updated times/schedules cleanly
  const sequence = Math.floor(now.getTime() / 60_000)

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//10-Min Iron//WFH Core Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:10-Min Iron',
  ]

  for (const dow of coreDays) {
    const slot = DEFAULT_SCHEDULE[dow]
    const title = params.customDayTitles?.[dow]?.trim() || slot.title
    const dayDuration = params.customDayDurations?.[dow]?.durationMinutes ?? fallbackDuration
    const startDate = findNextOccurrenceOfDay(dow, hour, minute, now)
    const endDate = new Date(startDate.getTime() + dayDuration * 60_000)

    const pair = params.customDayExercises?.[dow] ?? {
      exerciseAId: slot.exerciseAId,
      exerciseBId: slot.exerciseBId,
    }

    const pairingLine = slot.isBikeDay
      ? 'Stationary Bike HIIT / Steady Spin + 2-Min Abs Finisher'
      : `${getExercise(pair.exerciseAId, params.customExercises).name} + ${getExercise(pair.exerciseBId, params.customExercises).name}`

    const descriptionText = [
      `10-Min Iron · ${slot.label} (${dayDuration} min)`,
      `Focus: ${title}`,
      `Workout: ${pairingLine}`,
      '',
      'Pre-dial your Bowflex 552 / 2080 / 840 weights before hitting Start — zero mid-workout re-dialing!',
    ].join('\n')

    const dayCode = ICS_BYDAY_CODES[dow]
    lines.push(
      'BEGIN:VEVENT',
      `UID:10-min-iron-core-${dayCode.toLowerCase()}-${pad2(hour)}${pad2(minute)}-${dayDuration}m@10miniron.app`,
      `SEQUENCE:${sequence}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatLocalDateTime(startDate)}`,
      `DTEND:${formatLocalDateTime(endDate)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${dayCode}`,
      `SUMMARY:${escapeIcsText(`10-Min Iron — ${title}`)}`,
      `DESCRIPTION:${escapeIcsText(descriptionText)}`,
      'CATEGORIES:FITNESS,WORKOUT',
      'STATUS:CONFIRMED',
      'TRANSP:OPAQUE',
      'BEGIN:VALARM',
      'TRIGGER:-PT5M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`${title} in 5 min — pre-dial your Bowflex weights!`)}`,
      'END:VALARM',
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR')
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`
}

/**
 * Triggers a native `.ics` share or download that iOS Safari, standalone PWAs, and macOS
 * open directly into Apple Calendar.
 */
export async function downloadWorkoutCalendarIcs(
  params: WorkoutCalendarIcsParams,
): Promise<'shared' | 'downloaded'> {
  const icsContent = generateWorkoutCalendarIcs(params)
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' })
  const fileName = '10-min-iron-core-schedule.ics'

  // On iOS standalone PWA, Web Share API with .ics file avoids silent <a download> blocks
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true)

  if (
    isStandalone &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      const file = new File([blob], fileName, { type: 'text/calendar' })
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: '10-Min Iron Core Schedule',
        })
        return 'shared'
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared'
      }
      // Fall through to standard anchor download
    }
  }

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Delay revocation generously for iOS Safari's download confirmation sheet
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'downloaded'
}

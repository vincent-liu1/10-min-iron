import {
  formatDialWeight,
  getEquipmentDialPrefix,
  getNextBowflexWeight,
  isBowflexEquipment,
} from '../data/bowflex'
import { getExercise } from '../data/exercises'
import {
  addDays,
  getTrainingWeekStart,
  parseDateKey,
  toDateKey,
  WEEK_DAY_ORDER,
} from '../data/schedule'
import type {
  DayKind,
  DayOfWeek,
  ExercisePR,
  ExerciseSessionSummary,
  LevelUpSuggestion,
  WeekSummary,
  WorkoutSession,
} from '../types'

export interface ExerciseProgressInsight {
  exerciseId: string
  exerciseName: string
  type: 'level-up' | 'max-dial' | 'calisthenics-next' | 'pr' | 'steady'
  headline: string
  detail: string
  levelUpSuggestion?: LevelUpSuggestion
  isNewPR?: boolean
}

export function getCoreDaysFromSettings(dayKinds: Record<DayOfWeek, DayKind>): DayOfWeek[] {
  return WEEK_DAY_ORDER.filter((dow) => dayKinds[dow] === 'core')
}

export function getWeekSummary(
  weekStartFriday: Date,
  sessions: WorkoutSession[],
  dayKinds: Record<DayOfWeek, DayKind>,
): WeekSummary {
  const weekStartKey = toDateKey(weekStartFriday)
  const weekEndKey = toDateKey(addDays(weekStartFriday, 6))
  const coreDays = getCoreDaysFromSettings(dayKinds)
  const coreTarget = coreDays.length

  const weekSessions = sessions.filter(
    (s) => s.dateKey >= weekStartKey && s.dateKey <= weekEndKey,
  )

  const coreDaySet = new Set<DayOfWeek>()
  let bonusCount = 0
  let restCount = 0

  for (const s of weekSessions) {
    if (s.sessionKind === 'core') {
      coreDaySet.add(s.scheduledDay)
    } else if (
      s.sessionKind === 'bonus-strength' ||
      s.sessionKind === 'bonus-parent' ||
      s.sessionKind === 'bonus-bike'
    ) {
      bonusCount += 1
    } else if (s.sessionKind === 'rest') {
      restCount += 1
    }
  }

  const coreCompletedDays = Array.from(coreDaySet)
  const coreCount = coreCompletedDays.length
  const wonWeek = coreTarget > 0 && coreCount >= coreTarget

  return {
    weekStartKey,
    weekEndKey,
    coreTarget,
    coreCompletedDays,
    coreCount,
    wonWeek,
    bonusCount,
    restCount,
    sessions: weekSessions,
  }
}

export interface StreakStats {
  weeklyStreak: number
  totalWeeksWon: number
  totalBonusSessions: number
  currentWeek: WeekSummary
}

/**
 * Guilt-Free Streak Engine:
 * - Completing all Core Days (default 4: Fri-Mon) wins the week.
 * - Optional days (Tue-Thu) add Bonus badges/counts and skipping them NEVER breaks the streak.
 * - While the current week is still underway, prior consecutive won weeks keep the streak alive.
 */
export function calculateStreakStats(
  sessions: WorkoutSession[],
  dayKinds: Record<DayOfWeek, DayKind>,
  now = new Date(),
): StreakStats {
  const currentWeekStart = getTrainingWeekStart(now)
  const currentWeek = getWeekSummary(currentWeekStart, sessions, dayKinds)

  let weeklyStreak = 0
  if (currentWeek.wonWeek) {
    weeklyStreak = 1
    for (let w = 1; w <= 104; w += 1) {
      const prevStart = addDays(currentWeekStart, -7 * w)
      const summary = getWeekSummary(prevStart, sessions, dayKinds)
      if (summary.wonWeek) {
        weeklyStreak += 1
      } else {
        break
      }
    }
  } else {
    // Current week still in progress: preserve active consecutive streak from immediately prior week
    for (let w = 1; w <= 104; w += 1) {
      const prevStart = addDays(currentWeekStart, -7 * w)
      const summary = getWeekSummary(prevStart, sessions, dayKinds)
      if (summary.wonWeek) {
        weeklyStreak += 1
      } else {
        break
      }
    }
  }

  // Count total unique won weeks across entire history
  const weekStartsSeen = new Set<string>()
  let totalBonusSessions = 0
  for (const s of sessions) {
    const startKey = toDateKey(getTrainingWeekStart(parseDateKey(s.dateKey)))
    weekStartsSeen.add(startKey)
    if (
      s.sessionKind === 'bonus-strength' ||
      s.sessionKind === 'bonus-parent' ||
      s.sessionKind === 'bonus-bike'
    ) {
      totalBonusSessions += 1
    }
  }

  let totalWeeksWon = 0
  for (const startKey of weekStartsSeen) {
    const summary = getWeekSummary(parseDateKey(startKey), sessions, dayKinds)
    if (summary.wonWeek) totalWeeksWon += 1
  }

  return {
    weeklyStreak,
    totalWeeksWon,
    totalBonusSessions,
    currentWeek,
  }
}

export function getLastExerciseSummary(
  exerciseId: string,
  sessions: WorkoutSession[],
  excludeSessionId?: string,
): { session: WorkoutSession; summary: ExerciseSessionSummary } | null {
  const sorted = [...sessions].sort((a, b) => b.completedAt - a.completedAt)
  for (const session of sorted) {
    if (excludeSessionId && session.id === excludeSessionId) continue
    const found = session.exercises.find(
      (ex) => ex.exerciseId === exerciseId && ex.totalValue > 0,
    )
    if (found) return { session, summary: found }
  }
  return null
}

export function computeExercisePRs(sessions: WorkoutSession[]): Record<string, ExercisePR> {
  const prs: Record<string, ExercisePR> = {}

  for (const session of sessions) {
    for (const exSummary of session.exercises) {
      if (exSummary.totalValue <= 0) continue
      const bestSet = exSummary.sets.length > 0 ? Math.max(...exSummary.sets) : exSummary.totalValue
      const existing = prs[exSummary.exerciseId]

      if (!existing) {
        prs[exSummary.exerciseId] = {
          exerciseId: exSummary.exerciseId,
          bestWeight: exSummary.weight,
          repsAtBestWeight: bestSet,
          bestSingleSetValue: bestSet,
          bestSessionTotal: exSummary.totalValue,
          dateKey: session.dateKey,
        }
        continue
      }

      const next: ExercisePR = { ...existing }

      if (exSummary.weight !== undefined) {
        if (
          existing.bestWeight === undefined ||
          exSummary.weight > existing.bestWeight ||
          (exSummary.weight === existing.bestWeight &&
            bestSet > (existing.repsAtBestWeight ?? 0))
        ) {
          next.bestWeight = exSummary.weight
          next.repsAtBestWeight = bestSet
          next.dateKey = session.dateKey
        }
      }

      if (bestSet > existing.bestSingleSetValue) {
        next.bestSingleSetValue = bestSet
        if (exSummary.weight === undefined) next.dateKey = session.dateKey
      }

      if (exSummary.totalValue > existing.bestSessionTotal) {
        next.bestSessionTotal = exSummary.totalValue
        if (exSummary.weight === undefined) next.dateKey = session.dateKey
      }

      prs[exSummary.exerciseId] = next
    }
  }

  return prs
}

/**
 * Evaluates a just-completed workout against prior history to generate:
 * 1) Exact Bowflex dial Level-Up cards (Core weighted lifts)
 * 2) Daily rep PR / next-week +2 to +5 rep suggestions (Optional Tue-Thu calisthenics)
 */
export function evaluateSessionOverload(
  session: WorkoutSession,
  priorSessions: WorkoutSession[],
): ExerciseProgressInsight[] {
  const priorPRs = computeExercisePRs(priorSessions)
  const insights: ExerciseProgressInsight[] = []

  for (const exSummary of session.exercises) {
    if (exSummary.totalValue <= 0) continue
    const def = getExercise(exSummary.exerciseId)
    const priorPR = priorPRs[exSummary.exerciseId]
    const last = getLastExerciseSummary(exSummary.exerciseId, priorSessions, session.id)

    if (isBowflexEquipment(def.equipment) && exSummary.weight !== undefined) {
      const target = def.levelUpRepTarget ?? 10
      const workingSets = exSummary.sets.filter((v) => v > 0)
      const minSet = workingSets.length > 0 ? Math.min(...workingSets) : 0
      const maxSet = workingSets.length > 0 ? Math.max(...workingSets) : 0
      const isNewPR =
        !priorPR ||
        exSummary.weight > (priorPR.bestWeight ?? 0) ||
        (exSummary.weight === priorPR.bestWeight && maxSet > (priorPR.repsAtBestWeight ?? 0))

      const hitLevelUpThreshold = workingSets.length >= 2 && minSet >= target

      if (hitLevelUpThreshold) {
        const nextDial = getNextBowflexWeight(def.equipment, exSummary.weight)
        const prefix = getEquipmentDialPrefix(def.equipment)

        if (nextDial !== null) {
          const fromLabel = formatDialWeight(def, exSummary.weight)
          const toLabel = formatDialWeight(def, nextDial)
          const reason = `Hit ${minSet}+ ${def.perLegSet ? 'reps/leg' : 'reps'} across all ${workingSets.length} sets`
          const suggestion: LevelUpSuggestion = {
            exerciseId: def.id,
            previousWeight: exSummary.weight,
            suggestedWeight: nextDial,
            equipment: def.equipment,
            reason,
            createdAt: session.completedAt,
          }

          insights.push({
            exerciseId: def.id,
            exerciseName: def.name,
            type: 'level-up',
            headline: `Level Up Next Time: ${prefix} ${fromLabel} → ${toLabel}`,
            detail: `${reason}. Auto-suggested for your next session!`,
            levelUpSuggestion: suggestion,
            isNewPR,
          })
          continue
        }

        // Already at top Bowflex dial setting!
        const maxSuggestion: LevelUpSuggestion = {
          exerciseId: def.id,
          previousWeight: exSummary.weight,
          suggestedWeight: exSummary.weight,
          equipment: def.equipment,
          reason: `Max dial (${formatDialWeight(def, exSummary.weight)}) conquered across ${workingSets.length} sets`,
          atMaxDial: true,
          createdAt: session.completedAt,
        }
        insights.push({
          exerciseId: def.id,
          exerciseName: def.name,
          type: 'max-dial',
          headline: `Top Dial Mastered (${formatDialWeight(def, exSummary.weight)})`,
          detail: `All ${workingSets.length} sets hit ${minSet}+ reps. Next week: add a 3s slow lowering tempo or an extra set!`,
          levelUpSuggestion: maxSuggestion,
          isNewPR,
        })
        continue
      }

      if (isNewPR && priorPR) {
        insights.push({
          exerciseId: def.id,
          exerciseName: def.name,
          type: 'pr',
          headline: `New PR on ${def.shortName}!`,
          detail: `${formatDialWeight(def, exSummary.weight)} × ${maxSet} best set (${exSummary.totalValue} total ${def.perLegSet ? 'reps/leg' : 'reps'}). Aim for ${target}+ on every set to unlock the next dial.`,
          isNewPR: true,
        })
        continue
      }

      if (last) {
        const diff = exSummary.totalValue - last.summary.totalValue
        const comparison =
          diff > 0
            ? `+${diff} reps vs last session`
            : diff === 0
              ? 'Matched last session'
              : `${last.summary.totalValue} reps last time`
        insights.push({
          exerciseId: def.id,
          exerciseName: def.name,
          type: 'steady',
          headline: `Solid Work at ${formatDialWeight(def, exSummary.weight)}`,
          detail: `${comparison}. Hit ${target}+ ${def.perLegSet ? 'reps/leg' : 'reps'} across all working sets to level up.`,
        })
      }
      continue
    }

    // Optional Bodyweight / Fixed-Station Calisthenics (Tue-Thu)
    const isSeconds = def.trackingUnit === 'seconds'
    const unitLabel = isSeconds ? 's' : ' reps'
    const priorBest = priorPR?.bestSessionTotal ?? 0
    const isNewPR = exSummary.totalValue > priorBest
    const bump = isSeconds
      ? 15
      : def.id === 'pull-ups' || def.id === 'chin-ups'
        ? 2
        : def.id === 'dip-bar-dips'
          ? 3
          : 5
    const nextGoal = Math.max(exSummary.totalValue, priorBest) + bump

    insights.push({
      exerciseId: def.id,
      exerciseName: def.name,
      type: 'calisthenics-next',
      headline: isNewPR
        ? `New Daily PR: ${exSummary.totalValue}${unitLabel}!`
        : `${exSummary.totalValue}${unitLabel} Logged`,
      detail: isSeconds
        ? `Next week goal: aim for ${nextGoal}s total (+${bump}s).`
        : `Next week goal: aim for ${nextGoal} total reps (+${bump} reps).`,
      isNewPR,
    })
  }

  return insights
}

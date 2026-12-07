import {
  formatDialWeight,
  getEquipmentDialPrefix,
  getNextBowflexWeight,
  getTotalLoadLbs,
  isBowflexEquipment,
} from '../data/bowflex'
import { CATEGORY_LABELS, getExercise } from '../data/exercises'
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
  ExerciseCategory,
  ExerciseDefinition,
  ExercisePR,
  ExerciseRepTargetOverride,
  ExerciseSessionSummary,
  LevelUpSuggestion,
  WeekSummary,
  WorkoutSession,
} from '../types'

export type PRBadgeKind = 'Weight PR' | 'Est. 1RM PR' | 'Volume PR' | 'Rep PR'

export interface ExerciseProgressInsight {
  exerciseId: string
  exerciseName: string
  type: 'level-up' | 'max-dial' | 'calisthenics-next' | 'pr' | 'steady'
  headline: string
  detail: string
  levelUpSuggestion?: LevelUpSuggestion
  isNewPR?: boolean
  prBadges?: PRBadgeKind[]
  estimated1RM?: number
  sessionVolume?: number
}

export function computeEstimated1RM(totalLoadLbs: number, reps: number): number {
  if (totalLoadLbs <= 0 || reps <= 0) return 0
  if (reps === 1) return Math.round(totalLoadLbs)
  return Math.round(totalLoadLbs * (1 + reps / 30))
}

export function computeExerciseVolume(
  def: ExerciseDefinition,
  summary: ExerciseSessionSummary,
): number {
  if (!isBowflexEquipment(def.equipment) || summary.weight === undefined) return 0
  if (def.trackingUnit !== 'reps' || summary.totalValue <= 0) return 0
  const totalLoad = getTotalLoadLbs(def, summary.weight) ?? 0
  return Math.round(totalLoad * summary.totalValue * (def.perLegSet ? 2 : 1))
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

export function computeExercisePRs(
  sessions: WorkoutSession[],
  customExercises: readonly ExerciseDefinition[] = [],
): Record<string, ExercisePR> {
  const prs: Record<string, ExercisePR> = {}

  for (const session of sessions) {
    for (const exSummary of session.exercises) {
      if (exSummary.totalValue <= 0) continue
      const def = getExercise(exSummary.exerciseId, customExercises)
      const bestSet = exSummary.sets.length > 0 ? Math.max(...exSummary.sets) : exSummary.totalValue
      const totalLoad =
        isBowflexEquipment(def.equipment) && exSummary.weight !== undefined
          ? getTotalLoadLbs(def, exSummary.weight)
          : undefined
      const est1RM =
        totalLoad !== undefined && def.trackingUnit === 'reps'
          ? computeEstimated1RM(totalLoad, bestSet)
          : undefined
      const sessionVolume = computeExerciseVolume(def, exSummary) || undefined
      const existing = prs[exSummary.exerciseId]

      if (!existing) {
        prs[exSummary.exerciseId] = {
          exerciseId: exSummary.exerciseId,
          bestWeight: exSummary.weight,
          repsAtBestWeight: bestSet,
          bestEstimated1RM: est1RM,
          bestSessionVolume: sessionVolume,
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

      if (est1RM !== undefined && est1RM > (existing.bestEstimated1RM ?? 0)) {
        next.bestEstimated1RM = est1RM
      }

      if (sessionVolume !== undefined && sessionVolume > (existing.bestSessionVolume ?? 0)) {
        next.bestSessionVolume = sessionVolume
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
 * 2) Weight, Est. 1RM, Volume, and Rep PR badges
 * 3) Daily rep PR / next-week +2 to +5 rep suggestions (Optional Tue-Thu calisthenics)
 */
export function evaluateSessionOverload(
  session: WorkoutSession,
  priorSessions: WorkoutSession[],
  customExercises: readonly ExerciseDefinition[] = [],
  repTargetOverrides?: Record<string, ExerciseRepTargetOverride>,
): ExerciseProgressInsight[] {
  const priorPRs = computeExercisePRs(priorSessions, customExercises)
  const insights: ExerciseProgressInsight[] = []

  for (const exSummary of session.exercises) {
    if (exSummary.totalValue <= 0) continue
    const def = getExercise(exSummary.exerciseId, customExercises, repTargetOverrides)
    const priorPR = priorPRs[exSummary.exerciseId]
    const last = getLastExerciseSummary(exSummary.exerciseId, priorSessions, session.id)

    if (isBowflexEquipment(def.equipment) && exSummary.weight !== undefined) {
      const target = def.levelUpRepTarget ?? def.defaultRepsPerSet ?? 10
      const workingSets = exSummary.sets.filter((v) => v > 0)
      const minSet = workingSets.length > 0 ? Math.min(...workingSets) : 0
      const maxSet = workingSets.length > 0 ? Math.max(...workingSets) : 0
      const totalLoad = getTotalLoadLbs(def, exSummary.weight) ?? 0
      const estimated1RM =
        def.trackingUnit === 'reps' ? computeEstimated1RM(totalLoad, maxSet) : undefined
      const sessionVolume = computeExerciseVolume(def, exSummary) || undefined

      const prBadges: PRBadgeKind[] = []
      if (priorPR) {
        if (
          exSummary.weight > (priorPR.bestWeight ?? 0) ||
          (exSummary.weight === priorPR.bestWeight &&
            maxSet > (priorPR.repsAtBestWeight ?? 0))
        ) {
          prBadges.push('Weight PR')
        }
        if (estimated1RM && estimated1RM > (priorPR.bestEstimated1RM ?? 0)) {
          prBadges.push('Est. 1RM PR')
        }
        if (sessionVolume && sessionVolume > (priorPR.bestSessionVolume ?? 0)) {
          prBadges.push('Volume PR')
        }
      }

      const isNewPR = prBadges.length > 0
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
            prBadges: prBadges.length > 0 ? prBadges : undefined,
            estimated1RM,
            sessionVolume,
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
          prBadges: prBadges.length > 0 ? prBadges : undefined,
          estimated1RM,
          sessionVolume,
        })
        continue
      }

      if (isNewPR) {
        const repsShort = Math.max(0, target - minSet)
        const closeHint =
          workingSets.length >= 2 && repsShort > 0 && repsShort <= 2
            ? ` Only ${repsShort} ${repsShort === 1 ? 'rep' : 'reps'}/set away from leveling up!`
            : ` Aim for ${target}+ on every set to unlock the next dial.`
        insights.push({
          exerciseId: def.id,
          exerciseName: def.name,
          type: 'pr',
          headline: `New ${prBadges[0]} on ${def.shortName}!`,
          detail: `${formatDialWeight(def, exSummary.weight)} × ${maxSet} best set (${exSummary.totalValue} total ${def.perLegSet ? 'reps/leg' : 'reps'}).${closeHint}`,
          isNewPR: true,
          prBadges,
          estimated1RM,
          sessionVolume,
        })
        continue
      }

      if (last || estimated1RM) {
        const diff = last ? exSummary.totalValue - last.summary.totalValue : 0
        const comparison = last
          ? diff > 0
            ? `+${diff} reps vs last session`
            : diff === 0
              ? 'Matched last session'
              : `${last.summary.totalValue} reps last time`
          : 'Baseline logged'
        const repsShort = workingSets.length >= 2 ? Math.max(0, target - minSet) : 0
        const levelHint =
          repsShort > 0 && repsShort <= 2
            ? `Just ${repsShort} ${repsShort === 1 ? 'rep' : 'reps'}/set shy of next dial!`
            : `Hit ${target}+ ${def.perLegSet ? 'reps/leg' : 'reps'} across all working sets to level up.`
        insights.push({
          exerciseId: def.id,
          exerciseName: def.name,
          type: 'steady',
          headline: `Solid Work at ${formatDialWeight(def, exSummary.weight)}`,
          detail: `${comparison}. ${levelHint}`,
          estimated1RM,
          sessionVolume,
        })
      }
      continue
    }

    // Optional Bodyweight / Fixed-Station Calisthenics (Tue-Thu)
    const isSeconds = def.trackingUnit === 'seconds'
    const unitLabel = isSeconds ? 's' : ' reps'
    const priorBest = priorPR?.bestSessionTotal ?? 0
    const isNewPR = Boolean(priorPR) && exSummary.totalValue > priorBest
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
      prBadges: isNewPR ? ['Rep PR'] : undefined,
    })
  }

  return insights
}

export interface MuscleGroupBalanceItem {
  category: ExerciseCategory
  label: string
  workingSets: number
  totalVolumeLbs: number
}

export interface MuscleGroupBalanceSummary {
  items: MuscleGroupBalanceItem[]
  totalWorkingSets: number
  totalVolumeLbs: number
  maxSets: number
}

const MUSCLE_CATEGORY_ORDER: readonly ExerciseCategory[] = [
  'upper-push',
  'upper-pull',
  'arms-shoulders',
  'lower-quad',
  'lower-hinge',
  'core',
]

export function computeMuscleGroupBalance(
  sessions: readonly WorkoutSession[],
  startDateKey: string,
  endDateKey: string,
  customExercises: readonly ExerciseDefinition[] = [],
): MuscleGroupBalanceSummary {
  const counts: Record<ExerciseCategory, { sets: number; vol: number }> = {
    'upper-push': { sets: 0, vol: 0 },
    'upper-pull': { sets: 0, vol: 0 },
    'arms-shoulders': { sets: 0, vol: 0 },
    'lower-quad': { sets: 0, vol: 0 },
    'lower-hinge': { sets: 0, vol: 0 },
    core: { sets: 0, vol: 0 },
  }

  for (const session of sessions) {
    if (session.dateKey < startDateKey || session.dateKey > endDateKey) continue
    for (const ex of session.exercises) {
      if (ex.totalValue <= 0) continue
      const def = getExercise(ex.exerciseId, customExercises)
      const setCount = ex.sets.length > 0 ? ex.sets.length : 1
      counts[def.category].sets += setCount
      counts[def.category].vol += computeExerciseVolume(def, ex)
    }
  }

  const items: MuscleGroupBalanceItem[] = MUSCLE_CATEGORY_ORDER.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    workingSets: counts[category].sets,
    totalVolumeLbs: counts[category].vol,
  }))

  const totalWorkingSets = items.reduce((acc, i) => acc + i.workingSets, 0)
  const totalVolumeLbs = items.reduce((acc, i) => acc + i.totalVolumeLbs, 0)
  const maxSets = Math.max(1, ...items.map((i) => i.workingSets))

  return {
    items,
    totalWorkingSets,
    totalVolumeLbs,
    maxSets,
  }
}

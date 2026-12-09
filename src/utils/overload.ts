import {
  formatDialWeight,
  getEquipmentDialPrefix,
  getNextBowflexWeight,
  getTotalLoadLbs,
  isAtMinBowflexWeight,
  isBowflexEquipment,
  stepBowflexWeight,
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
  type:
    | 'level-up'
    | 'max-dial'
    | 'calisthenics-next'
    | 'pr'
    | 'steady'
    | 'deload-advice'
  headline: string
  detail: string
  levelUpSuggestion?: LevelUpSuggestion
  isNewPR?: boolean
  prBadges?: PRBadgeKind[]
  estimated1RM?: number
  sessionVolume?: number
}

export function resolveExerciseForSummary(
  summary: ExerciseSessionSummary,
  customExercises: readonly ExerciseDefinition[] = [],
  repTargetOverrides?: Record<string, ExerciseRepTargetOverride>,
): ExerciseDefinition {
  const base = getExercise(summary.exerciseId, customExercises, repTargetOverrides)
  const isUnknownFallback =
    base.isCustom &&
    !customExercises.some((ex) => ex.id === summary.exerciseId)
  if (!isUnknownFallback) {
    return base
  }
  return {
    ...base,
    name: summary.name ?? base.name,
    shortName: summary.name ? summary.name.slice(0, 22) : base.shortName,
    equipment: summary.equipment ?? base.equipment,
    category: summary.category ?? base.category,
    singleDumbbell: summary.singleDumbbell ?? base.singleDumbbell,
    perLegSet: summary.perLegSet ?? base.perLegSet,
    trackingUnit: summary.trackingUnit ?? base.trackingUnit,
  }
}

export function compareSessionsChronoDesc(a: WorkoutSession, b: WorkoutSession): number {
  if (a.dateKey !== b.dateKey) {
    return a.dateKey < b.dateKey ? 1 : -1
  }
  return b.completedAt - a.completedAt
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
  const rawCoreCount = coreCompletedDays.length
  const coreCount = coreTarget > 0 ? Math.min(rawCoreCount, coreTarget) : rawCoreCount
  const wonWeek = coreTarget > 0 && rawCoreCount >= coreTarget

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
  const sorted = [...sessions].sort(compareSessionsChronoDesc)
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
      const def = resolveExerciseForSummary(exSummary, customExercises)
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
 * 1) Feel/RPE-aware Bowflex dial Level-Up & Fatigue Radar / Deload Coaching cards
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
  const feel = session.feel

  for (const exSummary of session.exercises) {
    if (exSummary.totalValue <= 0) continue
    const def = resolveExerciseForSummary(
      exSummary,
      customExercises,
      repTargetOverrides,
    )
    const priorPR = priorPRs[exSummary.exerciseId]
    const last = getLastExerciseSummary(exSummary.exerciseId, priorSessions, session.id)
    const lastFeltHard = last?.session.feel === 'hard'
    const twoConsecutiveHard = feel === 'hard' && lastFeltHard

    if (
      isBowflexEquipment(def.equipment) &&
      def.trackingUnit === 'reps' &&
      exSummary.weight !== undefined
    ) {
      const target = def.levelUpRepTarget ?? def.defaultRepsPerSet ?? 10
      const workingSets = exSummary.sets.filter((v) => v > 0)
      const minSet = workingSets.length > 0 ? Math.min(...workingSets) : 0
      const maxSet = workingSets.length > 0 ? Math.max(...workingSets) : 0
      const totalLoad = getTotalLoadLbs(def, exSummary.weight) ?? 0
      const estimated1RM =
        def.trackingUnit === 'reps' ? computeEstimated1RM(totalLoad, maxSet) : undefined
      const sessionVolume = computeExerciseVolume(def, exSummary) || undefined
      const repUnit = def.perLegSet ? 'reps/leg' : 'reps'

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
      const hitStandardTarget = workingSets.length >= 2 && minSet >= target
      const hitEarlyEasyTarget =
        feel === 'easy' &&
        workingSets.length >= 2 &&
        minSet >= Math.max(1, target - 1)

      // Feel === 'hard' (Grinder): smart fatigue radar & weight consolidation instead of nagging bumps
      if (feel === 'hard') {
        const dialLabel = formatDialWeight(def, exSummary.weight)
        if (twoConsecutiveHard) {
          const stepDown = !isAtMinBowflexWeight(def.equipment, exSummary.weight)
            ? stepBowflexWeight(def.equipment, exSummary.weight, -1)
            : null
          const deloadTip =
            stepDown !== null
              ? `Hold ${dialLabel} next session — or micro-deload 1 dial notch to ${formatDialWeight(def, stepDown)} for crisp form and recovery.`
              : `Hold ${dialLabel} next session and focus on crisp form and full recovery.`

          insights.push({
            exerciseId: def.id,
            exerciseName: def.name,
            type: 'deload-advice',
            headline: 'Fatigue Radar · Hold or Micro-Deload',
            detail: `Two Grinders in a row. ${deloadTip}`,
            isNewPR: isNewPR || undefined,
            prBadges: prBadges.length > 0 ? prBadges : undefined,
            estimated1RM,
            sessionVolume,
          })
          continue
        }

        if (hitStandardTarget) {
          insights.push({
            exerciseId: def.id,
            exerciseName: def.name,
            type: 'deload-advice',
            headline: 'Target Hit (Grinder) · Hold 1 More Week',
            detail: `Hit ${minSet}+ ${repUnit} across ${workingSets.length} sets, but it felt like a Grinder. Keep ${dialLabel} one more week until reps feel crisp before bumping.`,
            isNewPR: isNewPR || undefined,
            prBadges: prBadges.length > 0 ? prBadges : undefined,
            estimated1RM,
            sessionVolume,
          })
          continue
        }

        insights.push({
          exerciseId: def.id,
          exerciseName: def.name,
          type: 'deload-advice',
          headline: 'Grinder Logged · Consolidate Weight',
          detail: `Smart play: keep ${dialLabel} next week until sets feel crisp and controlled.`,
          isNewPR: isNewPR || undefined,
          prBadges: prBadges.length > 0 ? prBadges : undefined,
          estimated1RM,
          sessionVolume,
        })
        continue
      }

      const hitLevelUpThreshold = hitStandardTarget || hitEarlyEasyTarget
      const unlockedEarlyViaEasy =
        feel === 'easy' && !hitStandardTarget && hitEarlyEasyTarget

      if (hitLevelUpThreshold) {
        const nextDial = getNextBowflexWeight(def.equipment, exSummary.weight)
        const prefix = getEquipmentDialPrefix(def.equipment)

        if (nextDial !== null) {
          const fromLabel = formatDialWeight(def, exSummary.weight)
          const toLabel = formatDialWeight(def, nextDial)
          const reason =
            feel === 'easy'
              ? `Felt Easy — hit ${minSet}+ ${repUnit} across ${workingSets.length} sets`
              : `Hit ${minSet}+ ${repUnit} across all ${workingSets.length} sets`
          const headline = unlockedEarlyViaEasy
            ? `Felt Easy · Bump Next Time: ${prefix} ${fromLabel} → ${toLabel}`
            : feel === 'easy'
              ? `Felt Easy · Level Up: ${prefix} ${fromLabel} → ${toLabel}`
              : `Level Up Next Time: ${prefix} ${fromLabel} → ${toLabel}`
          const detail = unlockedEarlyViaEasy
            ? `${reason} (unlocked 1 rep early). Auto-suggested for your next session!`
            : `${reason}. Auto-suggested for your next session!`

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
            headline,
            detail,
            levelUpSuggestion: suggestion,
            isNewPR,
            prBadges: prBadges.length > 0 ? prBadges : undefined,
            estimated1RM,
            sessionVolume,
          })
          continue
        }

        // Already at top Bowflex dial setting!
        const dialLabel = formatDialWeight(def, exSummary.weight)
        const maxReason =
          feel === 'easy'
            ? `Felt Easy at max dial (${dialLabel}) across ${workingSets.length} sets`
            : `Max dial (${dialLabel}) conquered across ${workingSets.length} sets`
        const maxSuggestion: LevelUpSuggestion = {
          exerciseId: def.id,
          previousWeight: exSummary.weight,
          suggestedWeight: exSummary.weight,
          equipment: def.equipment,
          reason: maxReason,
          atMaxDial: true,
          createdAt: session.completedAt,
        }
        insights.push({
          exerciseId: def.id,
          exerciseName: def.name,
          type: 'max-dial',
          headline:
            feel === 'easy'
              ? `Felt Easy · Top Dial Mastered (${dialLabel})`
              : `Top Dial Mastered (${dialLabel})`,
          detail: `All ${workingSets.length} sets hit ${minSet}+ ${repUnit}. Next week: add a 3s slow lowering tempo or an extra set!`,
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
          detail: `${formatDialWeight(def, exSummary.weight)} × ${maxSet} best set (${exSummary.totalValue} total ${repUnit}).${closeHint}`,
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
          workingSets.length < 2 && minSet >= target
            ? `Strong set! Log 2+ sets at ${target}+ ${repUnit} to unlock the next dial.`
            : feel === 'easy'
              ? `Felt Easy — push toward ${target}+ ${repUnit} across 2+ sets to unlock the next dial.`
              : repsShort > 0 && repsShort <= 2
                ? `Just ${repsShort} ${repsShort === 1 ? 'rep' : 'reps'}/set shy of next dial!`
                : `Hit ${target}+ ${repUnit} across 2+ working sets to level up.`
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

    if (twoConsecutiveHard) {
      insights.push({
        exerciseId: def.id,
        exerciseName: def.name,
        type: 'deload-advice',
        headline: 'Fatigue Radar · Hold or Micro-Deload',
        detail: `Two Grinders in a row on ${def.shortName}. Hold around ${exSummary.totalValue}${unitLabel} next session with crisp form for recovery.`,
        isNewPR: isNewPR || undefined,
        prBadges: isNewPR ? ['Rep PR'] : undefined,
      })
      continue
    }

    if (feel === 'hard') {
      insights.push({
        exerciseId: def.id,
        exerciseName: def.name,
        type: 'deload-advice',
        headline: isNewPR
          ? `New PR (Grinder): ${exSummary.totalValue}${unitLabel} · Consolidate`
          : 'Grinder Logged · Consolidate Volume',
        detail: `Smart play: repeat ${exSummary.totalValue}${unitLabel} next week until every rep feels smooth and controlled.`,
        isNewPR: isNewPR || undefined,
        prBadges: isNewPR ? ['Rep PR'] : undefined,
      })
      continue
    }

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
      const def = resolveExerciseForSummary(ex, customExercises)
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

export type MuscleReadinessStatus =
  | 'worked-today'
  | 'recovering'
  | 'fresh'
  | 'undertrained'

export interface MuscleReadinessItem {
  category: ExerciseCategory
  label: string
  daysSinceWorked: number | null
  lastWorkedDateKey: string | null
  setsLast7Days: number
  volumeLast7Days: number
  status: MuscleReadinessStatus
}

function diffCalendarDays(laterKey: string, earlierKey: string): number {
  const later = parseDateKey(laterKey)
  const earlier = parseDateKey(earlierKey)
  const utcLater = Date.UTC(later.getFullYear(), later.getMonth(), later.getDate())
  const utcEarlier = Date.UTC(
    earlier.getFullYear(),
    earlier.getMonth(),
    earlier.getDate(),
  )
  return Math.round((utcLater - utcEarlier) / 86_400_000)
}

export function computeMuscleReadiness(
  sessions: readonly WorkoutSession[],
  todayKey: string,
  customExercises: readonly ExerciseDefinition[] = [],
): MuscleReadinessItem[] {
  const stats: Record<
    ExerciseCategory,
    {
      daysSinceWorked: number | null
      lastWorkedDateKey: string | null
      setsLast7Days: number
      volumeLast7Days: number
    }
  > = {
    'upper-push': {
      daysSinceWorked: null,
      lastWorkedDateKey: null,
      setsLast7Days: 0,
      volumeLast7Days: 0,
    },
    'upper-pull': {
      daysSinceWorked: null,
      lastWorkedDateKey: null,
      setsLast7Days: 0,
      volumeLast7Days: 0,
    },
    'arms-shoulders': {
      daysSinceWorked: null,
      lastWorkedDateKey: null,
      setsLast7Days: 0,
      volumeLast7Days: 0,
    },
    'lower-quad': {
      daysSinceWorked: null,
      lastWorkedDateKey: null,
      setsLast7Days: 0,
      volumeLast7Days: 0,
    },
    'lower-hinge': {
      daysSinceWorked: null,
      lastWorkedDateKey: null,
      setsLast7Days: 0,
      volumeLast7Days: 0,
    },
    core: {
      daysSinceWorked: null,
      lastWorkedDateKey: null,
      setsLast7Days: 0,
      volumeLast7Days: 0,
    },
  }

  for (const session of sessions) {
    if (session.sessionKind === 'rest') continue
    const daysDiff = diffCalendarDays(todayKey, session.dateKey)
    if (daysDiff < 0) continue

    for (const ex of session.exercises) {
      if (ex.totalValue <= 0) continue
      const def = resolveExerciseForSummary(ex, customExercises)
      const bucket = stats[def.category]

      if (bucket.daysSinceWorked === null || daysDiff < bucket.daysSinceWorked) {
        bucket.daysSinceWorked = daysDiff
        bucket.lastWorkedDateKey = session.dateKey
      }

      if (daysDiff < 7) {
        const setCount = ex.sets.length > 0 ? ex.sets.length : 1
        bucket.setsLast7Days += setCount
        bucket.volumeLast7Days += computeExerciseVolume(def, ex)
      }
    }
  }

  return MUSCLE_CATEGORY_ORDER.map((category) => {
    const entry = stats[category]
    let status: MuscleReadinessStatus
    if (entry.daysSinceWorked === 0) {
      status = 'worked-today'
    } else if (entry.daysSinceWorked === 1) {
      status = 'recovering'
    } else if (
      entry.daysSinceWorked !== null &&
      entry.daysSinceWorked >= 2 &&
      entry.daysSinceWorked < 7 &&
      entry.setsLast7Days > 0
    ) {
      status = 'fresh'
    } else {
      status = 'undertrained'
    }

    return {
      category,
      label: CATEGORY_LABELS[category],
      daysSinceWorked: entry.daysSinceWorked,
      lastWorkedDateKey: entry.lastWorkedDateKey,
      setsLast7Days: entry.setsLast7Days,
      volumeLast7Days: entry.volumeLast7Days,
      status,
    }
  })
}

export type MilestoneAccent = 'orange' | 'green' | 'blue' | 'purple' | 'gold'

export interface MilestoneItem {
  id: string
  title: string
  subtitle: string
  unlocked: boolean
  progressText: string
  accent: MilestoneAccent
}

function formatCompactLbs(lbs: number): string {
  if (lbs >= 1000) {
    const k = lbs / 1000
    return `${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}k`
  }
  return lbs.toLocaleString()
}

export function computeMilestones(
  sessions: readonly WorkoutSession[],
  streakStats: StreakStats,
  customExercises: readonly ExerciseDefinition[] = [],
): MilestoneItem[] {
  let nonRestCount = 0
  let lifetimeVolumeLbs = 0
  let maxBowflexHit = false
  let maxDialUnlockedLabel = ''
  let highestDialPct = 0
  let highestDialLabel = ''

  for (const session of sessions) {
    if (session.sessionKind !== 'rest') {
      nonRestCount += 1
    }

    for (const ex of session.exercises) {
      if (ex.totalValue <= 0) continue
      const def = resolveExerciseForSummary(ex, customExercises)
      lifetimeVolumeLbs += computeExerciseVolume(def, ex)

      if (isBowflexEquipment(def.equipment) && ex.weight !== undefined) {
        const cap =
          def.equipment === 'bowflex-552'
            ? 52.5
            : def.equipment === 'bowflex-2080'
              ? 80
              : 40
        const shortEquip =
          def.equipment === 'bowflex-552'
            ? 'DB'
            : def.equipment === 'bowflex-2080'
              ? 'BB'
              : 'KB'
        const pct = ex.weight / cap

        if (ex.weight >= cap && !maxBowflexHit) {
          maxBowflexHit = true
          maxDialUnlockedLabel = `${ex.weight} ${shortEquip} maxed`
        }
        if (pct > highestDialPct) {
          highestDialPct = pct
          highestDialLabel = `${ex.weight}/${cap} ${shortEquip}`
        }
      }
    }
  }

  const bestWeeksMetric = Math.max(streakStats.weeklyStreak, streakStats.totalWeeksWon)
  const firstSessionUnlocked = nonRestCount >= 1
  const firstWeekUnlocked = streakStats.totalWeeksWon >= 1
  const streak4wUnlocked =
    streakStats.weeklyStreak >= 4 || streakStats.totalWeeksWon >= 4
  const tonnage10kUnlocked = lifetimeVolumeLbs >= 10_000
  const tonnage50kUnlocked = lifetimeVolumeLbs >= 50_000
  const bonus10Unlocked = streakStats.totalBonusSessions >= 10
  const sessions25Unlocked = nonRestCount >= 25

  return [
    {
      id: 'first-session',
      title: 'First 10-Min Session',
      subtitle: 'Complete your first workout',
      unlocked: firstSessionUnlocked,
      progressText: firstSessionUnlocked ? 'Unlocked' : '0/1',
      accent: 'green',
    },
    {
      id: 'first-week-won',
      title: 'First Core Week Won',
      subtitle: 'Finish all Core days in a week',
      unlocked: firstWeekUnlocked,
      progressText: firstWeekUnlocked
        ? `${streakStats.totalWeeksWon} ${streakStats.totalWeeksWon === 1 ? 'wk' : 'wks'} won`
        : `${streakStats.currentWeek.coreCount}/${streakStats.currentWeek.coreTarget} core`,
      accent: 'orange',
    },
    {
      id: 'streak-4w',
      title: '4-Week Iron Streak',
      subtitle: 'Win 4 Core training weeks',
      unlocked: streak4wUnlocked,
      progressText: streak4wUnlocked
        ? `${bestWeeksMetric}w strong`
        : `${bestWeeksMetric}/4 wks`,
      accent: 'orange',
    },
    {
      id: 'tonnage-10k',
      title: '10,000 lb Club',
      subtitle: 'Lifetime Bowflex tonnage',
      unlocked: tonnage10kUnlocked,
      progressText: tonnage10kUnlocked
        ? `${formatCompactLbs(lifetimeVolumeLbs)} lbs`
        : `${formatCompactLbs(lifetimeVolumeLbs)} / 10k`,
      accent: 'blue',
    },
    {
      id: 'tonnage-50k',
      title: '50,000 lb Club',
      subtitle: 'Heavy lifetime iron moved',
      unlocked: tonnage50kUnlocked,
      progressText: tonnage50kUnlocked
        ? `${formatCompactLbs(lifetimeVolumeLbs)} lbs`
        : `${formatCompactLbs(lifetimeVolumeLbs)} / 50k`,
      accent: 'gold',
    },
    {
      id: 'bonus-10',
      title: '10 Bonus Sessions',
      subtitle: 'Optional Tue–Thu extra credit',
      unlocked: bonus10Unlocked,
      progressText: bonus10Unlocked
        ? `${streakStats.totalBonusSessions} logged`
        : `${streakStats.totalBonusSessions}/10`,
      accent: 'blue',
    },
    {
      id: 'max-bowflex',
      title: 'Max Bowflex Dial',
      subtitle: '52.5 DB · 80 BB · or 40 KB',
      unlocked: maxBowflexHit,
      progressText: maxBowflexHit
        ? maxDialUnlockedLabel
        : highestDialLabel || 'No Bowflex yet',
      accent: 'purple',
    },
    {
      id: 'sessions-25',
      title: '25 Total Workouts',
      subtitle: 'Unstoppable 10-min habit',
      unlocked: sessions25Unlocked,
      progressText: sessions25Unlocked
        ? `${nonRestCount} logged`
        : `${nonRestCount}/25`,
      accent: 'green',
    },
  ]
}

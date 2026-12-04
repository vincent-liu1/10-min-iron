import type { BowflexEquipmentId, EquipmentId, ExerciseDefinition } from '../types'

/**
 * Exact Bowflex SelectTech home-gym weight increments (in lbs).
 * - 552 Dumbbells: per-dumbbell dial weight (pair = 2x up to 105 lbs total)
 * - 2080 Barbell: total barbell dial weight
 * - 840 Kettlebell: single kettlebell dial weight
 */
export const BOWFLEX_INCREMENTS: Record<BowflexEquipmentId, readonly number[]> = {
  'bowflex-552': [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5],
  'bowflex-2080': [20, 30, 40, 50, 60, 70, 80],
  'bowflex-840': [8, 12, 20, 25, 35, 40],
} as const

export const EQUIPMENT_LABELS: Record<EquipmentId, string> = {
  'bowflex-552': 'Bowflex 552 DBs',
  'bowflex-2080': 'Bowflex 2080 Barbell',
  'bowflex-840': 'Bowflex 840 Kettlebell',
  'pullup-bar': 'Pull-Up Bar',
  'dip-bar': 'Dip Bar',
  'stationary-bike': 'Stationary Bike',
  bodyweight: 'Bodyweight',
}

export const EQUIPMENT_SHORT_LABELS: Record<EquipmentId, string> = {
  'bowflex-552': '552 DBs',
  'bowflex-2080': '2080 Barbell',
  'bowflex-840': '840 Kettlebell',
  'pullup-bar': 'Pull-Up Bar',
  'dip-bar': 'Dip Bar',
  'stationary-bike': 'Bike',
  bodyweight: 'Bodyweight',
}

export function isBowflexEquipment(equipment: EquipmentId): equipment is BowflexEquipmentId {
  return (
    equipment === 'bowflex-552' ||
    equipment === 'bowflex-2080' ||
    equipment === 'bowflex-840'
  )
}

export function getIncrements(equipment: BowflexEquipmentId): readonly number[] {
  return BOWFLEX_INCREMENTS[equipment]
}

export function snapToBowflexWeight(equipment: BowflexEquipmentId, weight: number): number {
  const steps = BOWFLEX_INCREMENTS[equipment]
  let closest = steps[0]
  let minDiff = Math.abs(weight - closest)
  for (const step of steps) {
    const diff = Math.abs(weight - step)
    if (diff < minDiff) {
      closest = step
      minDiff = diff
    }
  }
  return closest
}

export function stepBowflexWeight(
  equipment: BowflexEquipmentId,
  currentWeight: number,
  direction: -1 | 1,
): number {
  const steps = BOWFLEX_INCREMENTS[equipment]
  const snapped = snapToBowflexWeight(equipment, currentWeight)
  const idx = steps.indexOf(snapped)
  const nextIdx = Math.min(steps.length - 1, Math.max(0, idx + direction))
  return steps[nextIdx]
}

export function getNextBowflexWeight(
  equipment: BowflexEquipmentId,
  currentWeight: number,
): number | null {
  const steps = BOWFLEX_INCREMENTS[equipment]
  const snapped = snapToBowflexWeight(equipment, currentWeight)
  const idx = steps.indexOf(snapped)
  if (idx === -1 || idx >= steps.length - 1) return null
  return steps[idx + 1]
}

export function isAtMinBowflexWeight(equipment: BowflexEquipmentId, weight: number): boolean {
  const steps = BOWFLEX_INCREMENTS[equipment]
  return snapToBowflexWeight(equipment, weight) <= steps[0]
}

export function isAtMaxBowflexWeight(equipment: BowflexEquipmentId, weight: number): boolean {
  const steps = BOWFLEX_INCREMENTS[equipment]
  return snapToBowflexWeight(equipment, weight) >= steps[steps.length - 1]
}

/**
 * Formats a weight setting clearly for instant gym dial reading.
 * Pair of 552 dumbbells ALWAYS shows per-hand dial setting (e.g. "35 lbs each").
 */
export function formatDialWeight(
  exercise: Pick<ExerciseDefinition, 'equipment' | 'singleDumbbell'>,
  weight?: number,
): string {
  if (!isBowflexEquipment(exercise.equipment) || weight === undefined) {
    return 'Bodyweight'
  }
  if (exercise.equipment === 'bowflex-552') {
    return exercise.singleDumbbell ? `${weight} lbs (1 DB)` : `${weight} lbs each`
  }
  return `${weight} lbs`
}

export function formatDialShort(
  exercise: Pick<ExerciseDefinition, 'equipment' | 'singleDumbbell'>,
  weight?: number,
): string {
  if (!isBowflexEquipment(exercise.equipment) || weight === undefined) {
    return 'BW'
  }
  if (exercise.equipment === 'bowflex-552') {
    return exercise.singleDumbbell ? `${weight} lb (1 DB)` : `${weight} lbs each`
  }
  return `${weight} lbs`
}

export function getTotalLoadLbs(
  exercise: Pick<ExerciseDefinition, 'equipment' | 'singleDumbbell'>,
  weight?: number,
): number {
  if (!isBowflexEquipment(exercise.equipment) || weight === undefined) return 0
  if (exercise.equipment === 'bowflex-552' && !exercise.singleDumbbell) {
    return weight * 2
  }
  return weight
}

/**
 * Hard Rule: Zero Mid-Workout Re-Dialing.
 * Returns true if both exercises require the SAME piece of Bowflex adjustable equipment.
 */
export function hasBowflexDialConflict(
  exerciseA: Pick<ExerciseDefinition, 'equipment'>,
  exerciseB: Pick<ExerciseDefinition, 'equipment'>,
): boolean {
  if (!isBowflexEquipment(exerciseA.equipment) || !isBowflexEquipment(exerciseB.equipment)) {
    return false
  }
  return exerciseA.equipment === exerciseB.equipment
}

export function getEquipmentDialPrefix(equipment: BowflexEquipmentId): string {
  switch (equipment) {
    case 'bowflex-552':
      return 'DBs'
    case 'bowflex-2080':
      return 'Barbell'
    case 'bowflex-840':
      return 'Kettlebell'
  }
}

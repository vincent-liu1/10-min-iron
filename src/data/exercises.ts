import type {
  AbsFinisherId,
  EquipmentId,
  ExerciseCategory,
  ExerciseDefinition,
  ExerciseRepTargetOverride,
} from '../types'

/**
 * Strictly bilateral upper-body & exact home-gym exercise library.
 * HARD RULE: Zero single-arm exercises anywhere in the schedule or swap library.
 */
export const EXERCISES: readonly ExerciseDefinition[] = [
  // ===================== UPPER PUSH =====================
  {
    id: 'db-bench-press',
    name: 'Dumbbell Bench Press',
    shortName: 'DB Bench Press',
    category: 'upper-push',
    equipment: 'bowflex-552',
    benchRequirement: 'flat-bench',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 30,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Both arms together', '45° elbow tuck', 'Controlled touch to chest'],
  },
  {
    id: 'incline-db-bench-press',
    name: 'Incline DB Bench Press',
    shortName: 'Incline DB Bench',
    category: 'upper-push',
    equipment: 'bowflex-552',
    benchRequirement: 'incline-bench',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 25,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Bench at 30° incline', 'Both arms together', 'Drive feet into floor'],
  },
  {
    id: 'db-shoulder-press',
    name: 'Dumbbell Shoulder Press',
    shortName: 'DB Shoulder Press',
    category: 'upper-push',
    equipment: 'bowflex-552',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 20,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Both arms together', 'Brace ribs down', 'Slight forward elbow path'],
  },
  {
    id: 'barbell-bench-press',
    name: 'Barbell Bench Press',
    shortName: 'Barbell Bench',
    category: 'upper-push',
    equipment: 'bowflex-2080',
    benchRequirement: 'flat-bench',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 60,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Pinch shoulder blades', 'Lower to mid-chest', 'Full lockout'],
  },
  {
    id: 'barbell-overhead-press',
    name: 'Barbell Overhead Press',
    shortName: 'Barbell OHP',
    category: 'upper-push',
    equipment: 'bowflex-2080',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 50,
    defaultRepsPerSet: 8,
    levelUpRepTarget: 10,
    cues: ['Squeeze glutes & core', 'Press straight up past chin', 'Head through at top'],
  },
  {
    id: 'dip-bar-dips',
    name: 'Dip Bar Dips',
    shortName: 'Dips',
    category: 'upper-push',
    equipment: 'dip-bar',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 8,
    cues: ['Slight forward lean', 'Shoulders down & packed', 'Control to 90° elbows'],
  },
  {
    id: 'push-ups',
    name: 'Push-Ups',
    shortName: 'Push-Ups',
    category: 'upper-push',
    equipment: 'bodyweight',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 12,
    cues: ['Straight plank line', 'Elbows at 45°', 'Chest near floor'],
  },

  // ===================== UPPER PULL =====================
  {
    id: 'barbell-bent-over-row',
    name: 'Barbell Bent-Over Row',
    shortName: 'Barbell Row',
    category: 'upper-pull',
    equipment: 'bowflex-2080',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 60,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Hinge torso ~45°', 'Pull bar to lower ribs', 'Pause & squeeze lats'],
  },
  {
    id: 'chest-supported-incline-db-row',
    name: 'Chest-Supported Incline DB Row',
    shortName: 'Incline DB Row',
    category: 'upper-pull',
    equipment: 'bowflex-552',
    benchRequirement: 'incline-bench',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 25,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Incline bench 30–45°', 'Both arms together', 'Keeps lower back fresh'],
    notes: 'Protects your lower back between Friday rows and Monday RDLs.',
  },
  {
    id: 'two-arm-db-bent-over-row',
    name: 'Two-Arm DB Bent-Over Row',
    shortName: 'Two-Arm DB Row',
    category: 'upper-pull',
    equipment: 'bowflex-552',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 30,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Both arms together', 'Flat back hinge', 'Drive elbows toward hips'],
  },
  {
    id: 'pull-ups',
    name: 'Pull-Ups',
    shortName: 'Pull-Ups',
    category: 'upper-pull',
    equipment: 'pullup-bar',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 6,
    cues: ['Overhand grip', 'Full dead hang start', 'Chest toward bar'],
  },
  {
    id: 'chin-ups',
    name: 'Chin-Ups',
    shortName: 'Chin-Ups',
    category: 'upper-pull',
    equipment: 'pullup-bar',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 7,
    cues: ['Underhand shoulder-width grip', 'Control the lowering', 'Chin clears bar'],
  },

  // ===================== ARMS & SHOULDERS (STRICTLY BILATERAL) =====================
  {
    id: 'barbell-bicep-curls',
    name: 'Barbell Bicep Curls',
    shortName: 'Barbell Curls',
    category: 'arms-shoulders',
    equipment: 'bowflex-2080',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 40,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 12,
    cues: ['Elbows pinned at sides', 'No torso swing', '2-sec controlled lower'],
  },
  {
    id: 'db-lateral-raises',
    name: 'Dumbbell Lateral Raises',
    shortName: 'DB Lateral Raises',
    category: 'arms-shoulders',
    equipment: 'bowflex-552',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 12.5,
    defaultRepsPerSet: 12,
    levelUpRepTarget: 15,
    cues: ['Both arms together', 'Lead with elbows to shoulder height', 'Soft bend, slow lower'],
  },
  {
    id: 'barbell-skullcrushers',
    name: 'Barbell Skullcrushers',
    shortName: 'Barbell Skullcrushers',
    category: 'arms-shoulders',
    equipment: 'bowflex-2080',
    benchRequirement: 'flat-bench',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 40,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 12,
    cues: ['Keep upper arms angled slightly back', 'Lower bar past forehead', 'Lock out triceps cleanly'],
  },
  {
    id: 'close-grip-barbell-bench',
    name: 'Close-Grip Barbell Bench Press',
    shortName: 'Close-Grip BB Bench',
    category: 'arms-shoulders',
    equipment: 'bowflex-2080',
    benchRequirement: 'flat-bench',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 60,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Hands shoulder-width', 'Tuck elbows tight to ribs', 'Drive hard through triceps'],
  },
  {
    id: 'barbell-upright-row',
    name: 'Wide-Grip Barbell Upright Row',
    shortName: 'BB Upright Row',
    category: 'arms-shoulders',
    equipment: 'bowflex-2080',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 40,
    defaultRepsPerSet: 12,
    levelUpRepTarget: 12,
    cues: ['Shoulder-width+ grip', 'Pull elbows up & out to chest height', 'Hits side delts & traps'],
  },
  {
    id: 'two-arm-db-bicep-curls',
    name: 'Two-Arm Dumbbell Bicep Curls',
    shortName: 'Two-Arm DB Curls',
    category: 'arms-shoulders',
    equipment: 'bowflex-552',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 20,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 12,
    cues: ['Both arms together', 'Supinate palms at top', 'Control full stretch'],
  },
  {
    id: 'two-arm-db-hammer-curls',
    name: 'Two-Arm Dumbbell Hammer Curls',
    shortName: 'Two-Arm Hammer Curls',
    category: 'arms-shoulders',
    equipment: 'bowflex-552',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 22.5,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 12,
    cues: ['Both arms together', 'Neutral thumbs-up grip', 'Zero shoulder swing'],
  },
  {
    id: 'db-rear-delt-flyes',
    name: 'Dumbbell Rear Delt Flyes',
    shortName: 'DB Rear Delt Flyes',
    category: 'arms-shoulders',
    equipment: 'bowflex-552',
    benchRequirement: 'incline-bench',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 12.5,
    defaultRepsPerSet: 12,
    levelUpRepTarget: 15,
    cues: ['Both arms together', 'Chest on incline bench or hinged', 'Sweep wide, not back'],
  },
  {
    id: 'overhead-db-tricep-extension',
    name: 'Overhead DB Tricep Extension',
    shortName: 'OH DB Tricep Ext',
    category: 'arms-shoulders',
    equipment: 'bowflex-552',
    singleDumbbell: true,
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 30,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 12,
    cues: ['Hold 1 DB with both hands overhead', 'Elbows pointed forward', 'Deep stretch behind head'],
  },
  {
    id: 'overhead-kb-tricep-extension',
    name: 'Overhead KB Tricep Extension',
    shortName: 'OH KB Tricep Ext',
    category: 'arms-shoulders',
    equipment: 'bowflex-840',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 25,
    defaultRepsPerSet: 12,
    levelUpRepTarget: 15,
    cues: ['Two-handed grip on horns/bell', 'Keep ribs braced down', 'Zero conflict with DBs or Barbell'],
  },

  // ===================== LOWER QUAD =====================
  {
    id: 'db-bulgarian-split-squat',
    name: 'Dumbbell Bulgarian Split Squat',
    shortName: 'DB Bulgarian Split Sq',
    category: 'lower-quad',
    equipment: 'bowflex-552',
    benchRequirement: 'bench-rear-foot',
    perLegSet: true,
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 20,
    defaultRepsPerSet: 8,
    levelUpRepTarget: 10,
    cues: ['Suitcase hold straight down at sides', 'Rear foot on bench', 'Both L + R legs per set'],
    notes: 'Log reps completed per leg (e.g., 8 = 8 Left + 8 Right).',
  },
  {
    id: 'heels-elevated-db-squat',
    name: 'Heels-Elevated Dumbbell Squat',
    shortName: 'Heels-Elev DB Squat',
    category: 'lower-quad',
    equipment: 'bowflex-552',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 30,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Suitcase hold straight down at sides', '3-sec lowering tempo', 'Trap-bar upright posture'],
  },
  {
    id: 'db-goblet-squat',
    name: 'DB Goblet Squat',
    shortName: 'DB Goblet Squat',
    category: 'lower-quad',
    equipment: 'bowflex-552',
    singleDumbbell: true,
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 35,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Hold 1 DB vertically with both hands', 'Elbows inside knees', 'Deep controlled tempo'],
  },
  {
    id: 'barbell-front-squat',
    name: 'Barbell Front Squat',
    shortName: 'Barbell Front Squat',
    category: 'lower-quad',
    equipment: 'bowflex-2080',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 60,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Elbows high, chest tall', 'Control 3s down', 'Drive knees forward'],
  },
  {
    id: 'bodyweight-squats',
    name: 'Bodyweight Squats',
    shortName: 'BW Squats',
    category: 'lower-quad',
    equipment: 'bodyweight',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 15,
    cues: ['Full depth', '2s controlled down', 'Steady tempo'],
  },

  // ===================== LOWER HINGE =====================
  {
    id: 'kettlebell-swings',
    name: 'Kettlebell Swings',
    shortName: 'KB Swings',
    category: 'lower-hinge',
    equipment: 'bowflex-840',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 25,
    defaultRepsPerSet: 12,
    levelUpRepTarget: 12,
    cues: ['Two-handed grip', 'Crisp hip snap, not a squat', 'Float bell to chest height'],
  },
  {
    id: 'barbell-b-stance-rdl',
    name: 'Barbell B-Stance (Kickstand) RDL',
    shortName: 'BB B-Stance RDL',
    category: 'lower-hinge',
    equipment: 'bowflex-2080',
    perLegSet: true,
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 60,
    defaultRepsPerSet: 8,
    levelUpRepTarget: 10,
    cues: ['80% weight on lead leg', 'Back toe kickstand only', 'Both L + R legs per set'],
    notes: 'Log reps per leg (e.g., 8 = 8 Left + 8 Right).',
  },
  {
    id: 'barbell-rdl',
    name: 'Barbell RDL',
    shortName: 'Barbell RDL',
    category: 'lower-hinge',
    equipment: 'bowflex-2080',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 70,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Soft knees, push hips back', 'Bar skims thighs/shins', 'Squeeze glutes at top'],
  },
  {
    id: 'db-rdl',
    name: 'Dumbbell RDL',
    shortName: 'DB RDL',
    category: 'lower-hinge',
    equipment: 'bowflex-552',
    kidSafe: false,
    trackingUnit: 'reps',
    defaultWeight: 35,
    defaultRepsPerSet: 10,
    levelUpRepTarget: 10,
    cues: ['Both DBs close to legs', 'Slow hinge to mid-shin', 'Flat spine throughout'],
  },
  {
    id: 'glute-bridges',
    name: 'Glute Bridges',
    shortName: 'Glute Bridges',
    category: 'lower-hinge',
    equipment: 'bodyweight',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 15,
    cues: ['Drive through heels', '1-sec squeeze at top', 'Keep ribs tucked'],
  },

  // ===================== CORE / ABS =====================
  {
    id: 'hanging-knee-raises',
    name: 'Hanging Knee Raises',
    shortName: 'Hanging Knee Raises',
    category: 'core',
    equipment: 'pullup-bar',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 10,
    cues: ['Pull-Up or Dip Bar', 'Curl pelvis up, no swinging', 'Slow lower'],
  },
  {
    id: 'forearm-plank',
    name: 'Forearm Plank',
    shortName: 'Forearm Plank',
    category: 'core',
    equipment: 'bodyweight',
    kidSafe: true,
    trackingUnit: 'seconds',
    defaultRepsPerSet: 45,
    cues: ['Squeeze glutes & quads', 'Pull elbows toward toes', 'Steady breathing'],
  },
  {
    id: 'dead-bugs',
    name: 'Dead Bugs',
    shortName: 'Dead Bugs',
    category: 'core',
    equipment: 'bodyweight',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 12,
    cues: ['Lower back glued to floor', 'Slow opposite arm/leg extend', 'Exhale on reach'],
  },
  {
    id: 'hollow-body-hold',
    name: 'Hollow Body Hold',
    shortName: 'Hollow Hold',
    category: 'core',
    equipment: 'bodyweight',
    kidSafe: true,
    trackingUnit: 'seconds',
    defaultRepsPerSet: 30,
    cues: ['Press low back into floor', 'Shoulders lifted off mat', 'Scale by bending knees'],
  },
] as const

export const EXERCISE_MAP: Record<string, ExerciseDefinition> = Object.fromEntries(
  EXERCISES.map((ex) => [ex.id, ex]),
)

export function getDefaultAnimationPresetId(
  category: ExerciseCategory,
  equipment: EquipmentId,
): string {
  if (category === 'upper-push') {
    if (equipment === 'dip-bar') return 'dip-bar-dips'
    if (equipment === 'bodyweight') return 'push-ups'
    if (equipment === 'bowflex-2080') return 'barbell-bench-press'
    return 'db-bench-press'
  }
  if (category === 'upper-pull') {
    if (equipment === 'pullup-bar') return 'pull-ups'
    if (equipment === 'bowflex-2080') return 'barbell-bent-over-row'
    return 'two-arm-db-bent-over-row'
  }
  if (category === 'arms-shoulders') {
    if (equipment === 'bowflex-2080') return 'barbell-bicep-curls'
    if (equipment === 'bowflex-840') return 'overhead-kb-tricep-extension'
    return 'two-arm-db-bicep-curls'
  }
  if (category === 'lower-quad') {
    if (equipment === 'bodyweight') return 'bodyweight-squats'
    if (equipment === 'bowflex-2080') return 'barbell-front-squat'
    return 'db-goblet-squat'
  }
  if (category === 'lower-hinge') {
    if (equipment === 'bowflex-840') return 'kettlebell-swings'
    if (equipment === 'bowflex-2080') return 'barbell-rdl'
    if (equipment === 'bodyweight') return 'glute-bridges'
    return 'db-rdl'
  }
  if (equipment === 'pullup-bar') return 'hanging-knee-raises'
  return 'dead-bugs'
}

export function getAllExercises(
  customExercises: readonly ExerciseDefinition[] = [],
  repTargetOverrides?: Record<string, ExerciseRepTargetOverride>,
): ExerciseDefinition[] {
  const combined: ExerciseDefinition[] = [...EXERCISES, ...customExercises]
  if (!repTargetOverrides) return combined
  return combined.map((ex) => {
    const override = repTargetOverrides[ex.id]
    if (!override) return ex
    return {
      ...ex,
      defaultRepsPerSet: override.defaultRepsPerSet,
      levelUpRepTarget: override.levelUpRepTarget ?? ex.levelUpRepTarget,
    }
  })
}

export function getExercise(
  id: string,
  customExercises: readonly ExerciseDefinition[] = [],
  repTargetOverrides?: Record<string, ExerciseRepTargetOverride>,
): ExerciseDefinition {
  const found =
    EXERCISE_MAP[id] ?? customExercises.find((ex) => ex.id === id)
  const base: ExerciseDefinition = found ?? {
    id,
    name: id
      .replace(/^custom-/, '')
      .replace(/-[a-z0-9]{4,}$/, '')
      .split('-')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ') || 'Custom Exercise',
    shortName: 'Custom Move',
    category: 'upper-push',
    equipment: 'bodyweight',
    kidSafe: true,
    trackingUnit: 'reps',
    defaultRepsPerSet: 10,
    cues: ['Controlled form'],
    isCustom: true,
    animationPresetId: 'push-ups',
  }

  const override = repTargetOverrides?.[id]
  if (!override) return base
  return {
    ...base,
    defaultRepsPerSet: override.defaultRepsPerSet,
    levelUpRepTarget: override.levelUpRepTarget ?? base.levelUpRepTarget,
  }
}

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  'upper-push': 'Upper Push',
  'upper-pull': 'Upper Pull',
  'arms-shoulders': 'Arms & Shoulders',
  'lower-quad': 'Lower Quad',
  'lower-hinge': 'Lower Hinge',
  core: 'Core / Abs',
}

export const WEDNESDAY_ABS_QUICK_SWAPS: readonly string[] = [
  'hanging-knee-raises',
  'forearm-plank',
  'dead-bugs',
]

export const THURSDAY_ABS_FINISHERS: readonly {
  id: AbsFinisherId
  label: string
  cue: string
}[] = [
  {
    id: 'dead-bugs',
    label: 'Dead Bugs',
    cue: 'Slow alternating reaches • Low back glued to floor',
  },
  {
    id: 'hollow-body-hold',
    label: 'Hollow Body Hold',
    cue: '20s on / 10s rest × 4 or continuous • Tuck knees to scale',
  },
  {
    id: 'forearm-plank',
    label: 'Forearm Plank',
    cue: 'Brace hard • Pull elbows toward toes • Breathe steady',
  },
]

export const DEFAULT_PARENT_TARGETS: Record<string, number> = {
  'pull-ups': 25,
  'chin-ups': 25,
  'dip-bar-dips': 35,
  'push-ups': 50,
  'bodyweight-squats': 60,
  'glute-bridges': 50,
  'hanging-knee-raises': 40,
  'dead-bugs': 40,
  'forearm-plank': 120, // seconds
  'hollow-body-hold': 90, // seconds
}

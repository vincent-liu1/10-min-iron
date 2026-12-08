import type { MobilityRoutineKind } from '../types'

export interface MobilityStep {
  id: string
  title: string
  shortLabel: string
  cue: string
  durationSec: number
  videoId: string
}

export interface MobilityRoutineConfig {
  kind: MobilityRoutineKind
  title: string
  subtitle: string
  badge: string
  accentHex: string
  totalSeconds: number
  steps: readonly MobilityStep[]
}

export const WARMUP_STEPS: readonly MobilityStep[] = [
  {
    id: 'mobility-thoracic-rotations',
    title: 'Half-Kneeling Thoracic Openers',
    shortLabel: 'Thoracic Openers',
    cue: 'Hips locked forward • Rotate open from mid-back • Follow top hand with eyes',
    durationSec: 30,
    videoId: 'mobility-thoracic-rotations',
  },
  {
    id: 'mobility-shoulder-sweeps',
    title: 'Standing Shoulder Sweeps',
    shortLabel: 'Shoulder Sweeps',
    cue: 'Ribs tucked down • Big smooth overhead arcs • Wake up rotator cuffs',
    durationSec: 30,
    videoId: 'mobility-shoulder-sweeps',
  },
  {
    id: 'mobility-worlds-greatest',
    title: "World's Greatest Stretch",
    shortLabel: "World's Greatest",
    cue: 'Deep runner lunge • Drop elbow toward instep • Reach skyward & breathe',
    durationSec: 30,
    videoId: 'mobility-worlds-greatest',
  },
  {
    id: 'mobility-squat-to-stand',
    title: 'Squat-to-Stand Flow',
    shortLabel: 'Squat-to-Stand',
    cue: 'Hold toes • Sink hips deep & lift chest • Drive hips up for hamstring stretch',
    durationSec: 30,
    videoId: 'mobility-squat-to-stand',
  },
] as const

export const COOLDOWN_STEPS: readonly MobilityStep[] = [
  {
    id: 'cooldown-chest-opener',
    title: 'Standing Chest & Shoulder Opener',
    shortLabel: 'Chest Opener',
    cue: 'Clasp hands behind back • Roll shoulders down • Deep nasal inhales',
    durationSec: 30,
    videoId: 'cooldown-chest-opener',
  },
  {
    id: 'cooldown-figure-four',
    title: 'Supine Figure-4 Glute Stretch',
    shortLabel: 'Figure-4 Glutes',
    cue: 'Ankle over opposite knee • Gently draw thigh in • Let hips melt into mat',
    durationSec: 30,
    videoId: 'cooldown-figure-four',
  },
  {
    id: 'cooldown-hamstring-stretch',
    title: 'Seated Hamstring Forward Fold',
    shortLabel: 'Hamstring Fold',
    cue: 'Flex toes back • Hinge from hips with long spine • Soften on each exhale',
    durationSec: 30,
    videoId: 'cooldown-hamstring-stretch',
  },
  {
    id: 'cooldown-childs-pose',
    title: "Extended Child's Pose",
    shortLabel: "Child's Pose",
    cue: 'Sink hips to heels • Walk fingertips forward • Decompress lats & low back',
    durationSec: 30,
    videoId: 'cooldown-childs-pose',
  },
] as const

export const MOBILITY_ROUTINES: Record<MobilityRoutineKind, MobilityRoutineConfig> = {
  warmup: {
    kind: 'warmup',
    title: 'Desk-to-Iron Warm-Up',
    subtitle: '4 × 30s WFH Mobility Activation',
    badge: '2-Min Warm-Up',
    accentHex: '#FF9F0A',
    totalSeconds: 120,
    steps: WARMUP_STEPS,
  },
  cooldown: {
    kind: 'cooldown',
    title: 'Post-Lift Cool-Down',
    subtitle: '4 × 30s Recovery Decompression',
    badge: '2-Min Cool-Down',
    accentHex: '#30D158',
    totalSeconds: 120,
    steps: COOLDOWN_STEPS,
  },
}

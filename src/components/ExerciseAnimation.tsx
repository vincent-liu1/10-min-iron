import { Pause, Play } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { ExerciseDefinition } from '../types'

/** Relative paths under public/ so videos work both locally and on GitHub Pages subpaths */
const EXERCISE_VIDEO_DEMOS: Partial<Record<string, string>> = {
  'barbell-bent-over-row': 'demos/barbell-bent-over-row.mp4',
}

interface Vec2 {
  x: number
  y: number
}

interface LimbPose {
  head: Vec2
  neck: Vec2
  hip: Vec2
  // Front/primary arm & leg
  shoulder: Vec2
  elbow: Vec2
  hand: Vec2
  knee: Vec2
  ankle: Vec2
  // Optional back/secondary arm & leg (for depth on split-leg, dead bugs, bilateral front view)
  shoulder2?: Vec2
  elbow2?: Vec2
  hand2?: Vec2
  knee2?: Vec2
  ankle2?: Vec2
  // Equipment visual placement
  gearPos?: Vec2
  gearPos2?: Vec2
  // Subtle core pulse radius for isometric holds
  corePulse?: number
}

interface AnimationSpec {
  dur: number // seconds per rep cycle
  tempoLabel: string
  view: 'side' | 'front'
  prop?: 'flat-bench' | 'incline-bench' | 'rear-bench' | 'pullup-bar' | 'dip-bars' | 'floor' | 'heel-wedge'
  gear?: 'db' | 'db-pair-front' | 'barbell-side' | 'barbell-front' | 'kettlebell' | 'none'
  accent?: string
  /** Evaluates exact articulated pose for normalized cycle t in [0, 1) */
  poseAt: (t: number) => LimbPose
}

const DEG = Math.PI / 180

function pt(origin: Vec2, len: number, angleDeg: number): Vec2 {
  // 0 deg = right, 90 deg = down, -90 deg = up, 180 deg = left
  return {
    x: origin.x + Math.cos(angleDeg * DEG) * len,
    y: origin.y + Math.sin(angleDeg * DEG) * len,
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** Smooth ease-in-out [0..1] -> [0..1] */
function easeInOut(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 0.5 - 0.5 * Math.cos(Math.PI * c)
}

/** Asymmetric phase progress: 0 -> 1 over `downFrac`, hold `holdFrac`, 1 -> 0 over remainder */
function phaseWave(t: number, downFrac = 0.55, holdFrac = 0.1): number {
  const upStart = downFrac + holdFrac
  if (t < downFrac) return easeInOut(t / downFrac)
  if (t < upStart) return 1
  return 1 - easeInOut((t - upStart) / Math.max(0.05, 1 - upStart))
}

/** 2-bone IK solver so feet/hands stay strictly pinned to bench/floor/bar! */
function solveIK(
  root: Vec2,
  target: Vec2,
  l1: number,
  l2: number,
  bendSign: 1 | -1,
): Vec2 {
  const dx = target.x - root.x
  const dy = target.y - root.y
  const dist = Math.min(l1 + l2 - 0.5, Math.max(Math.abs(l1 - l2) + 0.5, Math.hypot(dx, dy)))
  const baseAngle = Math.atan2(dy, dx)
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
  const clamped = Math.max(-1, Math.min(1, cosA))
  const offsetAngle = Math.acos(clamped) * bendSign
  return {
    x: root.x + Math.cos(baseAngle + offsetAngle) * l1,
    y: root.y + Math.sin(baseAngle + offsetAngle) * l1,
  }
}

function buildSpec(exercise: ExerciseDefinition): AnimationSpec {
  const id = exercise.id
  const isCoreAccent = exercise.equipment.startsWith('bowflex-') ? '#FF9F0A' : '#64D2FF'

  // 1. FLAT BENCH PRESS (DB Bench, Barbell Bench, Close-Grip Barbell Bench)
  if (
    id === 'db-bench-press' ||
    id === 'barbell-bench-press' ||
    id === 'close-grip-barbell-bench'
  ) {
    const isBarbell = exercise.equipment === 'bowflex-2080'
    return {
      dur: 2.8,
      tempoLabel: '2-0-1 Tempo',
      view: 'side',
      prop: 'flat-bench',
      gear: isBarbell ? 'barbell-side' : 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        // p=0 locked out top, p=1 chest touch
        const p = phaseWave(t, 0.58, 0.08)
        const shoulder: Vec2 = { x: 82, y: 58 }
        const hip: Vec2 = { x: 122, y: 58 }
        const knee: Vec2 = { x: 146, y: 60 }
        const ankle: Vec2 = { x: 148, y: 84 }
        const hand: Vec2 = { x: lerp(83, 86, p), y: lerp(22, 48, p) }
        const elbow = solveIK(shoulder, hand, 19, 19, 1)
        return {
          head: { x: 64, y: 55 },
          neck: { x: 74, y: 58 },
          shoulder,
          hip,
          elbow,
          hand,
          knee,
          ankle,
          gearPos: hand,
        }
      },
    }
  }

  // 2. INCLINE DB BENCH PRESS
  if (id === 'incline-db-bench-press') {
    return {
      dur: 2.8,
      tempoLabel: '30° Incline',
      view: 'side',
      prop: 'incline-bench',
      gear: 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.58, 0.08)
        const shoulder: Vec2 = { x: 84, y: 45 }
        const hip: Vec2 = { x: 118, y: 64 }
        const knee: Vec2 = { x: 144, y: 65 }
        const ankle: Vec2 = { x: 146, y: 84 }
        const hand: Vec2 = { x: lerp(90, 94, p), y: lerp(13, 38, p) }
        const elbow = solveIK(shoulder, hand, 18, 18, 1)
        return {
          head: { x: 70, y: 36 },
          neck: { x: 78, y: 42 },
          shoulder,
          hip,
          elbow,
          hand,
          knee,
          ankle,
          gearPos: hand,
        }
      },
    }
  }

  // 3. OVERHEAD PRESS (Barbell OHP & DB Shoulder Press)
  if (id === 'barbell-overhead-press' || id === 'db-shoulder-press') {
    const isBarbell = exercise.equipment === 'bowflex-2080'
    return {
      dur: 2.6,
      tempoLabel: 'Strict Lockout',
      view: 'side',
      prop: 'floor',
      gear: isBarbell ? 'barbell-side' : 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        // p=0 shoulder rack, p=1 overhead lockout
        const p = phaseWave(t, 0.42, 0.14)
        const ankle: Vec2 = { x: 100, y: 84 }
        const knee: Vec2 = { x: 101, y: 66 }
        const hip: Vec2 = { x: 100, y: 51 }
        const shoulder: Vec2 = { x: 100, y: 33 }
        const hand: Vec2 = { x: lerp(108, 102, p), y: lerp(30, 12, p) }
        const elbow = solveIK(shoulder, hand, 12, 12, 1)
        return {
          head: { x: lerp(99, 102, p), y: 24 },
          neck: { x: 100, y: 30 },
          shoulder,
          hip,
          elbow,
          hand,
          knee,
          ankle,
          gearPos: hand,
        }
      },
    }
  }

  // 4. BENT-OVER ROW (Barbell Row & Two-Arm DB Row)
  if (id === 'barbell-bent-over-row' || id === 'two-arm-db-bent-over-row') {
    const isBarbell = exercise.equipment === 'bowflex-2080'
    return {
      dur: 2.5,
      tempoLabel: '45° Hinge · Pull',
      view: 'side',
      prop: 'floor',
      gear: isBarbell ? 'barbell-side' : 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        // p=0 hanging, p=1 pulled to ribs
        const p = phaseWave(t, 0.42, 0.16)
        const ankle: Vec2 = { x: 90, y: 84 }
        const knee: Vec2 = { x: 96, y: 66 }
        const hip: Vec2 = { x: 84, y: 49 }
        const shoulder: Vec2 = { x: 112, y: 36 }
        const hand: Vec2 = { x: lerp(115, 100, p), y: lerp(67, 48, p) }
        const elbow = solveIK(shoulder, hand, 16, 16, -1)
        return {
          head: { x: 124, y: 31 },
          neck: { x: 116, y: 34 },
          shoulder,
          hip,
          elbow,
          hand,
          knee,
          ankle,
          gearPos: hand,
        }
      },
    }
  }

  // 5. CHEST-SUPPORTED INCLINE DB ROW
  if (id === 'chest-supported-incline-db-row') {
    return {
      dur: 2.6,
      tempoLabel: 'Chest Supported',
      view: 'side',
      prop: 'incline-bench',
      gear: 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.42, 0.16)
        // Lying prone on incline bench facing left-up
        const shoulder: Vec2 = { x: 82, y: 40 }
        const hip: Vec2 = { x: 114, y: 60 }
        const knee: Vec2 = { x: 132, y: 72 }
        const ankle: Vec2 = { x: 146, y: 84 }
        const hand: Vec2 = { x: lerp(80, 96, p), y: lerp(72, 54, p) }
        const elbow = solveIK(shoulder, hand, 17, 17, -1)
        return {
          head: { x: 69, y: 32 },
          neck: { x: 77, y: 37 },
          shoulder,
          hip,
          elbow,
          hand,
          knee,
          ankle,
          gearPos: hand,
        }
      },
    }
  }

  // 6. PULL-UPS & CHIN-UPS
  if (id === 'pull-ups' || id === 'chin-ups') {
    return {
      dur: 2.8,
      tempoLabel: 'Full Hang · Pull',
      view: 'front',
      prop: 'pullup-bar',
      gear: 'none',
      accent: '#64D2FF',
      poseAt: (t) => {
        // p=0 dead hang, p=1 chin over bar
        const p = phaseWave(t, 0.44, 0.14)
        const barY = 14
        const handL: Vec2 = { x: 80, y: barY }
        const handR: Vec2 = { x: 120, y: barY }
        const shoulderY = lerp(42, 22, p)
        const shoulderL: Vec2 = { x: 91, y: shoulderY }
        const shoulderR: Vec2 = { x: 109, y: shoulderY }
        const elbowL = solveIK(shoulderL, handL, 16, 16, -1)
        const elbowR = solveIK(shoulderR, handR, 16, 16, 1)
        const hipY = shoulderY + 22
        return {
          head: { x: 100, y: shoulderY - 9 },
          neck: { x: 100, y: shoulderY - 2 },
          shoulder: shoulderL,
          shoulder2: shoulderR,
          elbow: elbowL,
          elbow2: elbowR,
          hand: handL,
          hand2: handR,
          hip: { x: 100, y: hipY },
          knee: { x: 95, y: hipY + 15 },
          ankle: { x: 97, y: Math.min(86, hipY + 26) },
          knee2: { x: 105, y: hipY + 15 },
          ankle2: { x: 103, y: Math.min(86, hipY + 26) },
        }
      },
    }
  }

  // 7. DIP BAR DIPS
  if (id === 'dip-bar-dips') {
    return {
      dur: 2.6,
      tempoLabel: '90° Control',
      view: 'side',
      prop: 'dip-bars',
      gear: 'none',
      accent: '#64D2FF',
      poseAt: (t) => {
        // p=0 locked top, p=1 90° bottom
        const p = phaseWave(t, 0.56, 0.1)
        const hand: Vec2 = { x: 100, y: 48 }
        const shoulder: Vec2 = { x: lerp(99, 105, p), y: lerp(22, 39, p) }
        const elbow = solveIK(shoulder, hand, 14, 14, 1)
        const hip: Vec2 = { x: lerp(97, 94, p), y: shoulder.y + 22 }
        return {
          head: { x: shoulder.x + 2, y: shoulder.y - 9 },
          neck: { x: shoulder.x + 1, y: shoulder.y - 2 },
          shoulder,
          elbow,
          hand,
          hip,
          knee: { x: hip.x + 2, y: hip.y + 15 },
          ankle: { x: hip.x - 9, y: hip.y + 24 },
        }
      },
    }
  }

  // 8. PUSH-UPS
  if (id === 'push-ups') {
    return {
      dur: 2.4,
      tempoLabel: 'Plank Line',
      view: 'side',
      prop: 'floor',
      gear: 'none',
      accent: '#64D2FF',
      poseAt: (t) => {
        const p = phaseWave(t, 0.55, 0.08)
        const ankle: Vec2 = { x: 146, y: 83 }
        const hand: Vec2 = { x: 74, y: 83 }
        const bodyAngle = lerp(-154, -172, p)
        const knee = pt(ankle, 26, bodyAngle)
        const hip = pt(knee, 24, bodyAngle)
        const shoulder = pt(hip, 26, bodyAngle)
        const head = pt(shoulder, 11, bodyAngle - 4)
        const elbow = solveIK(shoulder, hand, 16, 16, -1)
        return {
          head,
          neck: pt(shoulder, 4, bodyAngle),
          shoulder,
          elbow,
          hand,
          hip,
          knee,
          ankle,
        }
      },
    }
  }

  // 9. STRICT BICEP / HAMMER CURLS (Barbell & Two-Arm DB)
  if (
    id === 'barbell-bicep-curls' ||
    id === 'two-arm-db-bicep-curls' ||
    id === 'two-arm-db-hammer-curls'
  ) {
    const isBarbell = exercise.equipment === 'bowflex-2080'
    return {
      dur: 2.6,
      tempoLabel: 'Strict · 2s Down',
      view: 'side',
      prop: 'floor',
      gear: isBarbell ? 'barbell-side' : 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        // p=0 bottom stretch, p=1 curled peak
        const p = phaseWave(t, 0.42, 0.14)
        const ankle: Vec2 = { x: 96, y: 84 }
        const knee: Vec2 = { x: 97, y: 64 }
        const hip: Vec2 = { x: 96, y: 47 }
        const shoulder: Vec2 = { x: 96, y: 27 }
        const elbow: Vec2 = { x: 98, y: 43 }
        const forearmAngle = lerp(82, -48, p)
        const hand = pt(elbow, 15, forearmAngle)
        return {
          head: { x: 97, y: 17 },
          neck: { x: 96, y: 24 },
          shoulder,
          elbow,
          hand,
          hip,
          knee,
          ankle,
          gearPos: hand,
        }
      },
    }
  }

  // 10. BILATERAL DB LATERAL RAISES & REAR DELT FLYES (Front View)
  if (id === 'db-lateral-raises' || id === 'db-rear-delt-flyes') {
    return {
      dur: 2.8,
      tempoLabel: 'Both Arms · Slow Down',
      view: 'front',
      prop: 'floor',
      gear: 'db-pair-front',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.4, 0.14)
        const hip: Vec2 = { x: 100, y: 50 }
        const shoulderL: Vec2 = { x: 90, y: 28 }
        const shoulderR: Vec2 = { x: 110, y: 28 }
        const armAngleR = lerp(82, 4, p)
        const armAngleL = lerp(98, 176, p)
        const elbowR = pt(shoulderR, 14, armAngleR)
        const handR = pt(elbowR, 13, armAngleR - 10)
        const elbowL = pt(shoulderL, 14, armAngleL)
        const handL = pt(elbowL, 13, armAngleL + 10)
        return {
          head: { x: 100, y: 17 },
          neck: { x: 100, y: 25 },
          shoulder: shoulderL,
          shoulder2: shoulderR,
          elbow: elbowL,
          elbow2: elbowR,
          hand: handL,
          hand2: handR,
          hip,
          knee: { x: 94, y: 67 },
          ankle: { x: 93, y: 84 },
          knee2: { x: 106, y: 67 },
          ankle2: { x: 107, y: 84 },
          gearPos: handL,
          gearPos2: handR,
        }
      },
    }
  }

  // 11. WIDE-GRIP BARBELL UPRIGHT ROW (Front View)
  if (id === 'barbell-upright-row') {
    return {
      dur: 2.5,
      tempoLabel: 'Elbows High',
      view: 'front',
      prop: 'floor',
      gear: 'barbell-front',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.44, 0.14)
        const shoulderL: Vec2 = { x: 90, y: 28 }
        const shoulderR: Vec2 = { x: 110, y: 28 }
        const barY = lerp(52, 32, p)
        const handL: Vec2 = { x: 88, y: barY }
        const handR: Vec2 = { x: 112, y: barY }
        const elbowL = solveIK(shoulderL, handL, 15, 15, 1)
        const elbowR = solveIK(shoulderR, handR, 15, 15, -1)
        return {
          head: { x: 100, y: 17 },
          neck: { x: 100, y: 25 },
          shoulder: shoulderL,
          shoulder2: shoulderR,
          elbow: elbowL,
          elbow2: elbowR,
          hand: handL,
          hand2: handR,
          hip: { x: 100, y: 50 },
          knee: { x: 94, y: 67 },
          ankle: { x: 93, y: 84 },
          knee2: { x: 106, y: 67 },
          ankle2: { x: 107, y: 84 },
          gearPos: handL,
          gearPos2: handR,
        }
      },
    }
  }

  // 12. BARBELL SKULLCRUSHERS
  if (id === 'barbell-skullcrushers') {
    return {
      dur: 2.8,
      tempoLabel: 'Elbows Locked',
      view: 'side',
      prop: 'flat-bench',
      gear: 'barbell-side',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.56, 0.1)
        const shoulder: Vec2 = { x: 84, y: 58 }
        const elbow: Vec2 = { x: 78, y: 40 }
        const forearmAngle = lerp(-86, -182, p)
        const hand = pt(elbow, 17, forearmAngle)
        return {
          head: { x: 66, y: 55 },
          neck: { x: 75, y: 58 },
          shoulder,
          elbow,
          hand,
          hip: { x: 122, y: 58 },
          knee: { x: 146, y: 60 },
          ankle: { x: 148, y: 84 },
          gearPos: hand,
        }
      },
    }
  }

  // 13. OVERHEAD TRICEP EXTENSION (DB & KB)
  if (
    id === 'overhead-db-tricep-extension' ||
    id === 'overhead-kb-tricep-extension'
  ) {
    const isKB = exercise.equipment === 'bowflex-840'
    return {
      dur: 2.6,
      tempoLabel: 'Deep Stretch',
      view: 'side',
      prop: 'floor',
      gear: isKB ? 'kettlebell' : 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.56, 0.1)
        const shoulder: Vec2 = { x: 100, y: 35 }
        const elbow: Vec2 = { x: 101, y: 22 }
        const forearmAngle = lerp(-88, -210, p)
        const hand = pt(elbow, 11, forearmAngle)
        return {
          head: { x: 103, y: 25 },
          neck: { x: 100, y: 31 },
          shoulder,
          elbow,
          hand,
          hip: { x: 100, y: 53 },
          knee: { x: 100, y: 69 },
          ankle: { x: 100, y: 84 },
          gearPos: hand,
        }
      },
    }
  }

  // 14. DUMBBELL BULGARIAN SPLIT SQUAT (Suitcase Hold, Rear Foot on Bench)
  if (id === 'db-bulgarian-split-squat') {
    return {
      dur: 3.2,
      tempoLabel: 'Suitcase · L + R',
      view: 'side',
      prop: 'rear-bench',
      gear: 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        // p=0 tall top, p=1 deep split squat
        const p = phaseWave(t, 0.62, 0.1)
        const frontAnkle: Vec2 = { x: 120, y: 84 }
        const rearAnkle: Vec2 = { x: 64, y: 63 }
        const hip: Vec2 = { x: lerp(96, 98, p), y: lerp(46, 61, p) }
        const shoulder: Vec2 = { x: hip.x + lerp(2, 5, p), y: hip.y - 21 }
        const frontKnee = solveIK(hip, frontAnkle, 21, 21, -1)
        const rearKnee = solveIK(hip, rearAnkle, 20, 20, -1)
        // Suitcase hold: arm hangs straight down from shoulder!
        const elbow: Vec2 = { x: shoulder.x, y: shoulder.y + 13 }
        const hand: Vec2 = { x: shoulder.x, y: shoulder.y + 26 }
        return {
          head: { x: shoulder.x + 2, y: shoulder.y - 9 },
          neck: { x: shoulder.x + 1, y: shoulder.y - 2 },
          shoulder,
          elbow,
          hand,
          hip,
          knee: frontKnee,
          ankle: frontAnkle,
          knee2: rearKnee,
          ankle2: rearAnkle,
          gearPos: hand,
        }
      },
    }
  }

  // 15. SQUATS (Heels-Elevated DB Suitcase 3s Down, Goblet, Front, Bodyweight)
  if (
    id === 'heels-elevated-db-squat' ||
    id === 'db-goblet-squat' ||
    id === 'barbell-front-squat' ||
    id === 'bodyweight-squats'
  ) {
    const isHeelsElev = id === 'heels-elevated-db-squat'
    const isFrontOrGoblet = id === 'db-goblet-squat' || id === 'barbell-front-squat'
    const isBW = id === 'bodyweight-squats'
    return {
      dur: isHeelsElev ? 3.8 : 2.8,
      tempoLabel: isHeelsElev ? '3s Down · Suitcase' : 'Full Depth',
      view: 'side',
      prop: isHeelsElev ? 'heel-wedge' : 'floor',
      gear: isBW ? 'none' : id === 'barbell-front-squat' ? 'barbell-side' : 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, isHeelsElev ? 0.68 : 0.56, 0.08)
        const ankle: Vec2 = { x: 102, y: isHeelsElev ? 81 : 84 }
        const hip: Vec2 = { x: lerp(99, 86, p), y: lerp(47, 65, p) }
        const shoulder: Vec2 = { x: hip.x + lerp(1, 7, p), y: hip.y - 21 }
        const knee = solveIK(hip, ankle, 20, 20, -1)
        let elbow: Vec2
        let hand: Vec2
        if (isFrontOrGoblet) {
          hand = { x: shoulder.x + 8, y: shoulder.y + 4 }
          elbow = solveIK(shoulder, hand, 12, 12, 1)
        } else if (isBW) {
          hand = { x: shoulder.x + lerp(6, 22, p), y: shoulder.y + lerp(22, 4, p) }
          elbow = solveIK(shoulder, hand, 13, 13, 1)
        } else {
          // Suitcase hold straight down at sides
          elbow = { x: shoulder.x, y: shoulder.y + 13 }
          hand = { x: shoulder.x, y: shoulder.y + 25 }
        }
        return {
          head: { x: shoulder.x + 2, y: shoulder.y - 9 },
          neck: { x: shoulder.x + 1, y: shoulder.y - 2 },
          shoulder,
          elbow,
          hand,
          hip,
          knee,
          ankle,
          gearPos: isBW ? undefined : hand,
        }
      },
    }
  }

  // 16. KETTLEBELL SWINGS (Crisp Hip Snap!)
  if (id === 'kettlebell-swings') {
    return {
      dur: 1.65,
      tempoLabel: 'Hip Snap · Float',
      view: 'side',
      prop: 'floor',
      gear: 'kettlebell',
      accent: isCoreAccent,
      poseAt: (t) => {
        // p=0 hinged back, p=1 tall lockout with bell at chest height
        const p = phaseWave(t, 0.42, 0.06)
        const ankle: Vec2 = { x: 94, y: 84 }
        const hip: Vec2 = { x: lerp(79, 95, p), y: lerp(51, 47, p) }
        const knee = solveIK(hip, ankle, 20, 20, -1)
        const torsoAngle = lerp(-42, -90, p)
        const shoulder = pt(hip, 21, torsoAngle)
        const armAngle = lerp(115, 2, p)
        const elbow = pt(shoulder, 13, armAngle)
        const hand = pt(elbow, 13, armAngle)
        return {
          head: pt(shoulder, 9, torsoAngle + 6),
          neck: pt(shoulder, 3, torsoAngle),
          shoulder,
          elbow,
          hand,
          hip,
          knee,
          ankle,
          gearPos: pt(hand, 4, armAngle),
        }
      },
    }
  }

  // 17. RDLs (Barbell B-Stance Kickstand, Barbell RDL, DB RDL)
  if (id === 'barbell-b-stance-rdl' || id === 'barbell-rdl' || id === 'db-rdl') {
    const isBStance = id === 'barbell-b-stance-rdl'
    const isBarbell = exercise.equipment === 'bowflex-2080'
    return {
      dur: 3.1,
      tempoLabel: isBStance ? 'Kickstand · L + R' : 'Slow Hinge',
      view: 'side',
      prop: 'floor',
      gear: isBarbell ? 'barbell-side' : 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        // p=0 upright top, p=1 hinged mid-shin
        const p = phaseWave(t, 0.6, 0.1)
        const leadAnkle: Vec2 = { x: 102, y: 84 }
        const rearAnkle: Vec2 = { x: 84, y: 83 }
        const hip: Vec2 = { x: lerp(99, 80, p), y: lerp(47, 50, p) }
        const leadKnee = solveIK(hip, leadAnkle, 20, 20, -1)
        const rearKnee = isBStance ? solveIK(hip, rearAnkle, 20, 20, -1) : undefined
        const torsoAngle = lerp(-90, -16, p)
        const shoulder = pt(hip, 22, torsoAngle)
        const elbow: Vec2 = { x: shoulder.x, y: shoulder.y + 13 }
        const hand: Vec2 = { x: shoulder.x, y: shoulder.y + 26 }
        return {
          head: pt(shoulder, 9, torsoAngle + 4),
          neck: pt(shoulder, 3, torsoAngle),
          shoulder,
          elbow,
          hand,
          hip,
          knee: leadKnee,
          ankle: leadAnkle,
          knee2: rearKnee,
          ankle2: isBStance ? rearAnkle : undefined,
          gearPos: hand,
        }
      },
    }
  }

  // 18. GLUTE BRIDGES
  if (id === 'glute-bridges') {
    return {
      dur: 2.6,
      tempoLabel: '1s Top Squeeze',
      view: 'side',
      prop: 'floor',
      gear: 'none',
      accent: '#64D2FF',
      poseAt: (t) => {
        const p = phaseWave(t, 0.42, 0.2)
        const shoulder: Vec2 = { x: 76, y: 81 }
        const ankle: Vec2 = { x: 138, y: 83 }
        const hip: Vec2 = { x: 104, y: lerp(81, 61, p) }
        const knee = solveIK(hip, ankle, 20, 20, -1)
        return {
          head: { x: 63, y: 80 },
          neck: { x: 71, y: 81 },
          shoulder,
          elbow: { x: 88, y: 83 },
          hand: { x: 102, y: 83 },
          hip,
          knee,
          ankle,
        }
      },
    }
  }

  // 19. HANGING KNEE RAISES
  if (id === 'hanging-knee-raises') {
    return {
      dur: 2.6,
      tempoLabel: 'Curl Pelvis · No Swing',
      view: 'side',
      prop: 'pullup-bar',
      gear: 'none',
      accent: '#64D2FF',
      poseAt: (t) => {
        const p = phaseWave(t, 0.44, 0.14)
        const hand: Vec2 = { x: 98, y: 14 }
        const elbow: Vec2 = { x: 98, y: 25 }
        const shoulder: Vec2 = { x: 98, y: 36 }
        const hip: Vec2 = { x: lerp(98, 102, p), y: lerp(57, 55, p) }
        const thighAngle = lerp(88, -14, p)
        const knee = pt(hip, 16, thighAngle)
        const shinAngle = lerp(92, 98, p)
        const ankle = pt(knee, 14, shinAngle)
        return {
          head: { x: 100, y: 29 },
          neck: { x: 98, y: 34 },
          shoulder,
          elbow,
          hand,
          hip,
          knee,
          ankle,
        }
      },
    }
  }

  // 20. FOREARM PLANK
  if (id === 'forearm-plank') {
    return {
      dur: 2.8,
      tempoLabel: 'Brace Core · Hold',
      view: 'side',
      prop: 'floor',
      gear: 'none',
      accent: '#64D2FF',
      poseAt: (t) => {
        const p = easeInOut(Math.abs(Math.sin(Math.PI * t)))
        return {
          head: { x: 64, y: 63 },
          neck: { x: 73, y: 67 },
          shoulder: { x: 78, y: 68 },
          elbow: { x: 77, y: 82 },
          hand: { x: 64, y: 82 },
          hip: { x: 108, y: 71 - p * 1.2 },
          knee: { x: 128, y: 77 },
          ankle: { x: 146, y: 82 },
          corePulse: 4 + p * 5,
        }
      },
    }
  }

  // 21. DEAD BUGS (Alternating Opposite Arm + Leg!)
  if (id === 'dead-bugs') {
    return {
      dur: 3.4,
      tempoLabel: 'Alternating · Low Back Flat',
      view: 'side',
      prop: 'floor',
      gear: 'none',
      accent: '#64D2FF',
      poseAt: (t) => {
        // First half extends side 1, second half extends side 2
        const p1 = t < 0.5 ? phaseWave(t * 2, 0.5, 0.12) : 0
        const p2 = t >= 0.5 ? phaseWave((t - 0.5) * 2, 0.5, 0.12) : 0
        const shoulder: Vec2 = { x: 82, y: 80 }
        const hip: Vec2 = { x: 112, y: 80 }

        // Arm 1 + Leg 1 (opposite pair: front arm + back leg)
        const arm1Ang = lerp(-90, -168, p1)
        const elbow1 = pt(shoulder, 12, arm1Ang)
        const hand1 = pt(elbow1, 12, arm1Ang)

        const arm2Ang = lerp(-90, -168, p2)
        const elbow2 = pt(shoulder, 12, arm2Ang)
        const hand2 = pt(elbow2, 12, arm2Ang)

        const knee1 = pt(hip, 16, lerp(-88, -12, p2))
        const ankle1 = pt(knee1, 15, lerp(0, -10, p2))

        const knee2 = pt(hip, 16, lerp(-88, -12, p1))
        const ankle2 = pt(knee2, 15, lerp(0, -10, p1))

        return {
          head: { x: 69, y: 79 },
          neck: { x: 77, y: 80 },
          shoulder,
          shoulder2: shoulder,
          elbow: elbow1,
          hand: hand1,
          elbow2,
          hand2,
          hip,
          knee: knee1,
          ankle: ankle1,
          knee2,
          ankle2,
        }
      },
    }
  }

  // 22. HOLLOW BODY HOLD (Default fallback)
  return {
    dur: 2.8,
    tempoLabel: 'Press Low Back · Hold',
    view: 'side',
    prop: 'floor',
    gear: 'none',
    accent: '#64D2FF',
    poseAt: (t) => {
      const p = easeInOut(Math.abs(Math.sin(Math.PI * t)))
      const shoulder: Vec2 = { x: 82, y: 73 - p * 1.2 }
      const hip: Vec2 = { x: 106, y: 81 }
      return {
        head: { x: 71, y: 66 - p * 1.2 },
        neck: { x: 77, y: 70 - p * 1.2 },
        shoulder,
        elbow: { x: 68, y: 61 - p * 1.2 },
        hand: { x: 56, y: 55 - p * 1.2 },
        hip,
        knee: { x: 126, y: 75 - p * 1.2 },
        ankle: { x: 145, y: 68 - p * 1.5 },
        corePulse: 4 + p * 5,
      }
    },
  }
}

const SAMPLES = 18

function fmt(n: number): string {
  return n.toFixed(1)
}

interface AnimatedSegProps {
  points: { a: Vec2; b: Vec2 }[]
  dur: number
  stroke: string
  strokeWidth: number
  opacity?: number
}

function AnimatedLimb({ points, dur, stroke, strokeWidth, opacity = 1 }: AnimatedSegProps) {
  const x1Vals = points.map((p) => fmt(p.a.x)).join(';')
  const y1Vals = points.map((p) => fmt(p.a.y)).join(';')
  const x2Vals = points.map((p) => fmt(p.b.x)).join(';')
  const y2Vals = points.map((p) => fmt(p.b.y)).join(';')
  const first = points[0]
  return (
    <line
      x1={first.a.x}
      y1={first.a.y}
      x2={first.b.x}
      y2={first.b.y}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      opacity={opacity}
    >
      <animate attributeName="x1" values={x1Vals} dur={`${dur}s`} repeatCount="indefinite" />
      <animate attributeName="y1" values={y1Vals} dur={`${dur}s`} repeatCount="indefinite" />
      <animate attributeName="x2" values={x2Vals} dur={`${dur}s`} repeatCount="indefinite" />
      <animate attributeName="y2" values={y2Vals} dur={`${dur}s`} repeatCount="indefinite" />
    </line>
  )
}

function AnimatedDot({
  centers,
  r,
  dur,
  fill,
  stroke,
  strokeWidth,
  opacity = 1,
}: {
  centers: Vec2[]
  r: number
  dur: number
  fill: string
  stroke?: string
  strokeWidth?: number
  opacity?: number
}) {
  const cxVals = centers.map((c) => fmt(c.x)).join(';')
  const cyVals = centers.map((c) => fmt(c.y)).join(';')
  const first = centers[0]
  return (
    <circle
      cx={first.x}
      cy={first.y}
      r={r}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      opacity={opacity}
    >
      <animate attributeName="cx" values={cxVals} dur={`${dur}s`} repeatCount="indefinite" />
      <animate attributeName="cy" values={cyVals} dur={`${dur}s`} repeatCount="indefinite" />
    </circle>
  )
}

interface ExerciseAnimationProps {
  exercise: ExerciseDefinition
  compact?: boolean
}

export function ExerciseAnimation({ exercise, compact = false }: ExerciseAnimationProps) {
  const videoSrc = EXERCISE_VIDEO_DEMOS[exercise.id]
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [videoFailed, setVideoFailed] = useState(false)
  const [videoPaused, setVideoPaused] = useState(false)

  const { spec, frames } = useMemo(() => {
    const built = buildSpec(exercise)
    const sampled: LimbPose[] = []
    for (let i = 0; i <= SAMPLES; i += 1) {
      sampled.push(built.poseAt(i / SAMPLES))
    }
    return { spec: built, frames: sampled }
  }, [exercise])

  if (videoSrc && !videoFailed) {
    const togglePlayback = () => {
      const el = videoRef.current
      if (!el) return
      if (el.paused) {
        void el.play()
        setVideoPaused(false)
      } else {
        el.pause()
        setVideoPaused(true)
      }
    }

    return (
      <div
        className={`relative overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#111113] ${
          compact ? 'h-[118px]' : 'aspect-video w-full'
        }`}
      >
        <video
          ref={videoRef}
          src={videoSrc}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          onError={() => setVideoFailed(true)}
          onClick={togglePlayback}
          className="h-full w-full cursor-pointer object-cover object-center"
        />

        {/* Subtle bottom gradient for clean iOS chip readability */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/60 to-transparent" />

        <span className="pointer-events-none absolute top-2 right-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur-md">
          {spec.tempoLabel}
        </span>

        <button
          type="button"
          onClick={togglePlayback}
          aria-label={videoPaused ? 'Play form video' : 'Pause form video'}
          className="absolute bottom-2 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white/90 backdrop-blur-md transition active:scale-95"
        >
          {videoPaused ? (
            <Play className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Pause className="h-3.5 w-3.5 fill-current" />
          )}
        </button>
      </div>
    )
  }

  const accent = spec.accent ?? '#FF9F0A'
  const dur = spec.dur
  const hasSecondArm = Boolean(frames[0].elbow2 && frames[0].hand2)
  const hasSecondLeg = Boolean(frames[0].knee2 && frames[0].ankle2)
  const isFront = spec.view === 'front'

  return (
    <div
      className={`relative overflow-hidden rounded-[14px] border border-white/[0.06] bg-[#141416] ${
        compact ? 'h-[76px]' : 'h-[92px]'
      }`}
    >
      {/* Subtle Apple-style tempo chip */}
      <span className="pointer-events-none absolute top-2 right-2.5 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#8E8E93]">
        {spec.tempoLabel}
      </span>

      <svg
        viewBox="0 0 200 96"
        className="h-full w-full"
        role="img"
        aria-label={`${exercise.name} form guide animation`}
      >
        {/* Subtle Apparatus / Environment Props */}
        {(spec.prop === 'floor' ||
          spec.prop === 'flat-bench' ||
          spec.prop === 'incline-bench' ||
          spec.prop === 'rear-bench' ||
          spec.prop === 'heel-wedge') && (
          <line
            x1="28"
            y1="86"
            x2="172"
            y2="86"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        )}

        {spec.prop === 'flat-bench' && (
          <g stroke="rgba(255,255,255,0.22)" strokeWidth="3" strokeLinecap="round">
            <line x1="60" y1="63" x2="136" y2="63" />
            <line x1="72" y1="65" x2="72" y2="85" strokeWidth="2" />
            <line x1="124" y1="65" x2="124" y2="85" strokeWidth="2" />
          </g>
        )}

        {spec.prop === 'incline-bench' && (
          <g stroke="rgba(255,255,255,0.22)" strokeWidth="3" strokeLinecap="round">
            <line x1="72" y1="45" x2="112" y2="67" />
            <line x1="112" y1="67" x2="132" y2="67" />
            <line x1="86" y1="54" x2="86" y2="85" strokeWidth="2" />
            <line x1="122" y1="68" x2="122" y2="85" strokeWidth="2" />
          </g>
        )}

        {spec.prop === 'rear-bench' && (
          <g stroke="rgba(255,255,255,0.22)" strokeWidth="3" strokeLinecap="round">
            <line x1="42" y1="66" x2="72" y2="66" />
            <line x1="57" y1="67" x2="57" y2="85" strokeWidth="2" />
          </g>
        )}

        {spec.prop === 'heel-wedge' && (
          <polygon
            points="92,86 105,86 96,80"
            fill="rgba(255,255,255,0.22)"
          />
        )}

        {spec.prop === 'pullup-bar' && (
          <g stroke={accent} strokeOpacity="0.65" strokeWidth="3" strokeLinecap="round">
            <line x1="60" y1="12" x2="140" y2="12" />
            <line x1="68" y1="12" x2="68" y2="22" strokeWidth="2" strokeOpacity="0.3" />
            <line x1="132" y1="12" x2="132" y2="22" strokeWidth="2" strokeOpacity="0.3" />
          </g>
        )}

        {spec.prop === 'dip-bars' && (
          <g stroke={accent} strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round">
            <line x1="84" y1="49" x2="118" y2="49" />
            <line x1="88" y1="50" x2="88" y2="85" strokeWidth="2" strokeOpacity="0.28" />
            <line x1="114" y1="50" x2="114" y2="85" strokeWidth="2" strokeOpacity="0.28" />
          </g>
        )}

        {/* Isometric Core Bracing Ring (Plank / Hollow Hold) */}
        {frames[0].corePulse !== undefined && (
          <circle
            cx={frames[0].hip.x - 10}
            cy={frames[0].hip.y}
            r={frames[0].corePulse}
            fill="none"
            stroke={accent}
            strokeWidth="1.5"
            opacity="0.55"
          >
            <animate
              attributeName="r"
              values={frames.map((f) => fmt(f.corePulse ?? 5)).join(';')}
              dur={`${dur}s`}
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              values="0.65;0.18;0.65"
              dur={`${dur}s`}
              repeatCount="indefinite"
            />
          </circle>
        )}

        {/* Back / Secondary Leg (subtle depth shading on side view; full on front view) */}
        {hasSecondLeg && (
          <>
            <AnimatedLimb
              points={frames.map((f) => ({ a: f.hip, b: f.knee2! }))}
              dur={dur}
              stroke="#FFFFFF"
              strokeWidth={4.5}
              opacity={isFront ? 0.92 : 0.35}
            />
            <AnimatedLimb
              points={frames.map((f) => ({ a: f.knee2!, b: f.ankle2! }))}
              dur={dur}
              stroke="#FFFFFF"
              strokeWidth={4}
              opacity={isFront ? 0.92 : 0.35}
            />
          </>
        )}

        {/* Back / Secondary Arm */}
        {hasSecondArm && (
          <>
            <AnimatedLimb
              points={frames.map((f) => ({
                a: f.shoulder2 ?? f.shoulder,
                b: f.elbow2!,
              }))}
              dur={dur}
              stroke="#FFFFFF"
              strokeWidth={4}
              opacity={isFront ? 0.95 : 0.38}
            />
            <AnimatedLimb
              points={frames.map((f) => ({ a: f.elbow2!, b: f.hand2! }))}
              dur={dur}
              stroke="#FFFFFF"
              strokeWidth={3.6}
              opacity={isFront ? 0.95 : 0.38}
            />
          </>
        )}

        {/* Torso */}
        {isFront ? (
          <>
            {/* Shoulders bar + central spine */}
            <AnimatedLimb
              points={frames.map((f) => ({
                a: f.shoulder,
                b: f.shoulder2 ?? f.shoulder,
              }))}
              dur={dur}
              stroke="#FFFFFF"
              strokeWidth={5}
            />
            <AnimatedLimb
              points={frames.map((f) => ({ a: f.neck, b: f.hip }))}
              dur={dur}
              stroke="#FFFFFF"
              strokeWidth={6}
            />
          </>
        ) : (
          <AnimatedLimb
            points={frames.map((f) => ({ a: f.shoulder, b: f.hip }))}
            dur={dur}
            stroke="#FFFFFF"
            strokeWidth={6}
          />
        )}

        {/* Head */}
        <AnimatedDot
          centers={frames.map((f) => f.head)}
          r={5.5}
          dur={dur}
          fill="#FFFFFF"
        />

        {/* Primary Leg */}
        <AnimatedLimb
          points={frames.map((f) => ({ a: f.hip, b: f.knee }))}
          dur={dur}
          stroke="#FFFFFF"
          strokeWidth={4.8}
        />
        <AnimatedLimb
          points={frames.map((f) => ({ a: f.knee, b: f.ankle }))}
          dur={dur}
          stroke="#FFFFFF"
          strokeWidth={4.2}
        />

        {/* Subtle dark halo behind primary arm on side views so arm separates crisply from torso */}
        {!isFront && (
          <>
            <AnimatedLimb
              points={frames.map((f) => ({ a: f.shoulder, b: f.elbow }))}
              dur={dur}
              stroke="#141416"
              strokeWidth={6.4}
            />
            <AnimatedLimb
              points={frames.map((f) => ({ a: f.elbow, b: f.hand }))}
              dur={dur}
              stroke="#141416"
              strokeWidth={6}
            />
          </>
        )}

        {/* Primary Arm */}
        <AnimatedLimb
          points={frames.map((f) => ({ a: f.shoulder, b: f.elbow }))}
          dur={dur}
          stroke="#FFFFFF"
          strokeWidth={4.2}
        />
        <AnimatedLimb
          points={frames.map((f) => ({ a: f.elbow, b: f.hand }))}
          dur={dur}
          stroke="#FFFFFF"
          strokeWidth={3.8}
        />

        {/* Highlighted Bowflex Equipment Locked to Hands */}
        {spec.gear === 'db' && frames[0].gearPos && (
          <AnimatedDot
            centers={frames.map((f) => f.gearPos!)}
            r={4.2}
            dur={dur}
            fill={accent}
          />
        )}

        {spec.gear === 'barbell-side' && frames[0].gearPos && (
          <AnimatedDot
            centers={frames.map((f) => f.gearPos!)}
            r={6.2}
            dur={dur}
            fill="#141416"
            stroke={accent}
            strokeWidth={2.8}
          />
        )}

        {spec.gear === 'kettlebell' && frames[0].gearPos && (
          <AnimatedDot
            centers={frames.map((f) => f.gearPos!)}
            r={5.4}
            dur={dur}
            fill={accent}
          />
        )}

        {spec.gear === 'db-pair-front' && frames[0].gearPos && frames[0].gearPos2 && (
          <>
            <AnimatedDot
              centers={frames.map((f) => f.gearPos!)}
              r={4}
              dur={dur}
              fill={accent}
            />
            <AnimatedDot
              centers={frames.map((f) => f.gearPos2!)}
              r={4}
              dur={dur}
              fill={accent}
            />
          </>
        )}

        {spec.gear === 'barbell-front' && frames[0].gearPos && frames[0].gearPos2 && (
          <>
            <AnimatedLimb
              points={frames.map((f) => ({
                a: { x: f.gearPos!.x - 16, y: f.gearPos!.y },
                b: { x: f.gearPos2!.x + 16, y: f.gearPos2!.y },
              }))}
              dur={dur}
              stroke={accent}
              strokeWidth={3.2}
            />
            <AnimatedDot
              centers={frames.map((f) => ({
                x: f.gearPos!.x - 16,
                y: f.gearPos!.y,
              }))}
              r={3.5}
              dur={dur}
              fill={accent}
            />
            <AnimatedDot
              centers={frames.map((f) => ({
                x: f.gearPos2!.x + 16,
                y: f.gearPos2!.y,
              }))}
              r={3.5}
              dur={dur}
              fill={accent}
            />
          </>
        )}
      </svg>
    </div>
  )
}

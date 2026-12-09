import { Maximize2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getDemoPosterUrl,
  getDemoVideoUrl,
  hasDemoVideo,
} from '../data/demoVideos'
import { getDefaultAnimationPresetId } from '../data/exercises'
import type { ExerciseDefinition } from '../types'
import { FormLightboxModal, type PlaybackSpeed } from './FormLightboxModal'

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
  prop?:
    | 'flat-bench'
    | 'incline-bench-left'
    | 'incline-bench-right'
    | 'rear-bench'
    | 'pullup-bar'
    | 'dip-bars'
    | 'floor'
    | 'heel-wedge'
  gear?: 'db' | 'db-pair-front' | 'barbell-side' | 'barbell-front' | 'kettlebell' | 'none'
  accent?: string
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

function easeInOut(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 0.5 - 0.5 * Math.cos(Math.PI * c)
}

function phaseWave(t: number, downFrac = 0.55, holdFrac = 0.1): number {
  const upStart = downFrac + holdFrac
  if (t < downFrac) return easeInOut(t / downFrac)
  if (t < upStart) return 1
  return 1 - easeInOut((t - upStart) / Math.max(0.05, 1 - upStart))
}

/** 2-bone IK solver keeping feet/hands pinned cleanly to floor, bench, or bar */
function solveIK(
  root: Vec2,
  target: Vec2,
  l1: number,
  l2: number,
  bendSign: 1 | -1,
): Vec2 {
  const dx = target.x - root.x
  const dy = target.y - root.y
  const rawDist = Math.hypot(dx, dy)
  const dist = Math.min(l1 + l2 - 0.05, Math.max(Math.abs(l1 - l2) + 0.05, rawDist))
  const baseAngle = Math.atan2(dy, dx)
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
  const clamped = Math.max(-1, Math.min(1, cosA))
  const offsetAngle = Math.acos(clamped) * bendSign
  return {
    x: root.x + Math.cos(baseAngle + offsetAngle) * l1,
    y: root.y + Math.sin(baseAngle + offsetAngle) * l1,
  }
}

const NEW_EXERCISE_SVG_FALLBACKS: Record<string, string> = {
  'barbell-hip-thrust': 'glute-bridges',
  'db-reverse-lunges': 'db-bulgarian-split-squat',
  'db-calf-raises': 'bodyweight-squats',
  'kb-sumo-squat': 'db-goblet-squat',
  'incline-db-chest-flyes': 'incline-db-bench-press',
  'db-pullover': 'barbell-skullcrushers',
  'incline-db-bicep-curls': 'two-arm-db-bicep-curls',
  'db-arnold-press': 'db-shoulder-press',
  'barbell-shrugs': 'barbell-upright-row',
  'hanging-leg-raises': 'hanging-knee-raises',
  'kb-russian-twists': 'dead-bugs',
  'side-plank': 'forearm-plank',
  'mountain-climbers': 'forearm-plank',
}

const NEW_EXERCISE_TEMPO_LABELS: Record<string, string> = {
  'barbell-hip-thrust': '1s Peak Squeeze',
  'db-reverse-lunges': 'Step Back · L + R',
  'db-calf-raises': 'Full Stretch · 1s Top',
  'kb-sumo-squat': 'Wide Stance · Deep',
  'incline-db-chest-flyes': '30° Wide Arc',
  'db-pullover': 'Slow Lat Arc',
  'incline-db-bicep-curls': '45° Full Stretch',
  'db-arnold-press': 'Rotate & Lockout',
  'barbell-shrugs': '1s Top Pause',
  'hanging-leg-raises': 'Straight Legs · No Swing',
  'kb-russian-twists': '45° Rib Rotation',
  'side-plank': 'Stack Hips · L + R',
  'mountain-climbers': 'High Plank · Brisk',
}

function buildExerciseAnimationSpec(exercise: ExerciseDefinition): AnimationSpec {
  const rawId = exercise.isCustom
    ? (exercise.animationPresetId ??
      getDefaultAnimationPresetId(exercise.category, exercise.equipment))
    : exercise.id
  const id = NEW_EXERCISE_SVG_FALLBACKS[rawId] ?? rawId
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
        // p=0 straight locked out top, p=1 controlled touch at mid-chest
        const p = phaseWave(t, 0.58, 0.08)
        const shoulder: Vec2 = { x: 84, y: 58 }
        const hip: Vec2 = { x: 122, y: 58 }
        const knee: Vec2 = { x: 145, y: 60 }
        const ankle: Vec2 = { x: 147, y: 84 }
        // Upper arm lowers from -90° straight up down to +28° (45° tuck slightly below bench)
        const upperArmAngle = lerp(-89, 24, p)
        const elbow = pt(shoulder, 15, upperArmAngle)
        // Forearm stays nearly vertical above elbow throughout the press!
        const hand = pt(elbow, 15, lerp(-91, -94, p))
        return {
          head: { x: 66, y: 55 },
          neck: { x: 76, y: 58 },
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
      prop: 'incline-bench-left',
      gear: 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.58, 0.08)
        const shoulder: Vec2 = { x: 86, y: 47 }
        const hip: Vec2 = { x: 118, y: 64 }
        const knee: Vec2 = { x: 142, y: 65 }
        const ankle: Vec2 = { x: 144, y: 84 }
        // Press straight up vertically; elbows drop slightly below torso plane at bottom for full pec stretch
        const upperArmAngle = lerp(-87, 46, p)
        const elbow = pt(shoulder, 14, upperArmAngle)
        const hand = pt(elbow, 14, lerp(-92, -92, p))
        return {
          head: { x: 73, y: 38 },
          neck: { x: 80, y: 44 },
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
        // p=0 shoulder rack right in front of collarbone, p=1 straight vertical overhead lockout cleanly above head
        const p = phaseWave(t, 0.42, 0.14)
        const ankle: Vec2 = { x: 100, y: 84 }
        const knee: Vec2 = { x: 100, y: 69 }
        const hip: Vec2 = { x: 100, y: 55 }
        const shoulder: Vec2 = { x: 100, y: 39 }
        // Straight vertical bar path past chin -> locked out overhead over mid-foot!
        const hand: Vec2 = { x: lerp(107.5, 100, p), y: lerp(35, 16, p) }
        // Exact straight-arm reach at lockout (dist=23 -> l1=11.6, l2=11.6); elbow stays cleanly under bar
        const elbow = solveIK(shoulder, hand, 11.6, 11.6, 1)
        return {
          head: { x: lerp(98.5, 102, p), y: 31 },
          neck: { x: 100, y: 36 },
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
        // p=0 straight hanging arms below knees, p=1 elbows driven UP & BACK past spine, bar to lower ribs!
        const p = phaseWave(t, 0.42, 0.16)
        const ankle: Vec2 = { x: 96, y: 84 }
        const hip: Vec2 = { x: 82, y: 51 }
        const knee = solveIK(hip, ankle, 18.5, 18.5, -1)
        // Strict 45° flat spine facing right
        const shoulder = pt(hip, 24, -34)
        const head = pt(shoulder, 9, -28)
        // Arm FK: starts hanging 100% straight vertically down (90°), drives elbow clearly UP & BACK above spine (192°)!
        const upperArmAngle = lerp(90, 192, p)
        const elbow = pt(shoulder, 14, upperArmAngle)
        // Forearm stays nearly vertical (90° -> 82°) so bar pulls straight up to lower ribs!
        const forearmAngle = lerp(90, 82, p)
        const hand = pt(elbow, 14, forearmAngle)
        return {
          head,
          neck: pt(shoulder, 3, -32),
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
      prop: 'incline-bench-right',
      gear: 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        // Facing right-up, chest resting cleanly on 35° incline pad, feet braced left!
        const p = phaseWave(t, 0.42, 0.16)
        const hip: Vec2 = { x: 89, y: 60 }
        const shoulder: Vec2 = { x: 112, y: 44 }
        const knee: Vec2 = { x: 75, y: 72 }
        const ankle: Vec2 = { x: 60, y: 84 }
        // START: arm hangs 100% straight vertically down in front of the bench pad!
        // PEAK: elbow drives cleanly UP & BACK above the back while forearm stays vertical pulling DB to hip/ribs!
        const upperArmAngle = lerp(90, 192, p)
        const elbow = pt(shoulder, 14, upperArmAngle)
        const forearmAngle = lerp(90, 82, p)
        const hand = pt(elbow, 14, forearmAngle)
        return {
          head: { x: 121, y: 36 },
          neck: { x: 115, y: 42 },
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
        // p=0 straight-arm dead hang, p=1 chin clearing bar with elbows pulled cleanly down & out
        const p = phaseWave(t, 0.44, 0.14)
        const barY = 14
        const handL: Vec2 = { x: 82, y: barY }
        const handR: Vec2 = { x: 118, y: barY }
        const shoulderY = lerp(43, 24, p)
        const shoulderL: Vec2 = { x: 91, y: shoulderY }
        const shoulderR: Vec2 = { x: 109, y: shoulderY }
        // Exact straight-arm reach at dead hang: hypot(9, 29) = 30.36 -> l1=15.2, l2=15.2!
        const elbowL = solveIK(shoulderL, handL, 15.2, 15.2, -1)
        const elbowR = solveIK(shoulderR, handR, 15.2, 15.2, 1)
        const hipY = shoulderY + 21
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
          knee: { x: 95, y: hipY + 13 },
          ankle: { x: 96, y: Math.min(86, hipY + 24) },
          knee2: { x: 105, y: hipY + 13 },
          ankle2: { x: 104, y: Math.min(86, hipY + 24) },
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
        // p=0 straight locked-out arms on parallel bars, p=1 controlled 90° elbow dip
        const p = phaseWave(t, 0.56, 0.1)
        const hand: Vec2 = { x: 100, y: 49 }
        // Straight locked out arm distance = 25 -> l1=12.5, l2=12.5
        const shoulder: Vec2 = { x: lerp(100, 107, p), y: lerp(24, 38, p) }
        const elbow = solveIK(shoulder, hand, 12.5, 12.5, 1)
        const hip: Vec2 = { x: lerp(99, 97, p), y: shoulder.y + 21 }
        return {
          head: { x: shoulder.x + 2, y: shoulder.y - 9 },
          neck: { x: shoulder.x + 1, y: shoulder.y - 2 },
          shoulder,
          elbow,
          hand,
          hip,
          knee: { x: hip.x + 1, y: hip.y + 14 },
          ankle: { x: hip.x - 9, y: Math.min(84, hip.y + 21) },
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
        const bodyAngle = lerp(-158, -173, p)
        const knee = pt(ankle, 25, bodyAngle)
        const hip = pt(knee, 24, bodyAngle)
        const shoulder = pt(hip, 25, bodyAngle)
        const head = pt(shoulder, 10, bodyAngle - 3)
        // Exact straight-arm distance at top (~28) -> l1=14, l2=14
        const elbow = solveIK(shoulder, hand, 14.2, 14.2, -1)
        return {
          head,
          neck: pt(shoulder, 3, bodyAngle),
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
        const p = phaseWave(t, 0.42, 0.14)
        const ankle: Vec2 = { x: 96, y: 84 }
        const knee: Vec2 = { x: 96, y: 66 }
        const hip: Vec2 = { x: 96, y: 48 }
        const shoulder: Vec2 = { x: 96, y: 28 }
        const elbow: Vec2 = { x: 97, y: 43 }
        const forearmAngle = lerp(88, -58, p)
        const hand = pt(elbow, 14, forearmAngle)
        return {
          head: { x: 97, y: 18 },
          neck: { x: 96, y: 25 },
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

  // 10. BILATERAL DB LATERAL RAISES (Front View)
  if (id === 'db-lateral-raises') {
    return {
      dur: 2.8,
      tempoLabel: 'Both Arms · Slow Down',
      view: 'front',
      prop: 'floor',
      gear: 'db-pair-front',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.4, 0.14)
        const hip: Vec2 = { x: 100, y: 49 }
        const shoulderL: Vec2 = { x: 90, y: 28 }
        const shoulderR: Vec2 = { x: 110, y: 28 }
        const armAngleR = lerp(84, 2, p)
        const armAngleL = lerp(96, 178, p)
        const elbowR = pt(shoulderR, 14, armAngleR)
        const handR = pt(elbowR, 13, armAngleR - 6)
        const elbowL = pt(shoulderL, 14, armAngleL)
        const handL = pt(elbowL, 13, armAngleL + 6)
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
          knee: { x: 94, y: 66 },
          ankle: { x: 94, y: 84 },
          knee2: { x: 106, y: 66 },
          ankle2: { x: 106, y: 84 },
          gearPos: handL,
          gearPos2: handR,
        }
      },
    }
  }

  // 10b. CHEST-SUPPORTED INCLINE DB REAR DELT FLYES (Side View — Long-Lever Sweep)
  if (id === 'db-rear-delt-flyes') {
    return {
      dur: 2.8,
      tempoLabel: 'Incline · Wide Sweep',
      view: 'side',
      prop: 'incline-bench-right',
      gear: 'db',
      accent: isCoreAccent,
      poseAt: (t) => {
        const p = phaseWave(t, 0.42, 0.14)
        const hip: Vec2 = { x: 89, y: 60 }
        const shoulder: Vec2 = { x: 112, y: 44 }
        const knee: Vec2 = { x: 75, y: 72 }
        const ankle: Vec2 = { x: 60, y: 84 }
        // Long softly-bent arm sweeps from hanging straight down (90°) wide & up to rear-delt plane (196°)!
        const upperArmAngle = lerp(90, 198, p)
        const elbow = pt(shoulder, 14, upperArmAngle)
        const forearmAngle = lerp(92, 184, p)
        const hand = pt(elbow, 13.5, forearmAngle)
        return {
          head: { x: 121, y: 36 },
          neck: { x: 115, y: 42 },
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
        // START: straight arms hanging vertically holding bar at thighs (y=55, dist=27 -> l1=13.6, l2=13.6)
        // PEAK: bar pulled to upper chest (y=35) with elbows flared high above the bar!
        const barY = lerp(55, 35, p)
        const handL: Vec2 = { x: 89, y: barY }
        const handR: Vec2 = { x: 111, y: barY }
        const elbowL = solveIK(shoulderL, handL, 13.6, 13.6, 1)
        const elbowR = solveIK(shoulderR, handR, 13.6, 13.6, -1)
        return {
          head: { x: 100, y: 17 },
          neck: { x: 100, y: 25 },
          shoulder: shoulderL,
          shoulder2: shoulderR,
          elbow: elbowL,
          elbow2: elbowR,
          hand: handL,
          hand2: handR,
          hip: { x: 100, y: 49 },
          knee: { x: 94, y: 66 },
          ankle: { x: 94, y: 84 },
          knee2: { x: 106, y: 66 },
          ankle2: { x: 106, y: 84 },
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
        const shoulder: Vec2 = { x: 86, y: 58 }
        const elbow = pt(shoulder, 16, -104) // Slight back-tilt locks tension on triceps!
        const forearmAngle = lerp(-96, -198, p)
        const hand = pt(elbow, 16, forearmAngle)
        return {
          head: { x: 68, y: 55 },
          neck: { x: 77, y: 58 },
          shoulder,
          elbow,
          hand,
          hip: { x: 122, y: 58 },
          knee: { x: 145, y: 60 },
          ankle: { x: 147, y: 84 },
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
        const shoulder: Vec2 = { x: 100, y: 40 }
        const elbow: Vec2 = { x: 99, y: 27 }
        const forearmAngle = lerp(-90, -214, p)
        const hand = pt(elbow, 11, forearmAngle)
        return {
          head: { x: 103.5, y: 31 },
          neck: { x: 101, y: 36 },
          shoulder,
          elbow,
          hand,
          hip: { x: 100, y: 56 },
          knee: { x: 100, y: 70 },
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
        // p=0 tall upright split stance (front leg straight!), p=1 deep parallel split squat (rear knee drops!)
        const p = phaseWave(t, 0.62, 0.1)
        const frontAnkle: Vec2 = { x: 114, y: 84 }
        const rearAnkle: Vec2 = { x: 64, y: 64 }
        const hip: Vec2 = { x: lerp(96, 97, p), y: lerp(48, 63, p) }
        const shoulder: Vec2 = { x: hip.x + lerp(1, 4, p), y: hip.y - 20 }
        // Exact limb length so front leg is straight at START (hypot(18,36)=40.2 -> l1=20.2, l2=20.2)
        const frontKnee = solveIK(hip, frontAnkle, 20.2, 20.2, -1)
        const rearKnee = solveIK(hip, rearAnkle, 19.5, 19.5, -1)
        // Suitcase hold straight down at sides
        const elbow: Vec2 = { x: shoulder.x, y: shoulder.y + 12 }
        const hand: Vec2 = { x: shoulder.x, y: shoulder.y + 24 }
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
        const ankleY = isHeelsElev ? 81 : 84
        const ankle: Vec2 = { x: 102, y: ankleY }
        // Exact straight standing leg at START: dist(hip, ankle) = 36 -> l1=18, l2=18!
        const hipStartY = ankleY - 35.8
        const hipBottomY = ankleY - 17
        const hip: Vec2 = { x: lerp(101, 84, p), y: lerp(hipStartY, hipBottomY, p) }
        const torsoAngle = lerp(-90, isHeelsElev || isFrontOrGoblet ? -72 : -66, p)
        const shoulder = pt(hip, 20, torsoAngle)
        const knee = solveIK(hip, ankle, 18, 18, -1)

        let elbow: Vec2
        let hand: Vec2
        if (id === 'barbell-front-squat') {
          // High front-rack elbows pointing forward; barbell resting cleanly on front delts!
          elbow = pt(shoulder, 11, lerp(14, 4, p))
          hand = pt(elbow, 9.5, lerp(-148, -158, p))
        } else if (id === 'db-goblet-squat') {
          // Elbows tucked down; DB cupped snugly tight in front of upper chest/collarbone
          elbow = pt(shoulder, 11, lerp(68, 48, p))
          hand = pt(elbow, 9.5, lerp(-68, -78, p))
        } else if (isBW) {
          // Straight arms hang down at standing START, reach straight forward at squat bottom!
          const armAng = lerp(88, 2, p)
          elbow = pt(shoulder, 12, armAng)
          hand = pt(elbow, 12, armAng)
        } else {
          // Suitcase hold straight down at sides (trap-bar posture)
          elbow = { x: shoulder.x, y: shoulder.y + 12 }
          hand = { x: shoulder.x, y: shoulder.y + 24 }
        }
        return {
          head: pt(shoulder, 9, torsoAngle + 4),
          neck: pt(shoulder, 3, torsoAngle),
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

  // 16. KETTLEBELL SWINGS (Crisp Hip Hinge -> Tall Lockout Float!)
  if (id === 'kettlebell-swings') {
    return {
      dur: 1.7,
      tempoLabel: 'Hip Snap · Float',
      view: 'side',
      prop: 'floor',
      gear: 'kettlebell',
      accent: isCoreAccent,
      poseAt: (t) => {
        // p=0 athletic hip hinge with KB cleanly between knees, p=1 tall locked-out swing at chest height!
        const p = phaseWave(t, 0.42, 0.08)
        const ankle: Vec2 = { x: 98, y: 84 }
        const hip: Vec2 = { x: lerp(79, 98, p), y: lerp(53, 48.2, p) }
        // Exact straight locked legs at top: dist(hip, ankle) = 35.8 -> l1=18, l2=18!
        const knee = solveIK(hip, ankle, 18, 18, -1)
        const torsoAngle = lerp(-34, -90, p)
        const shoulder = pt(hip, 21, torsoAngle)
        // Straight arms sweep from pointing cleanly down-between-knees (100°) up to horizontal chest height (-2°)!
        const armAngle = lerp(100, -2, p)
        const elbow = pt(shoulder, 12.5, armAngle)
        const hand = pt(elbow, 12.5, armAngle)
        return {
          head: pt(shoulder, 9, torsoAngle + 6),
          neck: pt(shoulder, 3, torsoAngle),
          shoulder,
          elbow,
          hand,
          hip,
          knee,
          ankle,
          gearPos: pt(hand, 4.5, armAngle),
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
        // p=0 tall upright standing (straight lead leg!), p=1 hips pushed back, flat spine, bar skims lead shin!
        const p = phaseWave(t, 0.6, 0.1)
        const leadAnkle: Vec2 = { x: 102, y: 84 }
        const rearAnkle: Vec2 = { x: 86, y: 83 }
        const hip: Vec2 = { x: lerp(101, 79, p), y: lerp(48.2, 52, p) }
        // Exact straight lead leg at START (dist=35.8 -> l1=18, l2=18), soft ~15° bend at PEAK!
        const leadKnee = solveIK(hip, leadAnkle, 18, 18, -1)
        const rearKnee = isBStance
          ? solveIK(hip, rearAnkle, 19.2, 19.2, -1)
          : undefined
        const torsoAngle = lerp(-90, -18, p)
        const shoulder = pt(hip, 22, torsoAngle)
        // Arms hang straight vertically down so bar skims tightly along front thigh/shin!
        const elbow: Vec2 = { x: shoulder.x, y: shoulder.y + 12.5 }
        const hand: Vec2 = { x: shoulder.x, y: shoulder.y + 25 }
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
        const shoulder: Vec2 = { x: 74, y: 81 }
        const ankle: Vec2 = { x: 136, y: 83 }
        const hip: Vec2 = { x: 104, y: lerp(81, 66, p) }
        const knee = solveIK(hip, ankle, 19, 19, -1)
        return {
          head: { x: 61, y: 80 },
          neck: { x: 69, y: 81 },
          shoulder,
          elbow: { x: 87, y: 83 },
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
        const hand: Vec2 = { x: 96, y: 14 }
        const elbow: Vec2 = { x: 96, y: 25 }
        const shoulder: Vec2 = { x: 96, y: 36 }
        const hip: Vec2 = { x: lerp(96, 100, p), y: lerp(57, 55, p) }
        const thighAngle = lerp(90, -14, p)
        const knee = pt(hip, 16, thighAngle)
        const shinAngle = lerp(90, 98, p)
        const ankle = pt(knee, 14, shinAngle)
        return {
          head: { x: 103, y: 31 },
          neck: { x: 98, y: 35 },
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

  // 21. DEAD BUGS (Alternating Opposite Arm + Leg)
  if (id === 'dead-bugs') {
    return {
      dur: 3.4,
      tempoLabel: 'Alternating · Low Back Flat',
      view: 'side',
      prop: 'floor',
      gear: 'none',
      accent: '#64D2FF',
      poseAt: (t) => {
        const p1 = t < 0.5 ? phaseWave(t * 2, 0.5, 0.12) : 0
        const p2 = t >= 0.5 ? phaseWave((t - 0.5) * 2, 0.5, 0.12) : 0
        const shoulder: Vec2 = { x: 84, y: 80 }
        const hip: Vec2 = { x: 112, y: 80 }

        const arm1Ang = lerp(-90, -142, p1)
        const elbow1 = pt(shoulder, 12, arm1Ang)
        const hand1 = pt(elbow1, 12, arm1Ang)

        const arm2Ang = lerp(-90, -142, p2)
        const elbow2 = pt(shoulder, 12, arm2Ang)
        const hand2 = pt(elbow2, 12, arm2Ang)

        const knee1 = pt(hip, 16, lerp(-88, -12, p2))
        const ankle1 = pt(knee1, 15, lerp(0, -10, p2))

        const knee2 = pt(hip, 16, lerp(-88, -12, p1))
        const ankle2 = pt(knee2, 15, lerp(0, -10, p1))

        return {
          head: { x: 70, y: 80 },
          neck: { x: 78, y: 80 },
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

  // 22. HOLLOW BODY HOLD
  return {
    dur: 2.8,
    tempoLabel: 'Press Low Back · Hold',
    view: 'side',
    prop: 'floor',
    gear: 'none',
    accent: '#64D2FF',
    poseAt: (t) => {
      const p = easeInOut(Math.abs(Math.sin(Math.PI * t)))
      const shoulder: Vec2 = { x: 82, y: 74 - p * 1.2 }
      const hip: Vec2 = { x: 106, y: 80 }
      return {
        head: { x: 72, y: 70 - p * 1.2 },
        neck: { x: 77, y: 72 - p * 1.2 },
        shoulder,
        elbow: { x: 72, y: 60 - p * 1.2 },
        hand: { x: 61, y: 50 - p * 1.2 },
        hip,
        knee: { x: 126, y: 74 - p * 1.2 },
        ankle: { x: 145, y: 67 - p * 1.5 },
        corePulse: 3.5 + p * 3.5,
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
  expandable?: boolean
  liveCoach?: boolean
  mediaHeightClass?: string
}

export function ExerciseAnimation({
  exercise,
  compact = false,
  expandable = true,
  liveCoach = false,
  mediaHeightClass,
}: ExerciseAnimationProps) {
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null)
  const [lightboxRate, setLightboxRate] = useState<PlaybackSpeed | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const showVideo = hasDemoVideo(exercise) && failedVideoId !== exercise.id
  const videoSrc = showVideo ? getDemoVideoUrl(exercise.id) : null
  const posterSrc = showVideo ? getDemoPosterUrl(exercise.id) : undefined

  const { spec, frames } = useMemo(() => {
    const built = buildExerciseAnimationSpec(exercise)
    const rawId = exercise.isCustom
      ? (exercise.animationPresetId ??
        getDefaultAnimationPresetId(exercise.category, exercise.equipment))
      : exercise.id
    const customTempo = NEW_EXERCISE_TEMPO_LABELS[rawId]
    const resolvedSpec = customTempo ? { ...built, tempoLabel: customTempo } : built
    const sampled: LimbPose[] = []
    for (let i = 0; i <= SAMPLES; i += 1) {
      sampled.push(resolvedSpec.poseAt(i / SAMPLES))
    }
    return { spec: resolvedSpec, frames: sampled }
  }, [exercise])

  useEffect(() => {
    const el = videoRef.current
    if (!el || !videoSrc) return
    el.muted = true
    const playPromise = el.play()
    if (playPromise) {
      playPromise.catch(() => {
        // Autoplay may wait for gesture in low-power mode; poster remains visible.
      })
    }
  }, [videoSrc])

  if (videoSrc) {
    const stageClass = liveCoach
      ? 'aspect-video rounded-[16px] border border-white/[0.08] bg-[#111113]'
      : compact
        ? `${mediaHeightClass ?? 'h-[144px]'} rounded-[14px] border border-white/[0.06] bg-[#111113]`
        : 'aspect-video rounded-[14px] border border-white/[0.06] bg-[#111113]'

    return (
      <>
        <div className={`group relative w-full overflow-hidden ${stageClass}`}>
          <video
            key={exercise.id}
            ref={videoRef}
            src={videoSrc}
            poster={posterSrc}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            aria-label={`${exercise.name} form guide video`}
            onError={() => setFailedVideoId(exercise.id)}
            className={`pointer-events-none h-full w-full ${
              compact && !liveCoach ? 'object-contain' : 'object-cover'
            }`}
          />

          {expandable && (
            <button
              type="button"
              onClick={() => setLightboxRate(1)}
              aria-label={`Open ${exercise.name} full-screen form guide`}
              className="absolute inset-0 z-10 cursor-pointer bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF9F0A]"
            />
          )}

          <span className="pointer-events-none absolute top-2 right-2.5 z-10 rounded-full border border-white/[0.08] bg-black/50 px-2 py-0.5 text-[10px] font-medium text-white/80 backdrop-blur-md">
            {spec.tempoLabel}
          </span>

          {expandable && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setLightboxRate(0.5)
              }}
              aria-label={`Inspect ${exercise.name} in 0.5x slow motion`}
              className="absolute right-2.5 bottom-2 z-20 inline-flex h-8 items-center gap-1 rounded-full border border-white/[0.12] bg-black/60 px-2.5 text-[11px] font-semibold text-white/95 tabular-nums backdrop-blur-md transition hover:bg-black/75 active:scale-95"
            >
              <Maximize2 className="h-3 w-3 text-[#FF9F0A]" />
              <span>0.5×</span>
            </button>
          )}
        </div>

        {expandable && lightboxRate !== null && (
          <FormLightboxModal
            exercise={exercise}
            tempoLabel={spec.tempoLabel}
            initialRate={lightboxRate}
            onClose={() => setLightboxRate(null)}
          />
        )}
      </>
    )
  }

  const accent = spec.accent ?? '#FF9F0A'
  const dur = spec.dur
  const hasSecondArm = Boolean(frames[0].elbow2 && frames[0].hand2)
  const hasSecondLeg = Boolean(frames[0].knee2 && frames[0].ankle2)
  const isFront = spec.view === 'front'

  return (
    <>
      <div
        className={`relative overflow-hidden bg-[#141416] ${
          liveCoach
            ? 'aspect-video rounded-[16px] border border-white/[0.08]'
            : `rounded-[14px] border border-white/[0.06] ${compact ? 'h-[76px]' : 'h-[92px]'}`
        }`}
      >
        {expandable && (
          <button
            type="button"
            onClick={() => setLightboxRate(1)}
            aria-label={`Open ${exercise.name} full-screen form guide`}
            className="absolute inset-0 z-10 cursor-pointer bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF9F0A]"
          />
        )}

        <span className="pointer-events-none absolute top-2 right-2.5 z-10 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#8E8E93]">
          {spec.tempoLabel}
        </span>

        {expandable && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setLightboxRate(1)
            }}
            aria-label={`Inspect ${exercise.name} cues and notes`}
            className="absolute right-2.5 bottom-2 z-20 inline-flex h-8 items-center gap-1 rounded-full border border-white/[0.12] bg-black/55 px-2.5 text-[10px] font-semibold text-white/90 backdrop-blur-md transition hover:bg-black/75 active:scale-95"
          >
            <Maximize2 className="h-3 w-3 text-[#FF9F0A]" />
            <span>Cues</span>
          </button>
        )}

      <svg
        viewBox="0 0 200 96"
        className="h-full w-full"
        role="img"
        aria-label={`${exercise.name} form guide animation`}
      >
        {(spec.prop === 'floor' ||
          spec.prop === 'flat-bench' ||
          spec.prop === 'incline-bench-left' ||
          spec.prop === 'incline-bench-right' ||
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
            <line x1="62" y1="63" x2="136" y2="63" />
            <line x1="74" y1="65" x2="74" y2="85" strokeWidth="2" />
            <line x1="124" y1="65" x2="124" y2="85" strokeWidth="2" />
          </g>
        )}

        {spec.prop === 'incline-bench-left' && (
          <g stroke="rgba(255,255,255,0.22)" strokeWidth="3" strokeLinecap="round">
            <line x1="74" y1="47" x2="112" y2="67" />
            <line x1="112" y1="67" x2="132" y2="67" />
            <line x1="88" y1="56" x2="88" y2="85" strokeWidth="2" />
            <line x1="122" y1="68" x2="122" y2="85" strokeWidth="2" />
          </g>
        )}

        {spec.prop === 'incline-bench-right' && (
          <g stroke="rgba(255,255,255,0.22)" strokeWidth="3" strokeLinecap="round">
            <line x1="76" y1="67" x2="88" y2="67" />
            <line x1="88" y1="67" x2="115" y2="49" />
            <line x1="84" y1="68" x2="84" y2="85" strokeWidth="2" />
            <line x1="106" y1="56" x2="106" y2="85" strokeWidth="2" />
          </g>
        )}

        {spec.prop === 'rear-bench' && (
          <g stroke="rgba(255,255,255,0.22)" strokeWidth="3" strokeLinecap="round">
            <line x1="42" y1="67" x2="72" y2="67" />
            <line x1="57" y1="68" x2="57" y2="85" strokeWidth="2" />
          </g>
        )}

        {spec.prop === 'heel-wedge' && (
          <polygon points="94,86 107,86 98,80" fill="rgba(255,255,255,0.22)" />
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
            <line x1="84" y1="50" x2="118" y2="50" />
            <line x1="88" y1="51" x2="88" y2="85" strokeWidth="2" strokeOpacity="0.28" />
            <line x1="114" y1="51" x2="114" y2="85" strokeWidth="2" strokeOpacity="0.28" />
          </g>
        )}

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

        {isFront ? (
          <>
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

        <AnimatedDot
          centers={frames.map((f) => f.head)}
          r={5.3}
          dur={dur}
          fill="#FFFFFF"
        />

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
            r={6}
            dur={dur}
            fill="#141416"
            stroke={accent}
            strokeWidth={2.6}
          />
        )}

        {spec.gear === 'kettlebell' && frames[0].gearPos && (
          <AnimatedDot
            centers={frames.map((f) => f.gearPos!)}
            r={5.2}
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

      {expandable && lightboxRate !== null && (
        <FormLightboxModal
          exercise={exercise}
          tempoLabel={spec.tempoLabel}
          initialRate={lightboxRate}
          onClose={() => setLightboxRate(null)}
        />
      )}
    </>
  )
}

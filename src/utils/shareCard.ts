import { formatDialWeight, isBowflexEquipment } from '../data/bowflex'
import { formatDuration, formatWeekdayShortDate } from '../data/schedule'
import type { ExerciseDefinition, SessionFeel, WorkoutSession } from '../types'
import {
  computeExerciseVolume,
  resolveExerciseForSummary,
  type ExerciseProgressInsight,
  type StreakStats,
} from './overload'

export interface ShareWorkoutCardParams {
  session: WorkoutSession
  insights: readonly ExerciseProgressInsight[]
  streakStats: StreakStats
  customExercises?: readonly ExerciseDefinition[]
}

const CARD_W = 1080
const CARD_H = 1350
const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", system-ui, sans-serif'
const FONT_ROUNDED =
  '"SF Pro Rounded", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif'

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let trimmed = text
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1)
  }
  return `${trimmed}…`
}

interface PillSpec {
  label: string
  bg: string
  fg: string
  border?: string
}

function drawPillRow(
  ctx: CanvasRenderingContext2D,
  pills: PillSpec[],
  centerX: number,
  y: number,
  fontSize: number,
  height: number,
) {
  ctx.font = `600 ${fontSize}px ${FONT_SANS}`
  const padX = 24
  const gap = 14

  const measured = pills.map((pill) => ({
    ...pill,
    width: Math.ceil(ctx.measureText(pill.label).width) + padX * 2,
  }))
  const totalWidth =
    measured.reduce((sum, p) => sum + p.width, 0) +
    gap * Math.max(0, measured.length - 1)

  let cursorX = centerX - totalWidth / 2
  for (const pill of measured) {
    drawRoundedRect(ctx, cursorX, y, pill.width, height, height / 2)
    ctx.fillStyle = pill.bg
    ctx.fill()
    if (pill.border) {
      ctx.strokeStyle = pill.border
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
    ctx.fillStyle = pill.fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(pill.label, cursorX + pill.width / 2, y + height / 2 + 1)
    cursorX += pill.width + gap
  }
}

function getFeelPill(feel: SessionFeel): PillSpec {
  if (feel === 'easy') {
    return {
      label: 'Feel · Easy',
      bg: 'rgba(48, 209, 88, 0.16)',
      fg: '#30D158',
      border: 'rgba(48, 209, 88, 0.35)',
    }
  }
  if (feel === 'hard') {
    return {
      label: 'Feel · Grinder',
      bg: 'rgba(255, 159, 10, 0.16)',
      fg: '#FF9F0A',
      border: 'rgba(255, 159, 10, 0.35)',
    }
  }
  return {
    label: 'Feel · Solid',
    bg: 'rgba(100, 210, 255, 0.16)',
    fg: '#64D2FF',
    border: 'rgba(100, 210, 255, 0.32)',
  }
}

function getSessionBadgeMeta(session: WorkoutSession): {
  label: string
  accent: string
  glowRgba: string
} {
  if (session.sessionKind === 'core') {
    return {
      label: 'CORE WORKOUT',
      accent: '#FF9F0A',
      glowRgba: 'rgba(255, 159, 10, 0.24)',
    }
  }
  if (session.sessionKind === 'bonus-bike') {
    return {
      label: 'BONUS · BIKE',
      accent: '#30D158',
      glowRgba: 'rgba(48, 209, 88, 0.22)',
    }
  }
  if (session.sessionKind === 'bonus-parent') {
    return {
      label: 'BONUS · PARENT MODE',
      accent: '#64D2FF',
      glowRgba: 'rgba(100, 210, 255, 0.22)',
    }
  }
  if (session.sessionKind === 'rest') {
    return {
      label: 'RECOVERY DAY',
      accent: '#8E8E93',
      glowRgba: 'rgba(142, 142, 147, 0.18)',
    }
  }
  return {
    label: 'BONUS WORKOUT',
    accent: '#64D2FF',
    glowRgba: 'rgba(100, 210, 255, 0.22)',
  }
}

function renderWorkoutCardCanvas(params: ShareWorkoutCardParams): HTMLCanvasElement {
  const { session, insights, streakStats, customExercises = [] } = params
  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context')
  }

  const badge = getSessionBadgeMeta(session)
  const ringAccent =
    session.sessionKind === 'core'
      ? '#30D158'
      : session.sessionKind === 'rest'
        ? '#8E8E93'
        : badge.accent

  // 1. Sleek OLED Dark Card Gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_H)
  bgGrad.addColorStop(0, '#000000')
  bgGrad.addColorStop(0.55, '#0B0B0D')
  bgGrad.addColorStop(1, '#141416')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  // 2. Ambient Top Glow (Apple Fitness+ orange/green energy)
  const topGlow = ctx.createRadialGradient(
    CARD_W / 2,
    185,
    20,
    CARD_W / 2,
    185,
    560,
  )
  topGlow.addColorStop(0, badge.glowRgba)
  topGlow.addColorStop(0.55, 'rgba(48, 209, 88, 0.06)')
  topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = topGlow
  ctx.fillRect(0, 0, CARD_W, 740)

  const bottomGlow = ctx.createRadialGradient(
    CARD_W * 0.85,
    CARD_H * 0.92,
    10,
    CARD_W * 0.85,
    CARD_H * 0.92,
    420,
  )
  bottomGlow.addColorStop(0, 'rgba(48, 209, 88, 0.11)')
  bottomGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = bottomGlow
  ctx.fillRect(0, CARD_H - 500, CARD_W, 500)

  // Outer hairline frame
  drawRoundedRect(ctx, 28, 28, CARD_W - 56, CARD_H - 56, 44)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.lineWidth = 2
  ctx.stroke()

  // 3. Top Header Bar (10-MIN IRON Wordmark + Date)
  const padX = 72
  ctx.fillStyle = '#FF9F0A'
  drawRoundedRect(ctx, padX, 74, 14, 34, 7)
  ctx.fill()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `800 30px ${FONT_SANS}`
  ctx.fillText('10-MIN IRON', padX + 28, 92)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#8E8E93'
  ctx.font = `600 25px ${FONT_SANS}`
  ctx.fillText(formatWeekdayShortDate(session.dateKey), CARD_W - padX, 92)

  // 4. Completion Badge Ring + Checkmark
  const ringCx = CARD_W / 2
  const ringCy = 228
  const ringR = 58

  // Outer track ring
  ctx.beginPath()
  ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
  ctx.lineWidth = 11
  ctx.stroke()

  // Glowing active completion ring
  ctx.save()
  ctx.shadowColor = ringAccent
  ctx.shadowBlur = 24
  ctx.beginPath()
  ctx.arc(ringCx, ringCy, ringR, -Math.PI / 2, Math.PI * 1.5)
  ctx.strokeStyle = ringAccent
  ctx.lineWidth = 11
  ctx.lineCap = 'round'
  ctx.stroke()
  ctx.restore()

  // Inner subtle tint circle
  ctx.beginPath()
  ctx.arc(ringCx, ringCy, ringR - 11, 0, Math.PI * 2)
  ctx.fillStyle =
    session.sessionKind === 'core'
      ? 'rgba(48, 209, 88, 0.14)'
      : session.sessionKind === 'rest'
        ? 'rgba(142, 142, 147, 0.14)'
        : 'rgba(100, 210, 255, 0.14)'
  ctx.fill()

  // Crisp checkmark stroke
  ctx.beginPath()
  ctx.moveTo(ringCx - 22, ringCy + 2)
  ctx.lineTo(ringCx - 6, ringCy + 18)
  ctx.lineTo(ringCx + 24, ringCy - 14)
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = 8.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()

  // 5. Session Kind Label + Title
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = badge.accent
  ctx.font = `700 22px ${FONT_SANS}`
  ctx.fillText(badge.label, CARD_W / 2, 326)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 54px ${FONT_SANS}`
  const safeTitle = fitText(ctx, session.title, CARD_W - padX * 2)
  ctx.fillText(safeTitle, CARD_W / 2, 386)

  // 6. Meta Pills (Duration · Streak · Core Week · Feel)
  const metaPills: PillSpec[] = []
  if (session.durationSeconds > 0) {
    metaPills.push({
      label: formatDuration(session.durationSeconds),
      bg: '#1C1C1E',
      fg: '#FFFFFF',
      border: 'rgba(255,255,255,0.1)',
    })
  }
  if (streakStats.weeklyStreak > 0) {
    metaPills.push({
      label: `${streakStats.weeklyStreak}w Streak`,
      bg: 'rgba(255, 159, 10, 0.16)',
      fg: '#FF9F0A',
      border: 'rgba(255, 159, 10, 0.35)',
    })
  }
  metaPills.push({
    label: `${streakStats.currentWeek.coreCount}/${streakStats.currentWeek.coreTarget} Core${
      streakStats.currentWeek.wonWeek ? ' · Won' : ''
    }`,
    bg: streakStats.currentWeek.wonWeek
      ? 'rgba(48, 209, 88, 0.16)'
      : '#1C1C1E',
    fg: streakStats.currentWeek.wonWeek ? '#30D158' : '#EBEBF5',
    border: streakStats.currentWeek.wonWeek
      ? 'rgba(48, 209, 88, 0.35)'
      : 'rgba(255,255,255,0.1)',
  })
  if (session.feel) {
    metaPills.push(getFeelPill(session.feel))
  }

  drawPillRow(ctx, metaPills, CARD_W / 2, 434, 22, 46)

  // 7. Compute Summary KPIs
  let totalTonnage = 0
  let totalSets = 0
  let totalReps = 0
  for (const ex of session.exercises) {
    if (ex.totalValue <= 0) continue
    const def = resolveExerciseForSummary(ex, customExercises)
    totalTonnage += computeExerciseVolume(def, ex)
    totalSets += ex.sets.length > 0 ? ex.sets.length : 1
    if (def.trackingUnit === 'reps') {
      totalReps += ex.totalValue
    }
  }

  const prCount = insights.reduce((acc, ins) => acc + (ins.prBadges?.length ?? 0), 0)
  const levelUpCount = insights.filter(
    (ins) => ins.type === 'level-up' || ins.type === 'max-dial',
  ).length

  const kpis: { label: string; value: string; accent: string }[] = [
    totalTonnage > 0
      ? {
          label: 'TONNAGE MOVED',
          value: `${totalTonnage.toLocaleString()} lbs`,
          accent: '#FF9F0A',
        }
      : totalReps > 0
        ? {
            label: 'TOTAL REPS',
            value: `${totalReps.toLocaleString()}`,
            accent: '#64D2FF',
          }
        : {
            label: 'DURATION',
            value:
              session.durationSeconds > 0
                ? formatDuration(session.durationSeconds)
                : 'Rest',
            accent: '#30D158',
          },
    {
      label: 'WORKING SETS',
      value: totalSets > 0 ? `${totalSets}` : '—',
      accent: '#FFFFFF',
    },
    prCount > 0
      ? {
          label: 'NEW RECORDS',
          value: `${prCount} ${prCount === 1 ? 'PR' : 'PRs'}`,
          accent: '#FF9F0A',
        }
      : levelUpCount > 0
        ? {
            label: 'LEVEL-UPS',
            value: `${levelUpCount} Unlocked`,
            accent: '#30D158',
          }
        : {
            label: 'WEEKS WON',
            value: `${streakStats.totalWeeksWon}`,
            accent: '#30D158',
          },
  ]

  const kpiY = 516
  const kpiH = 124
  const kpiGap = 18
  const kpiW = (CARD_W - padX * 2 - kpiGap * 2) / 3

  kpis.forEach((kpi, idx) => {
    const x = padX + idx * (kpiW + kpiGap)
    drawRoundedRect(ctx, x, kpiY, kpiW, kpiH, 24)
    ctx.fillStyle = '#1C1C1E'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#8E8E93'
    ctx.font = `700 17px ${FONT_SANS}`
    ctx.fillText(kpi.label, x + 24, kpiY + 24)

    ctx.fillStyle = kpi.accent
    ctx.font = `700 38px ${FONT_ROUNDED}`
    ctx.fillText(fitText(ctx, kpi.value, kpiW - 44), x + 24, kpiY + 56)
  })

  // 8. Exercise Cards Section
  const insightMap = new Map(insights.map((ins) => [ins.exerciseId, ins]))
  const allNonEmptyExercises = session.exercises.filter((ex) => ex.totalValue > 0)
  const visibleExercises = allNonEmptyExercises.slice(0, 4)
  const hiddenExerciseCount = Math.max(0, allNonEmptyExercises.length - visibleExercises.length)

  const cardsTopY = 674
  const extraFooterReserve = hiddenExerciseCount > 0 ? 34 : 0
  const cardsBottomLimit = (session.notes ? 1164 : 1226) - extraFooterReserve
  const availH = cardsBottomLimit - cardsTopY

  if (visibleExercises.length > 0) {
    const gap = visibleExercises.length >= 4 ? 12 : 18
    const maxCardH = visibleExercises.length <= 2 ? 196 : 156
    const cardH = Math.min(
      maxCardH,
      Math.floor((availH - gap * (visibleExercises.length - 1)) / visibleExercises.length),
    )
    const compact = cardH < 138

    visibleExercises.forEach((ex, index) => {
      const def = resolveExerciseForSummary(ex, customExercises)
      const insight = insightMap.get(ex.exerciseId)
      const isSec = def.trackingUnit === 'seconds'
      const usesBowflex = isBowflexEquipment(def.equipment)
      const y = cardsTopY + index * (cardH + gap)
      const w = CARD_W - padX * 2

      drawRoundedRect(ctx, padX, y, w, cardH, compact ? 22 : 26)
      ctx.fillStyle = '#1C1C1E'
      ctx.fill()
      ctx.strokeStyle =
        insight?.type === 'level-up' || insight?.type === 'max-dial'
          ? 'rgba(48, 209, 88, 0.35)'
          : insight?.isNewPR
            ? 'rgba(255, 159, 10, 0.35)'
            : 'rgba(255, 255, 255, 0.08)'
      ctx.lineWidth = 1.8
      ctx.stroke()

      // Left column: Exercise name + weight + sets
      const leftX = padX + 26
      const rightReserve = 320
      const maxNameW = w - 52 - rightReserve

      const weightText = usesBowflex
        ? formatDialWeight(def, ex.weight)
        : 'Bodyweight'
      const setUnit = isSec ? 's' : def.perLegSet ? ' reps/leg' : ' reps'
      const setsSummary =
        ex.sets.length > 1
          ? `${ex.sets.length} sets · ${ex.sets.join(', ')} (${ex.totalValue}${isSec ? 's' : def.perLegSet ? '/leg' : ''})`
          : `${ex.totalValue}${setUnit}`

      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = '#FFFFFF'
      ctx.font = `700 ${compact ? 26 : 31}px ${FONT_SANS}`
      ctx.fillText(fitText(ctx, def.name, maxNameW), leftX, y + (compact ? 14 : 24))

      ctx.fillStyle = usesBowflex ? '#FF9F0A' : '#64D2FF'
      ctx.font = `600 ${compact ? 20 : 23}px ${FONT_SANS}`
      ctx.fillText(fitText(ctx, weightText, maxNameW), leftX, y + (compact ? 47 : 66))

      ctx.fillStyle = '#AEAEB2'
      ctx.font = `500 ${compact ? 19 : 22}px ${FONT_SANS}`
      ctx.fillText(
        fitText(ctx, setsSummary, maxNameW + 40),
        leftX,
        y + (compact ? 75 : 102),
      )

      // Right column: Est. 1RM + Golden PR Pills + Level-Up badge (bounded inside cardH)
      const rightEdge = padX + w - 26
      let pillCursorY = y + (compact ? 14 : 24)
      const maxRightBottom = y + cardH - (compact ? 10 : 14)

      if (insight?.prBadges && insight.prBadges.length > 0) {
        const primaryPR = insight.prBadges[0]
        const ph = compact ? 30 : 38
        if (pillCursorY + ph <= maxRightBottom) {
          ctx.font = `700 ${compact ? 17 : 20}px ${FONT_SANS}`
          const prLabel =
            insight.prBadges.length > 1
              ? `${primaryPR} +${insight.prBadges.length - 1}`
              : primaryPR
          const pw = Math.ceil(ctx.measureText(prLabel).width) + (compact ? 26 : 34)
          drawRoundedRect(ctx, rightEdge - pw, pillCursorY, pw, ph, ph / 2)
          ctx.fillStyle = 'rgba(255, 159, 10, 0.2)'
          ctx.fill()
          ctx.strokeStyle = 'rgba(255, 159, 10, 0.55)'
          ctx.lineWidth = 1.5
          ctx.stroke()

          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = '#FFD60A'
          ctx.fillText(prLabel, rightEdge - pw / 2, pillCursorY + ph / 2 + 1)
          pillCursorY += ph + (compact ? 6 : 10)
        }
      }

      if (insight?.type === 'level-up' || insight?.type === 'max-dial') {
        const lh = compact ? 28 : 34
        if (pillCursorY + lh <= maxRightBottom) {
          const lvlLabel =
            insight.type === 'max-dial' ? 'MAX DIAL' : 'LEVEL UP ↑'
          ctx.font = `700 ${compact ? 16 : 19}px ${FONT_SANS}`
          const lw = Math.ceil(ctx.measureText(lvlLabel).width) + (compact ? 24 : 30)
          drawRoundedRect(ctx, rightEdge - lw, pillCursorY, lw, lh, lh / 2)
          ctx.fillStyle = 'rgba(48, 209, 88, 0.2)'
          ctx.fill()
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = '#30D158'
          ctx.fillText(lvlLabel, rightEdge - lw / 2, pillCursorY + lh / 2 + 1)
          pillCursorY += lh + (compact ? 6 : 10)
        }
      }

      const statH = compact ? 20 : 25
      if (pillCursorY + statH <= maxRightBottom + 2) {
        if (insight?.estimated1RM) {
          ctx.textAlign = 'right'
          ctx.textBaseline = 'top'
          ctx.fillStyle = '#30D158'
          ctx.font = `700 ${compact ? 19 : 23}px ${FONT_ROUNDED}`
          ctx.fillText(`Est. 1RM ${insight.estimated1RM} lbs`, rightEdge, pillCursorY)
        } else if (insight?.sessionVolume) {
          ctx.textAlign = 'right'
          ctx.textBaseline = 'top'
          ctx.fillStyle = '#EBEBF5'
          ctx.font = `600 ${compact ? 18 : 22}px ${FONT_ROUNDED}`
          ctx.fillText(
            `${insight.sessionVolume.toLocaleString()} lbs vol`,
            rightEdge,
            pillCursorY,
          )
        }
      }
    })

    if (hiddenExerciseCount > 0) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#8E8E93'
      ctx.font = `600 20px ${FONT_SANS}`
      ctx.fillText(
        `+${hiddenExerciseCount} more ${hiddenExerciseCount === 1 ? 'exercise' : 'exercises'} logged`,
        CARD_W / 2,
        cardsBottomLimit + 18,
      )
    }
  } else {
    // Fallback card for pure bike spin or rest day
    drawRoundedRect(ctx, padX, cardsTopY, CARD_W - padX * 2, 180, 26)
    ctx.fillStyle = '#1C1C1E'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `700 32px ${FONT_SANS}`
    ctx.fillText(
      session.sessionKind === 'rest'
        ? 'Intentional Recovery Logged'
        : 'Session Logged & Streak Protected',
      CARD_W / 2,
      cardsTopY + 72,
    )
    ctx.fillStyle = '#8E8E93'
    ctx.font = `500 23px ${FONT_SANS}`
    ctx.fillText(
      `${streakStats.totalWeeksWon} total Core ${streakStats.totalWeeksWon === 1 ? 'week' : 'weeks'} won · ${streakStats.totalBonusSessions} bonus sessions`,
      CARD_W / 2,
      cardsTopY + 120,
    )
  }

  // 9. Optional Session Note Quote
  if (session.notes) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#AEAEB2'
    ctx.font = `italic 500 23px ${FONT_SANS}`
    const quoted = fitText(ctx, `“${session.notes}”`, CARD_W - padX * 2 - 40)
    ctx.fillText(quoted, CARD_W / 2, 1208)
  }

  // 10. Footer Brand Hairline
  ctx.beginPath()
  ctx.moveTo(padX, 1252)
  ctx.lineTo(CARD_W - padX, 1252)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#636366'
  ctx.font = `700 20px ${FONT_SANS}`
  ctx.fillText('10-MIN IRON · BUILT FOR CONSISTENCY', padX, 1288)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#8E8E93'
  ctx.font = `600 20px ${FONT_SANS}`
  ctx.fillText(
    streakStats.weeklyStreak > 0
      ? `Active Streak: ${streakStats.weeklyStreak}w`
      : `${streakStats.totalWeeksWon} Core Weeks Won`,
    CARD_W - padX,
    1288,
  )

  return canvas
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)
      } else {
        reject(new Error('Failed to export workout card PNG'))
      }
    }, 'image/png')
  })
}

function triggerPngDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function shareWorkoutCard(
  params: ShareWorkoutCardParams,
): Promise<'shared' | 'downloaded'> {
  const canvas = renderWorkoutCardCanvas(params)
  const blob = await canvasToPngBlob(canvas)
  const fileName = `10-min-iron-${params.session.dateKey}.png`
  const file = new File([blob], fileName, { type: 'image/png' })

  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  if (
    nav &&
    typeof nav.share === 'function' &&
    typeof nav.canShare === 'function' &&
    nav.canShare({ files: [file] })
  ) {
    try {
      await nav.share({
        files: [file],
        title: `${params.session.title} · 10-Min Iron`,
      })
      return 'shared'
    } catch (err) {
      // If user intentionally cancelled native share sheet, don't force a download
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err
      }
      // Otherwise (e.g., NotAllowedError after async toBlob), fall back to PNG download
    }
  }

  triggerPngDownload(blob, fileName)
  return 'downloaded'
}

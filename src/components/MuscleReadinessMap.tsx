import { useState, type KeyboardEvent } from 'react'
import type { ExerciseCategory } from '../types'
import type {
  MuscleReadinessItem,
  MuscleReadinessStatus,
} from '../utils/overload'

interface MuscleReadinessMapProps {
  items: MuscleReadinessItem[]
}

const STATUS_META: Record<
  MuscleReadinessStatus,
  {
    fill: string
    dotClass: string
    badgeTextClass: string
    shortLabel: string
    label: string
  }
> = {
  'worked-today': {
    fill: '#FF9F0A',
    dotClass: 'bg-[#FF9F0A]',
    badgeTextClass: 'text-[#FF9F0A]',
    shortLabel: 'Today',
    label: 'Worked Today',
  },
  recovering: {
    fill: '#FF453A',
    dotClass: 'bg-[#FF453A]',
    badgeTextClass: 'text-[#FF453A]',
    shortLabel: '1d ago',
    label: 'Recovering',
  },
  fresh: {
    fill: '#30D158',
    dotClass: 'bg-[#30D158]',
    badgeTextClass: 'text-[#30D158]',
    shortLabel: 'Fresh',
    label: 'Fresh',
  },
  undertrained: {
    fill: '#3A3A3C',
    dotClass: 'bg-[#3A3A3C] ring-1 ring-[#64D2FF]/70',
    badgeTextClass: 'text-[#64D2FF]',
    shortLabel: 'Low',
    label: 'Under-trained',
  },
}

const CHIP_SHORT_LABELS: Record<ExerciseCategory, string> = {
  'upper-push': 'Push',
  'upper-pull': 'Pull',
  'arms-shoulders': 'Arms',
  'lower-quad': 'Quads',
  'lower-hinge': 'Hinge',
  core: 'Core',
}

function formatInspectorLine(item: MuscleReadinessItem): string {
  const setLabel = `${item.setsLast7Days} ${item.setsLast7Days === 1 ? 'set' : 'sets'}`
  const volSuffix =
    item.volumeLast7Days > 0
      ? ` · ${item.volumeLast7Days.toLocaleString()} lbs last 7d`
      : ' last 7d'

  if (item.status === 'worked-today') {
    return `${item.label} · Worked Today · ${setLabel}${volSuffix}`
  }
  if (item.status === 'recovering') {
    return `${item.label} · Recovering (1d ago) · ${setLabel}${volSuffix}`
  }
  if (item.status === 'fresh') {
    const daysText =
      item.daysSinceWorked !== null ? ` (${item.daysSinceWorked}d ago)` : ''
    return `${item.label} · Fresh${daysText} · ${setLabel}${volSuffix}`
  }
  if (item.daysSinceWorked !== null) {
    return `${item.label} · Under-trained this week (${item.daysSinceWorked}d ago)`
  }
  return `${item.label} · Under-trained this week`
}

function BaseBodySilhouette() {
  return (
    <g fill="#222226" stroke="rgba(255,255,255,0.09)" strokeWidth="1">
      {/* Head */}
      <ellipse cx="0" cy="21" rx="10.2" ry="12.2" />
      {/* Neck */}
      <path d="M -5.2 32.5 L 5.2 32.5 L 7 42.5 L -7 42.5 Z" />
      {/* Torso + Pelvis + Legs */}
      <path d="M -7 42 C -14 42.5, -22 43.5, -27 46.5 C -24 55, -23.5 66, -21 76 C -19 84, -17 90, -16.8 97 C -19.5 104, -21.5 111, -21.2 120 C -21 134, -19.5 148, -16.5 161 C -17.5 170, -17.5 180, -14.8 190 L -12.5 201 C -13.5 204, -11.5 206, -8.5 206 L -6 205.5 C -4.8 205, -4.8 202.5, -5.5 200 L -5.5 186 C -5 176, -5.2 168, -5.8 160 C -4.2 146, -3.5 133, -3.2 123 C -2 121.5, 2 121.5, 3.2 123 C 3.5 133, 4.2 146, 5.8 160 C 5.2 168, 5 176, 5.5 186 L 5.5 200 C 4.8 202.5, 4.8 205, 6 205.5 L 8.5 206 C 11.5 206, 13.5 204, 12.5 201 L 14.8 190 C 17.5 180, 17.5 170, 16.5 161 C 19.5 148, 21 134, 21.2 120 C 21.5 111, 19.5 104, 16.8 97 C 17 90, 19 84, 21 76 C 23.5 66, 24 55, 27 46.5 C 22 43.5, 14 42.5, 7 42 Z" />
      {/* Left Arm */}
      <path d="M -25.5 46 C -31.5 46.5, -35 51, -35.8 59 C -36.8 68, -37.5 77, -38.8 86 C -40.5 96, -42.5 106, -44 115 C -45 120, -43.5 124.5, -40.5 125 C -38 125.2, -36.8 122, -37 117.5 C -35 107, -32.8 97, -30.5 87 C -28 80, -26 71, -24 62 Z" />
      {/* Right Arm */}
      <path d="M 25.5 46 C 31.5 46.5, 35 51, 35.8 59 C 36.8 68, 37.5 77, 38.8 86 C 40.5 96, 42.5 106, 44 115 C 45 120, 43.5 124.5, 40.5 125 C 38 125.2, 36.8 122, 37 117.5 C 35 107, 32.8 97, 30.5 87 C 28 80, 26 71, 24 62 Z" />
    </g>
  )
}

export function MuscleReadinessMap({ items }: MuscleReadinessMapProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<ExerciseCategory | null>(null)

  const itemByCategory = new Map<ExerciseCategory, MuscleReadinessItem>(
    items.map((item) => [item.category, item]),
  )

  const toggleCategory = (category: ExerciseCategory) => {
    setSelectedCategory((prev) => (prev === category ? null : category))
  }

  const handleZoneKeyDown = (
    event: KeyboardEvent<SVGGElement>,
    category: ExerciseCategory,
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleCategory(category)
    }
  }

  const getZonePresentation = (category: ExerciseCategory) => {
    const item = itemByCategory.get(category)
    const status: MuscleReadinessStatus = item?.status ?? 'undertrained'
    const isSelected = selectedCategory === category
    const isDimmed = selectedCategory !== null && !isSelected

    const fill = STATUS_META[status].fill
    const fillOpacity = isDimmed
      ? 0.28
      : status === 'worked-today'
        ? 0.94
        : status === 'recovering'
          ? 0.9
          : status === 'fresh'
            ? 0.86
            : 0.72

    const stroke = isSelected
      ? '#FFFFFF'
      : status === 'undertrained'
        ? '#64D2FF'
        : 'rgba(255,255,255,0.22)'
    const strokeWidth = isSelected ? 1.5 : status === 'undertrained' ? 1.05 : 0.7
    const strokeOpacity = isDimmed
      ? 0.25
      : isSelected
        ? 0.95
        : status === 'undertrained'
          ? 0.55
          : 0.4
    const strokeDasharray =
      !isSelected && status === 'undertrained' ? '2.5 2' : undefined

    const filter =
      !isDimmed && status === 'worked-today'
        ? 'url(#readiness-glow-orange)'
        : !isDimmed && status === 'recovering'
          ? 'url(#readiness-glow-red)'
          : undefined

    return {
      fill,
      fillOpacity,
      stroke,
      strokeWidth,
      strokeOpacity,
      strokeDasharray,
      filter,
      status,
      label: item?.label ?? CHIP_SHORT_LABELS[category],
      isSelected,
    }
  }

  const selectedItem = selectedCategory
    ? itemByCategory.get(selectedCategory) ?? null
    : null

  const summaryCounts = items.reduce(
    (acc, item) => {
      acc[item.status] += 1
      return acc
    },
    { 'worked-today': 0, recovering: 0, fresh: 0, undertrained: 0 },
  )

  const overviewParts: string[] = []
  if (summaryCounts['worked-today'] > 0) {
    overviewParts.push(`${summaryCounts['worked-today']} Worked Today`)
  }
  if (summaryCounts.recovering > 0) {
    overviewParts.push(`${summaryCounts.recovering} Recovering`)
  }
  if (summaryCounts.fresh > 0) {
    overviewParts.push(`${summaryCounts.fresh} Fresh`)
  }
  if (summaryCounts.undertrained > 0) {
    overviewParts.push(`${summaryCounts.undertrained} Under-trained`)
  }

  const pushStyle = getZonePresentation('upper-push')
  const pullStyle = getZonePresentation('upper-pull')
  const armsStyle = getZonePresentation('arms-shoulders')
  const quadStyle = getZonePresentation('lower-quad')
  const hingeStyle = getZonePresentation('lower-hinge')
  const coreStyle = getZonePresentation('core')

  return (
    <div className="mt-3 rounded-[16px] border border-white/[0.06] bg-[#141416] p-3">
      {/* Top Header & Status Legend */}
      <div className="flex flex-wrap items-start justify-between gap-2 px-0.5">
        <div>
          <div className="text-[11px] font-semibold tracking-wide text-[#EBEBF5]/90 uppercase">
            Muscle Readiness
          </div>
          <p className="mt-0.5 text-[11px] font-medium text-[#8E8E93]">
            Last 7 Days · Recovery Status
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-[10px] font-medium text-[#8E8E93]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#FF9F0A]" />
            Today
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#FF453A]" />
            Recover
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#30D158]" />
            Fresh
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#3A3A3C] ring-1 ring-[#64D2FF]/70" />
            Low
          </span>
        </div>
      </div>

      {/* Front + Back Anatomical Silhouettes */}
      <div className="mt-2">
        <svg
          viewBox="0 0 320 226"
          className="mx-auto h-auto w-full max-w-[330px] select-none"
          role="img"
          aria-label="Front and back anatomical muscle readiness map"
        >
          <defs>
            <filter
              id="readiness-glow-orange"
              x="-25%"
              y="-25%"
              width="150%"
              height="150%"
            >
              <feDropShadow
                dx="0"
                dy="0"
                stdDeviation="2.6"
                floodColor="#FF9F0A"
                floodOpacity="0.45"
              />
            </filter>
            <filter
              id="readiness-glow-red"
              x="-25%"
              y="-25%"
              width="150%"
              height="150%"
            >
              <feDropShadow
                dx="0"
                dy="0"
                stdDeviation="2.4"
                floodColor="#FF453A"
                floodOpacity="0.42"
              />
            </filter>
          </defs>

          {/* Subtle center divider */}
          <line
            x1="160"
            y1="16"
            x2="160"
            y2="205"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />

          {/* ==================== FRONT SILHOUETTE ==================== */}
          <g transform="translate(82, 0)">
            <BaseBodySilhouette />

            {/* Subtle shin/calf shading for anatomical balance */}
            <g fill="#2A2A2F" opacity="0.75">
              <ellipse cx="-11" cy="177" rx="3.4" ry="10.5" />
              <ellipse cx="11" cy="177" rx="3.4" ry="10.5" />
            </g>

            {/* Chest -> Upper Push */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Upper Push: ${STATUS_META[pushStyle.status].label}`}
              aria-pressed={pushStyle.isSelected}
              onClick={() => toggleCategory('upper-push')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'upper-push')}
              className="cursor-pointer outline-none"
              fill={pushStyle.fill}
              fillOpacity={pushStyle.fillOpacity}
              stroke={pushStyle.stroke}
              strokeWidth={pushStyle.strokeWidth}
              strokeOpacity={pushStyle.strokeOpacity}
              strokeDasharray={pushStyle.strokeDasharray}
              filter={pushStyle.filter}
            >
              <path d="M -1.8 49 C -7 47, -16.8 47.5, -21 52.5 C -22 58.5, -20.2 65, -14.2 67.5 C -8.8 69, -3.5 67.2, -1.8 64 Z" />
              <path d="M 1.8 49 C 7 47, 16.8 47.5, 21 52.5 C 22 58.5, 20.2 65, 14.2 67.5 C 8.8 69, 3.5 67.2, 1.8 64 Z" />
            </g>

            {/* Front Delts + Biceps -> Arms & Shoulders */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Arms & Shoulders (Front): ${STATUS_META[armsStyle.status].label}`}
              aria-pressed={armsStyle.isSelected}
              onClick={() => toggleCategory('arms-shoulders')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'arms-shoulders')}
              className="cursor-pointer outline-none"
              fill={armsStyle.fill}
              fillOpacity={armsStyle.fillOpacity}
              stroke={armsStyle.stroke}
              strokeWidth={armsStyle.strokeWidth}
              strokeOpacity={armsStyle.strokeOpacity}
              strokeDasharray={armsStyle.strokeDasharray}
              filter={armsStyle.filter}
            >
              {/* Deltoids */}
              <path d="M -22 45.5 C -28.5 45, -34 49.5, -34.6 57.5 C -34.5 61.5, -29.8 63, -25.2 60.5 C -23.5 55.5, -22.4 50, -22 45.5 Z" />
              <path d="M 22 45.5 C 28.5 45, 34 49.5, 34.6 57.5 C 34.5 61.5, 29.8 63, 25.2 60.5 C 23.5 55.5, 22.4 50, 22 45.5 Z" />
              {/* Biceps */}
              <path d="M -26 63.5 C -30.8 63.5, -35 67, -36 75 C -36.5 81.5, -33.2 86.5, -29.5 85.8 C -26.8 83.5, -25.2 77.5, -24.8 70 Z" />
              <path d="M 26 63.5 C 30.8 63.5, 35 67, 36 75 C 36.5 81.5, 33.2 86.5, 29.5 85.8 C 26.8 83.5, 25.2 77.5, 24.8 70 Z" />
            </g>

            {/* Abs / Core -> Core */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Core / Abs: ${STATUS_META[coreStyle.status].label}`}
              aria-pressed={coreStyle.isSelected}
              onClick={() => toggleCategory('core')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'core')}
              className="cursor-pointer outline-none"
              fill={coreStyle.fill}
              fillOpacity={coreStyle.fillOpacity}
              stroke={coreStyle.stroke}
              strokeWidth={coreStyle.strokeWidth}
              strokeOpacity={coreStyle.strokeOpacity}
              strokeDasharray={coreStyle.strokeDasharray}
              filter={coreStyle.filter}
            >
              {/* Rectus abdominis blocks */}
              <rect x="-9.4" y="71" width="8" height="8" rx="2.6" />
              <rect x="1.4" y="71" width="8" height="8" rx="2.6" />
              <rect x="-8.8" y="81.2" width="7.4" height="8" rx="2.6" />
              <rect x="1.4" y="81.2" width="7.4" height="8" rx="2.6" />
              <rect x="-7.8" y="91.4" width="6.4" height="9.2" rx="2.6" />
              <rect x="1.4" y="91.4" width="6.4" height="9.2" rx="2.6" />
              {/* Obliques */}
              <path d="M -16.5 72.5 C -14 72.5, -12 74, -11.6 77 L -10.8 94.5 C -10.8 97.5, -13 98.5, -15 97 C -16.6 90.5, -17.4 81, -16.5 72.5 Z" />
              <path d="M 16.5 72.5 C 14 72.5, 12 74, 11.6 77 L 10.8 94.5 C 10.8 97.5, 13 98.5, 15 97 C 16.6 90.5, 17.4 81, 16.5 72.5 Z" />
            </g>

            {/* Quadriceps -> Lower Quad */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Lower Quad: ${STATUS_META[quadStyle.status].label}`}
              aria-pressed={quadStyle.isSelected}
              onClick={() => toggleCategory('lower-quad')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'lower-quad')}
              className="cursor-pointer outline-none"
              fill={quadStyle.fill}
              fillOpacity={quadStyle.fillOpacity}
              stroke={quadStyle.stroke}
              strokeWidth={quadStyle.strokeWidth}
              strokeOpacity={quadStyle.strokeOpacity}
              strokeDasharray={quadStyle.strokeDasharray}
              filter={quadStyle.filter}
            >
              <path d="M -18.5 117.5 C -13.5 115, -7.2 117.5, -5.2 125.5 C -4.6 137, -5.6 149.5, -8.2 158 C -11.2 160.8, -14.5 159.2, -16 154.5 C -18.8 144, -20.2 130.5, -18.5 117.5 Z" />
              <path d="M 18.5 117.5 C 13.5 115, 7.2 117.5, 5.2 125.5 C 4.6 137, 5.6 149.5, 8.2 158 C 11.2 160.8, 14.5 159.2, 16 154.5 C 18.8 144, 20.2 130.5, 18.5 117.5 Z" />
            </g>
          </g>

          {/* ==================== BACK SILHOUETTE ==================== */}
          <g transform="translate(238, 0)">
            <BaseBodySilhouette />

            {/* Subtle lower back + calf shading for anatomical balance */}
            <g fill="#2A2A2F" opacity="0.75">
              <path d="M -9 88 L 9 88 L 11 100 L -11 100 Z" />
              <ellipse cx="-11" cy="176" rx="3.9" ry="11.5" />
              <ellipse cx="11" cy="176" rx="3.9" ry="11.5" />
            </g>

            {/* Upper Back, Traps & Lats -> Upper Pull */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Upper Pull: ${STATUS_META[pullStyle.status].label}`}
              aria-pressed={pullStyle.isSelected}
              onClick={() => toggleCategory('upper-pull')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'upper-pull')}
              className="cursor-pointer outline-none"
              fill={pullStyle.fill}
              fillOpacity={pullStyle.fillOpacity}
              stroke={pullStyle.stroke}
              strokeWidth={pullStyle.strokeWidth}
              strokeOpacity={pullStyle.strokeOpacity}
              strokeDasharray={pullStyle.strokeDasharray}
              filter={pullStyle.filter}
            >
              {/* Traps & upper back */}
              <path d="M 0 38.5 C 6.5 40.5, 13 43.2, 19.2 46.5 C 17.8 53, 13.5 58.2, 7.5 61.5 L 0 65.5 L -7.5 61.5 C -13.5 58.2, -17.8 53, -19.2 46.5 C -13 43.2, -6.5 40.5, 0 38.5 Z" />
              {/* Left & Right Lats */}
              <path d="M -21.5 54 C -23 64, -20.5 76.5, -15 87.5 C -10.5 89.2, -5.5 86.2, -2.2 80.5 L -2.2 66.5 C -8.5 63.5, -15.8 59.5, -21.5 54 Z" />
              <path d="M 21.5 54 C 23 64, 20.5 76.5, 15 87.5 C 10.5 89.2, 5.5 86.2, 2.2 80.5 L 2.2 66.5 C 8.5 63.5, 15.8 59.5, 21.5 54 Z" />
            </g>

            {/* Rear Delts + Triceps -> Arms & Shoulders */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Arms & Shoulders (Back): ${STATUS_META[armsStyle.status].label}`}
              aria-pressed={armsStyle.isSelected}
              onClick={() => toggleCategory('arms-shoulders')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'arms-shoulders')}
              className="cursor-pointer outline-none"
              fill={armsStyle.fill}
              fillOpacity={armsStyle.fillOpacity}
              stroke={armsStyle.stroke}
              strokeWidth={armsStyle.strokeWidth}
              strokeOpacity={armsStyle.strokeOpacity}
              strokeDasharray={armsStyle.strokeDasharray}
              filter={armsStyle.filter}
            >
              {/* Rear Delts */}
              <path d="M -21 45.8 C -28 45, -34 49.5, -34.6 57.5 C -34.5 61.5, -29.8 63, -24.8 60.5 C -22.5 55.5, -21.4 50, -21 45.8 Z" />
              <path d="M 21 45.8 C 28 45, 34 49.5, 34.6 57.5 C 34.5 61.5, 29.8 63, 24.8 60.5 C 22.5 55.5, 21.4 50, 21 45.8 Z" />
              {/* Triceps */}
              <path d="M -25.8 63.5 C -31 63.8, -35.4 67.5, -36.4 75.5 C -36.8 82, -33.2 87, -29.4 86 C -26.5 83.2, -25 77, -24.5 69.8 Z" />
              <path d="M 25.8 63.5 C 31 63.8, 35.4 67.5, 36.4 75.5 C 36.8 82, 33.2 87, 29.4 86 C 26.5 83.2, 25 77, 24.5 69.8 Z" />
            </g>

            {/* Glutes + Hamstrings -> Lower Hinge */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Lower Hinge: ${STATUS_META[hingeStyle.status].label}`}
              aria-pressed={hingeStyle.isSelected}
              onClick={() => toggleCategory('lower-hinge')}
              onKeyDown={(e) => handleZoneKeyDown(e, 'lower-hinge')}
              className="cursor-pointer outline-none"
              fill={hingeStyle.fill}
              fillOpacity={hingeStyle.fillOpacity}
              stroke={hingeStyle.stroke}
              strokeWidth={hingeStyle.strokeWidth}
              strokeOpacity={hingeStyle.strokeOpacity}
              strokeDasharray={hingeStyle.strokeDasharray}
              filter={hingeStyle.filter}
            >
              {/* Glutes */}
              <path d="M -1.6 103.5 C -7.8 101.5, -16.5 103.5, -19.8 110.5 C -20.8 118.2, -17.5 125.5, -10.8 126.4 C -5.5 127, -2 123, -1.6 118 Z" />
              <path d="M 1.6 103.5 C 7.8 101.5, 16.5 103.5, 19.8 110.5 C 20.8 118.2, 17.5 125.5, 10.8 126.4 C 5.5 127, 2 123, 1.6 118 Z" />
              {/* Hamstrings */}
              <path d="M -18.2 129.5 C -13.2 128.5, -7.2 129, -5.2 132.5 C -4.6 142.5, -5.8 153, -8.2 159.5 C -11.4 161.5, -14.6 159.8, -16 154.8 C -18.2 146.8, -19.2 137.2, -18.2 129.5 Z" />
              <path d="M 18.2 129.5 C 13.2 128.5, 7.2 129, 5.2 132.5 C 4.6 142.5, 5.8 153, 8.2 159.5 C 11.4 161.5, 14.6 159.8, 16 154.8 C 18.2 146.8, 19.2 137.2, 18.2 129.5 Z" />
            </g>
          </g>

          {/* Front & Back Labels */}
          <text
            x="82"
            y="221"
            textAnchor="middle"
            fill="#636366"
            fontSize="9.5"
            fontWeight="700"
            letterSpacing="1.6"
          >
            FRONT
          </text>
          <text
            x="238"
            y="221"
            textAnchor="middle"
            fill="#636366"
            fontSize="9.5"
            fontWeight="700"
            letterSpacing="1.6"
          >
            BACK
          </text>
        </svg>
      </div>

      {/* Single-Line Inspector Pill */}
      <div
        className={`mt-2 flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium tabular-nums transition ${
          selectedItem
            ? 'bg-white/[0.09] text-white'
            : 'bg-white/[0.04] text-[#8E8E93]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {selectedItem && (
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${STATUS_META[selectedItem.status].dotClass}`}
            />
          )}
          <span className="truncate">
            {selectedItem
              ? formatInspectorLine(selectedItem)
              : overviewParts.length > 0 && summaryCounts.undertrained < items.length
                ? `${overviewParts.slice(0, 3).join(' · ')} · Tap zone to inspect`
                : 'Tap any muscle zone to inspect 7-day readiness'}
          </span>
        </div>
        {selectedItem && (
          <button
            type="button"
            onClick={() => setSelectedCategory(null)}
            className="shrink-0 text-[10px] font-semibold text-[#8E8E93] active:text-white"
          >
            All
          </button>
        )}
      </div>

      {/* Interactive 6-Category Legend Chips */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {items.map((item) => {
          const meta = STATUS_META[item.status]
          const isSelected = selectedCategory === item.category
          return (
            <button
              key={item.category}
              type="button"
              onClick={() => toggleCategory(item.category)}
              aria-pressed={isSelected}
              className={`flex items-center justify-between gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-left text-[11px] transition ${
                isSelected
                  ? 'border-white/30 bg-white/[0.12] text-white'
                  : 'border-white/[0.05] bg-[#1C1C1E] text-[#EBEBF5]/85 active:bg-[#2C2C2E]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} />
                <span className="truncate font-medium">
                  {CHIP_SHORT_LABELS[item.category]}
                </span>
              </span>
              <span
                className={`shrink-0 text-[10px] font-semibold ${meta.badgeTextClass}`}
              >
                {meta.shortLabel}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

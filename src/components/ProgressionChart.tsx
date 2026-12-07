import { TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatDialWeight, isBowflexEquipment } from '../data/bowflex'
import { getExercise } from '../data/exercises'
import { formatShortDate } from '../data/schedule'
import type { ExerciseDefinition, WorkoutSession } from '../types'

interface ProgressionChartProps {
  sessions: WorkoutSession[]
  customExercises?: ExerciseDefinition[]
}

interface DataPoint {
  dateKey: string
  value: number
  reps: number
  setsCount: number
}

export function ProgressionChart({
  sessions,
  customExercises = [],
}: ProgressionChartProps) {
  // Gather every exercise that has at least 1 logged session, sorted by most recent
  const loggedExerciseIds = useMemo(() => {
    const seen = new Map<string, number>()
    for (const s of sessions) {
      for (const ex of s.exercises) {
        if (ex.totalValue <= 0) continue
        const prev = seen.get(ex.exerciseId) ?? 0
        if (s.completedAt > prev) seen.set(ex.exerciseId, s.completedAt)
      }
    }
    return Array.from(seen.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id)
  }, [sessions])

  const [selectedId, setSelectedId] = useState<string>('')
  const activeId =
    selectedId && loggedExerciseIds.includes(selectedId)
      ? selectedId
      : loggedExerciseIds[0] ?? ''

  const points: DataPoint[] = useMemo(() => {
    if (!activeId) return []
    const def = getExercise(activeId, customExercises)
    const usesBowflex = isBowflexEquipment(def.equipment)

    return [...sessions]
      .sort((a, b) => a.completedAt - b.completedAt)
      .flatMap((s) => {
        const match = s.exercises.find(
          (e) => e.exerciseId === activeId && e.totalValue > 0,
        )
        if (!match) return []
        const value =
          usesBowflex && match.weight !== undefined ? match.weight : match.totalValue
        return [
          {
            dateKey: s.dateKey,
            value,
            reps: match.totalValue,
            setsCount: match.sets.length,
          },
        ]
      })
      .slice(-10) // Keep last 10 sessions crisp and legible
  }, [activeId, sessions, customExercises])

  if (loggedExerciseIds.length === 0 || !activeId) {
    return null
  }

  const def = getExercise(activeId, customExercises)
  const usesBowflex = isBowflexEquipment(def.equipment)
  const isSec = def.trackingUnit === 'seconds'

  const values = points.map((p) => p.value)
  const minVal = Math.min(...values)
  const maxVal = Math.max(...values)
  const range = maxVal - minVal || Math.max(5, maxVal * 0.2)
  const paddedMin = Math.max(0, minVal - range * 0.25)
  const paddedMax = maxVal + range * 0.25
  const span = paddedMax - paddedMin || 1

  const svgWidth = 320
  const svgHeight = 128
  const padX = 24
  const padTop = 20
  const padBottom = 26
  const plotW = svgWidth - padX * 2
  const plotH = svgHeight - padTop - padBottom

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? svgWidth / 2
        : padX + (idx / (points.length - 1)) * plotW
    const y = padTop + plotH - ((pt.value - paddedMin) / span) * plotH
    return { ...pt, x, y }
  })

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ')

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : ''

  const first = points[0]
  const latest = points[points.length - 1]
  const delta = latest.value - first.value
  const accent = usesBowflex ? '#FF9F0A' : '#64D2FF'

  return (
    <section className="ios-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#8E8E93]">
            <TrendingUp className="h-3.5 w-3.5" style={{ color: accent }} />
            <span>Progression</span>
          </div>
          <h2 className="font-display mt-0.5 text-[17px] font-semibold text-white">
            {def.name}
          </h2>
        </div>

        <div className="text-right tabular-nums">
          <div
            className="font-rounded text-[18px] font-bold leading-tight"
            style={{ color: accent }}
          >
            {usesBowflex
              ? formatDialWeight(def, latest.value)
              : `${latest.value}${isSec ? 's' : ' reps'}`}
          </div>
          {points.length > 1 && (
            <div
              className={`text-[11px] font-semibold ${
                delta > 0
                  ? 'text-[#30D158]'
                  : delta < 0
                    ? 'text-[#FF453A]'
                    : 'text-[#8E8E93]'
              }`}
            >
              {delta > 0 ? '+' : ''}
              {delta}
              {usesBowflex ? ' lbs' : isSec ? 's' : ' reps'} overall
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Exercise Selector Pills */}
      {loggedExerciseIds.length > 1 && (
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {loggedExerciseIds.map((id) => {
            const ex = getExercise(id, customExercises)
            const isSelected = id === activeId
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedId(id)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  isSelected
                    ? 'bg-white text-black'
                    : 'bg-[#2C2C2E] text-[#8E8E93] active:text-white'
                }`}
              >
                {ex.shortName}
              </button>
            )
          })}
        </div>
      )}

      {/* Apple Health-Style Clean SVG Trend Line */}
      <div className="mt-2">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-32 w-full overflow-visible"
          role="img"
          aria-label={`${def.name} progression chart`}
        >
          <defs>
            <linearGradient id={`grad-${activeId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
              <stop offset="100%" stopColor={accent} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal guide hairlines */}
          {[0, 0.5, 1].map((t) => {
            const y = padTop + t * plotH
            return (
              <line
                key={t}
                x1={padX}
                x2={svgWidth - padX}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="1"
              />
            )
          })}

          {areaPath && (
            <path d={areaPath} fill={`url(#grad-${activeId})`} />
          )}

          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke={accent}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((pt, idx) => {
            const isLast = idx === coords.length - 1
            const showDate =
              coords.length <= 4 || idx === 0 || isLast
            return (
              <g key={`${pt.dateKey}-${idx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isLast ? 4.5 : 3.2}
                  fill={isLast ? accent : '#1C1C1E'}
                  stroke={accent}
                  strokeWidth="2"
                />
                {(isLast || idx === 0 || coords.length <= 5) && (
                  <text
                    x={pt.x}
                    y={pt.y - 8}
                    textAnchor="middle"
                    fill={isLast ? '#FFFFFF' : '#8E8E93'}
                    fontSize="10"
                    fontWeight="600"
                  >
                    {pt.value}
                  </text>
                )}
                {showDate && (
                  <text
                    x={pt.x}
                    y={svgHeight - 6}
                    textAnchor="middle"
                    fill="#8E8E93"
                    fontSize="9.5"
                  >
                    {formatShortDate(pt.dateKey)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>

        {points.length === 1 && (
          <p className="text-center text-[11px] text-[#8E8E93]">
            Baseline logged ({formatShortDate(first.dateKey)}). Complete another session to chart your trend.
          </p>
        )}
      </div>
    </section>
  )
}

import { TrendingUp, X } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import {
  formatDialWeight,
  getTotalLoadLbs,
  isBowflexEquipment,
} from '../data/bowflex'
import { formatShortDate, formatWeekdayShortDate } from '../data/schedule'
import type {
  ExerciseDefinition,
  ExerciseSessionSummary,
  WorkoutSession,
} from '../types'
import {
  compareSessionsChronoDesc,
  computeEstimated1RM,
  computeExerciseVolume,
  resolveExerciseForSummary,
} from '../utils/overload'

interface ProgressionChartProps {
  sessions: WorkoutSession[]
  customExercises?: ExerciseDefinition[]
}

type BowflexMetric = 'dial' | 'est1rm' | 'volume'

interface RawPoint {
  pointKey: string
  sessionId: string
  dateKey: string
  weight?: number
  isWeightedPoint: boolean
  sets: number[]
  totalValue: number
  bestSet: number
  est1RM: number
  volume: number
}

interface PlotPoint extends RawPoint {
  value: number
}

function formatCompactSvgValue(value: number, metric: BowflexMetric | 'raw'): string {
  if (metric === 'volume' && value >= 1000) {
    const k = value / 1000
    return `${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}k`
  }
  return String(value)
}

function formatDeltaNumber(delta: number): string {
  const rounded = Number(delta.toFixed(1))
  const sign = rounded > 0 ? '+' : ''
  return `${sign}${rounded.toLocaleString()}`
}

export function ProgressionChart({
  sessions,
  customExercises = [],
}: ProgressionChartProps) {
  const gradientId = useId().replace(/:/g, '')

  // Gather every exercise with at least 1 logged session (> 0), sorted by chronological recency
  const loggedExercises = useMemo(() => {
    const chronoDesc = [...sessions].sort(compareSessionsChronoDesc)
    const seen = new Map<
      string,
      { id: string; def: ExerciseDefinition; latestSummary: ExerciseSessionSummary }
    >()

    for (const s of chronoDesc) {
      for (const ex of s.exercises) {
        if (ex.totalValue <= 0) continue
        if (!seen.has(ex.exerciseId)) {
          seen.set(ex.exerciseId, {
            id: ex.exerciseId,
            def: resolveExerciseForSummary(ex, customExercises),
            latestSummary: ex,
          })
        }
      }
    }

    return Array.from(seen.values())
  }, [sessions, customExercises])

  const [selectedId, setSelectedId] = useState<string>('')
  const [bowflexMetric, setBowflexMetric] = useState<BowflexMetric>('dial')
  const [selectedPointKey, setSelectedPointKey] = useState<string | null>(null)

  const activeEntry =
    loggedExercises.find((entry) => entry.id === selectedId) ??
    loggedExercises[0] ??
    null
  const activeId = activeEntry?.id ?? ''
  const def = activeEntry?.def ?? null

  const { points, effectiveMetric, usesWeightedAxis, showMetricSwitcher } =
    useMemo(() => {
      if (!activeId || !def) {
        return {
          points: [] as PlotPoint[],
          effectiveMetric: 'raw' as BowflexMetric | 'raw',
          usesWeightedAxis: false,
          showMetricSwitcher: false,
        }
      }

      const usesBowflex = isBowflexEquipment(def.equipment)
      const isSec = def.trackingUnit === 'seconds'

      // Chronologically ascending by dateKey (then completedAt tiebreaker)
      const chronoAsc = [...sessions].sort((a, b) => compareSessionsChronoDesc(b, a))

      const rawPoints: RawPoint[] = chronoAsc.flatMap((s) => {
        const match = s.exercises.find(
          (e) => e.exerciseId === activeId && e.totalValue > 0,
        )
        if (!match) return []

        const pointDef = resolveExerciseForSummary(match, customExercises)
        const pointEquipIsBowflex = match.equipment
          ? isBowflexEquipment(match.equipment)
          : isBowflexEquipment(pointDef.equipment)
        const isWeightedPoint =
          usesBowflex && pointEquipIsBowflex && match.weight !== undefined

        const workingSets = match.sets.filter((v) => v > 0)
        const bestSet =
          workingSets.length > 0 ? Math.max(...workingSets) : match.totalValue
        const totalLoad =
          isWeightedPoint && match.weight !== undefined
            ? getTotalLoadLbs(def, match.weight)
            : 0
        const est1RM =
          isWeightedPoint && !isSec && totalLoad > 0
            ? computeEstimated1RM(totalLoad, bestSet)
            : 0
        const volume =
          isWeightedPoint && !isSec ? computeExerciseVolume(def, match) : 0

        return [
          {
            pointKey: `${activeId}:${s.id}`,
            sessionId: s.id,
            dateKey: s.dateKey,
            weight: isWeightedPoint ? match.weight : undefined,
            isWeightedPoint,
            sets: workingSets.length > 0 ? workingSets : [match.totalValue],
            totalValue: match.totalValue,
            bestSet,
            est1RM,
            volume,
          },
        ]
      })

      // Guard against mixed Bodyweight/Bowflex history when equipment changed
      const weightedPoints = rawPoints.filter((p) => p.isWeightedPoint)
      const hasWeightedHistory = usesBowflex && weightedPoints.length > 0
      const canSwitchBowflexMetrics = hasWeightedHistory && !isSec

      const sourcePoints = hasWeightedHistory ? weightedPoints : rawPoints
      const metricToPlot: BowflexMetric | 'raw' = canSwitchBowflexMetrics
        ? bowflexMetric
        : hasWeightedHistory
          ? 'dial'
          : 'raw'

      const sliced: PlotPoint[] = sourcePoints.slice(-10).map((pt) => {
        let value = pt.totalValue
        if (metricToPlot === 'dial' && pt.weight !== undefined) {
          value = pt.weight
        } else if (metricToPlot === 'est1rm') {
          value = pt.est1RM
        } else if (metricToPlot === 'volume') {
          value = pt.volume
        }
        return { ...pt, value }
      })

      return {
        points: sliced,
        effectiveMetric: metricToPlot,
        usesWeightedAxis: hasWeightedHistory,
        showMetricSwitcher: canSwitchBowflexMetrics,
      }
    }, [activeId, def, sessions, customExercises, bowflexMetric])

  if (loggedExercises.length === 0 || !def || points.length === 0) {
    return null
  }

  const isSec = def.trackingUnit === 'seconds'
  const repUnit = def.perLegSet ? 'reps/leg' : 'reps'
  const values = points.map((p) => p.value)
  const minVal = Math.min(...values)
  const maxVal = Math.max(...values)
  const range = maxVal - minVal || Math.max(5, maxVal * 0.2)
  const paddedMin = Math.max(0, minVal - range * 0.25)
  const paddedMax = maxVal + range * 0.25
  const span = paddedMax - paddedMin || 1

  const svgWidth = 320
  const svgHeight = 132
  const padX = 24
  const padTop = 22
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
  const windowLabel = points.length >= 10 ? 'last 10' : `last ${points.length}`

  const accent =
    effectiveMetric === 'dial'
      ? '#FF9F0A'
      : effectiveMetric === 'est1rm'
        ? '#30D158'
        : '#64D2FF'

  const latestHeadline =
    effectiveMetric === 'dial' && latest.weight !== undefined
      ? formatDialWeight(def, latest.weight)
      : effectiveMetric === 'est1rm'
        ? `${latest.est1RM.toLocaleString()} lbs`
        : effectiveMetric === 'volume'
          ? `${latest.volume.toLocaleString()} lbs`
          : `${latest.value}${isSec ? 's' : ` ${repUnit}`}`

  const deltaUnitSuffix =
    effectiveMetric === 'dial' ||
    effectiveMetric === 'est1rm' ||
    effectiveMetric === 'volume'
      ? ' lbs'
      : isSec
        ? 's'
        : ` ${repUnit}`

  const selectedIdx = coords.findIndex((pt) => pt.pointKey === selectedPointKey)
  const selectedPoint = selectedIdx >= 0 ? coords[selectedIdx] : null

  const togglePointSelection = (pointKey: string) => {
    setSelectedPointKey((prev) => (prev === pointKey ? null : pointKey))
  }

  const handlePointKeyDown = (
    event: KeyboardEvent<SVGGElement>,
    pointKey: string,
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      togglePointSelection(pointKey)
    }
  }

  return (
    <section className="ios-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#8E8E93]">
            <TrendingUp className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
            <span>
              {effectiveMetric === 'est1rm'
                ? 'Est. 1RM Progression'
                : effectiveMetric === 'volume'
                  ? 'Volume Progression'
                  : 'Progression'}
            </span>
          </div>
          <h2 className="font-display mt-0.5 truncate text-[17px] font-semibold text-white">
            {def.name}
          </h2>
        </div>

        <div className="shrink-0 text-right tabular-nums">
          <div
            className="font-rounded text-[18px] font-bold leading-tight"
            style={{ color: accent }}
          >
            {latestHeadline}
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
              {formatDeltaNumber(delta)}
              {deltaUnitSuffix} {windowLabel}
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Exercise Selector Pills */}
      {loggedExercises.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {loggedExercises.map(({ id, def: ex }) => {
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

      {/* Bowflex Metric Segmented Switcher (Dial · Est. 1RM · Volume) */}
      {showMetricSwitcher && (
        <div
          role="tablist"
          aria-label="Chart metric"
          className="mt-2.5 grid grid-cols-3 gap-0.5 rounded-[10px] bg-[#2C2C2E] p-0.5 text-[11px] font-semibold"
        >
          {(
            [
              ['dial', 'Dial'],
              ['est1rm', 'Est. 1RM'],
              ['volume', 'Volume'],
            ] as const
          ).map(([key, label]) => {
            const active = bowflexMetric === key
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setBowflexMetric(key)}
                className={`rounded-[8px] py-1 transition ${
                  active ? 'bg-[#48484A] text-white shadow-sm' : 'text-[#8E8E93]'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
      )}

      {/* Apple Health-Style Clean SVG Trend Line with Tappable Points */}
      <div className="mt-2">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-32 w-full overflow-visible select-none"
          role="img"
          aria-label={`${def.name} progression chart`}
        >
          <defs>
            <linearGradient id={`grad-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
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
            <path d={areaPath} fill={`url(#grad-${gradientId})`} />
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

          {/* Selected point vertical hairline */}
          {selectedPoint && (
            <line
              x1={selectedPoint.x}
              x2={selectedPoint.x}
              y1={selectedPoint.y}
              y2={padTop + plotH}
              stroke={accent}
              strokeOpacity="0.45"
              strokeWidth="1"
              strokeDasharray="2.5 2.5"
            />
          )}

          {coords.map((pt, idx) => {
            const isLast = idx === coords.length - 1
            const isSelected = selectedIdx === idx
            const farFromSelected =
              selectedIdx === -1 || Math.abs(idx - selectedIdx) >= 2
            const showDate =
              isSelected ||
              (farFromSelected && (coords.length <= 4 || idx === 0 || isLast))
            const showValue =
              isSelected ||
              (farFromSelected && (isLast || idx === 0 || coords.length <= 5))
            const pointLabel = `${formatWeekdayShortDate(pt.dateKey)}: ${
              pt.isWeightedPoint && pt.weight !== undefined
                ? `${formatDialWeight(def, pt.weight)}, `
                : ''
            }${pt.sets.join(', ')} (${pt.totalValue}${isSec ? 's' : ` ${repUnit}`})`

            return (
              <g
                key={pt.pointKey}
                role="button"
                tabIndex={0}
                aria-label={pointLabel}
                aria-pressed={isSelected}
                onClick={() => togglePointSelection(pt.pointKey)}
                onKeyDown={(e) => handlePointKeyDown(e, pt.pointKey)}
                className="cursor-pointer outline-none"
              >
                {/* Generous transparent hit target for effortless mobile tapping */}
                <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />

                {isSelected && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="8.5"
                    fill={accent}
                    fillOpacity="0.22"
                  />
                )}

                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 5 : isLast ? 4.5 : 3.2}
                  fill={isSelected || isLast ? accent : '#1C1C1E'}
                  stroke={isSelected ? '#FFFFFF' : accent}
                  strokeWidth={isSelected ? '2' : '2'}
                />

                {showValue && (
                  <text
                    x={pt.x}
                    y={pt.y - (isSelected ? 10 : 8)}
                    textAnchor="middle"
                    fill={isSelected || isLast ? '#FFFFFF' : '#8E8E93'}
                    fontSize={isSelected ? '10.5' : '10'}
                    fontWeight="600"
                  >
                    {formatCompactSvgValue(pt.value, effectiveMetric)}
                  </text>
                )}

                {showDate && (
                  <text
                    x={pt.x}
                    y={svgHeight - 6}
                    textAnchor="middle"
                    fill={isSelected ? '#FFFFFF' : '#8E8E93'}
                    fontSize="9.5"
                    fontWeight={isSelected ? '600' : '400'}
                  >
                    {formatShortDate(pt.dateKey)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>

        {/* Tapped Point Inline Callout Pill */}
        {selectedPoint ? (
          <div className="mt-2 flex items-start justify-between gap-2 rounded-[12px] border border-white/[0.08] bg-[#141416] px-3 py-2 text-[11px] tabular-nums">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="font-semibold text-white">
                  {formatWeekdayShortDate(selectedPoint.dateKey)}
                </span>
                {selectedPoint.isWeightedPoint &&
                  selectedPoint.weight !== undefined && (
                    <>
                      <span className="text-[#48484A]">·</span>
                      <span className="font-semibold text-[#FF9F0A]">
                        {formatDialWeight(def, selectedPoint.weight)}
                      </span>
                    </>
                  )}
                <span className="text-[#48484A]">·</span>
                <span className="text-[#EBEBF5]/85">
                  Sets: {selectedPoint.sets.join(', ')}
                  {selectedPoint.sets.length > 1
                    ? ` (${selectedPoint.totalValue}${isSec ? 's' : ` ${repUnit}`})`
                    : isSec
                      ? 's'
                      : ` ${repUnit}`}
                </span>
              </div>

              {usesWeightedAxis && !isSec && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[#8E8E93]">
                  {selectedPoint.est1RM > 0 && (
                    <span>
                      Est. 1RM{' '}
                      <strong className="font-semibold text-[#30D158]">
                        {selectedPoint.est1RM.toLocaleString()} lbs
                      </strong>
                    </span>
                  )}
                  {selectedPoint.est1RM > 0 && selectedPoint.volume > 0 && (
                    <span className="text-[#48484A]">·</span>
                  )}
                  {selectedPoint.volume > 0 && (
                    <span>
                      Vol{' '}
                      <strong className="font-semibold text-[#64D2FF]">
                        {selectedPoint.volume.toLocaleString()} lbs
                      </strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedPointKey(null)}
              aria-label="Clear selected chart point"
              className="-mr-1 -mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#8E8E93] active:bg-[#2C2C2E] active:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : points.length === 1 ? (
          <p className="mt-1 text-center text-[11px] text-[#8E8E93]">
            Baseline logged ({formatShortDate(first.dateKey)}). Tap the dot to inspect or log another session to chart your trend.
          </p>
        ) : (
          <p className="mt-1 text-center text-[10.5px] text-[#636366]">
            Tap any point for sets{showMetricSwitcher ? ', Est. 1RM & volume' : ' breakdown'}
          </p>
        )}
      </div>
    </section>
  )
}

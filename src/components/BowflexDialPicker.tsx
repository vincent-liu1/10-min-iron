import { Check, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, type KeyboardEvent } from 'react'
import {
  formatDialWeight,
  getIncrements,
  getTotalLoadLbs,
  snapToBowflexWeight,
} from '../data/bowflex'
import type { BowflexEquipmentId, ExerciseDefinition } from '../types'
import { playDialClick } from '../utils/audio'

export interface BowflexDialPickerProps {
  equipment: BowflexEquipmentId
  exercise: ExerciseDefinition
  weight: number
  muted?: boolean
  onSelectWeight: (weight: number) => void
  onClose: () => void
}

const ITEM_WIDTH = 56

const EQUIPMENT_SERIES_LABEL: Record<BowflexEquipmentId, string> = {
  'bowflex-552': 'SELECTTECH 552',
  'bowflex-2080': 'SELECTTECH 2080',
  'bowflex-840': 'SELECTTECH 840',
}

function getPlateEngagement(
  equipment: BowflexEquipmentId,
  weight: number,
): { engaged: number; total: number; isHalfStep: boolean; caption: string } {
  const increments = getIncrements(equipment)
  const snapped = snapToBowflexWeight(equipment, weight)

  if (equipment === 'bowflex-552') {
    const isHalfStep = snapped % 5 !== 0
    let engaged = 0
    if (snapped >= 45) engaged = 5
    else if (snapped >= 35) engaged = 4
    else if (snapped >= 22.5) engaged = 3
    else if (snapped >= 15) engaged = 2
    else if (snapped > 5) engaged = 1
    return {
      engaged,
      total: 5,
      isHalfStep,
      caption:
        engaged === 0
          ? 'Base handle · 0 / 5 plates'
          : `${engaged} / 5 plates per side${isHalfStep ? ' · +2.5 micro' : ''}`,
    }
  }

  if (equipment === 'bowflex-2080') {
    const engaged = Math.max(0, Math.min(6, Math.round((snapped - 20) / 10)))
    return {
      engaged,
      total: 6,
      isHalfStep: false,
      caption:
        engaged === 0
          ? 'Base barbell · 0 / 6 plates'
          : `${engaged} / 6 plates per side`,
    }
  }

  // bowflex-840: 6 stops [8, 12, 20, 25, 35, 40] -> 0..5 internal plates
  const idx = Math.max(0, increments.indexOf(snapped))
  return {
    engaged: idx,
    total: 5,
    isHalfStep: false,
    caption:
      idx === 0
        ? 'Shell only · 0 / 5 internal plates'
        : `${idx} / 5 internal plates engaged`,
  }
}

interface PlateSvgProps {
  equipment: BowflexEquipmentId
  weight: number
  singleDumbbell?: boolean
  engaged: number
  isHalfStep: boolean
}

function BowflexPlateGraphic({
  equipment,
  weight,
  singleDumbbell,
  engaged,
  isHalfStep,
}: PlateSvgProps) {
  const uid = useId().replace(/:/g, '')
  const orangePlateGrad = `bf-orange-${uid}`
  const titaniumGrad = `bf-ti-${uid}`
  const darkPlateGrad = `bf-dark-${uid}`
  const dialRingGrad = `bf-ring-${uid}`

  if (equipment === 'bowflex-552') {
    const heights = [52, 48, 43, 38, 33]
    const leftPositions = [104, 93, 82, 71, 60]
    const rightPositions = [208, 219, 230, 241, 252]

    return (
      <svg
        viewBox="0 0 320 92"
        className="mx-auto block h-[82px] w-full max-w-[310px]"
        role="img"
        aria-label={`Bowflex 552 dumbbell dialed to ${weight} lbs with ${engaged} of 5 plates per side engaged`}
      >
        <defs>
          <linearGradient id={orangePlateGrad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFB340" />
            <stop offset="52%" stopColor="#FF9F0A" />
            <stop offset="100%" stopColor="#C96D00" />
          </linearGradient>
          <linearGradient id={titaniumGrad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5C5C64" />
            <stop offset="50%" stopColor="#323238" />
            <stop offset="100%" stopColor="#1D1D21" />
          </linearGradient>
          <linearGradient id={darkPlateGrad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2B2B30" />
            <stop offset="100%" stopColor="#18181B" />
          </linearGradient>
          <linearGradient id={dialRingGrad} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF453A" />
            <stop offset="55%" stopColor="#FF9F0A" />
            <stop offset="100%" stopColor="#FF6B00" />
          </linearGradient>
        </defs>

        {/* Cradle tray base */}
        <rect
          x="30"
          y="76"
          width="260"
          height="9"
          rx="4.5"
          fill="#101012"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        <line
          x1="44"
          y1="80.5"
          x2="276"
          y2="80.5"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
        />

        {/* Inner steel shaft */}
        <rect x="46" y="42" width="228" height="6" rx="3" fill={`url(#${titaniumGrad})`} />

        {/* Knurled center handle */}
        <rect
          x="118"
          y="37"
          width="84"
          height="16"
          rx="6"
          fill={`url(#${titaniumGrad})`}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1"
        />
        {Array.from({ length: 13 }).map((_, idx) => {
          const x = 130 + idx * 5
          return (
            <line
              key={x}
              x1={x}
              y1="40"
              x2={x}
              y2="50"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
              strokeLinecap="round"
            />
          )
        })}

        {/* Left & Right 5 selectable plates */}
        {heights.map((h, i) => {
          const active = i < engaged
          const y = 45 - h / 2 + (active ? -2.5 : 1.5)
          const fill = active ? `url(#${orangePlateGrad})` : `url(#${darkPlateGrad})`
          const stroke = active ? 'rgba(255,224,160,0.65)' : 'rgba(255,255,255,0.08)'
          return (
            <g key={h} className="transition-all duration-200">
              <rect
                x={leftPositions[i]}
                y={y}
                width="8"
                height={h}
                rx="2.5"
                fill={fill}
                stroke={stroke}
                strokeWidth="0.9"
                opacity={active ? 1 : 0.65}
              />
              <rect
                x={rightPositions[i]}
                y={y}
                width="8"
                height={h}
                rx="2.5"
                fill={fill}
                stroke={stroke}
                strokeWidth="0.9"
                opacity={active ? 1 : 0.65}
              />
            </g>
          )
        })}

        {/* Left Bowflex selector dial ring */}
        <g>
          <circle cx="38" cy="45" r="17.5" fill="#141416" stroke={`url(#${dialRingGrad})`} strokeWidth="2.4" />
          <circle cx="38" cy="45" r="13" fill="#1C1C20" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" />
          <text
            x="38"
            y="49"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={String(weight).length > 2 ? '9.5' : '11'}
            fontWeight="700"
            fontFamily="SF Pro Rounded, -apple-system, system-ui, sans-serif"
          >
            {weight}
          </text>
        </g>

        {/* Right Bowflex selector dial ring */}
        <g>
          <circle cx="282" cy="45" r="17.5" fill="#141416" stroke={`url(#${dialRingGrad})`} strokeWidth="2.4" />
          <circle cx="282" cy="45" r="13" fill="#1C1C20" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" />
          <text
            x="282"
            y="49"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={String(weight).length > 2 ? '9.5' : '11'}
            fontWeight="700"
            fontFamily="SF Pro Rounded, -apple-system, system-ui, sans-serif"
          >
            {weight}
          </text>
          {isHalfStep && (
            <circle cx="294" cy="31" r="3" fill="#FF9F0A" stroke="#000000" strokeWidth="1" />
          )}
        </g>

        {/* Pair / Single indicator pill */}
        <text
          x="160"
          y="22"
          textAnchor="middle"
          fill={singleDumbbell ? '#8E8E93' : '#FF9F0A'}
          fontSize="9"
          fontWeight="700"
          letterSpacing="0.08em"
        >
          {singleDumbbell ? 'SINGLE 552 DUMBBELL' : 'PAIR ×2 · DIAL BOTH SIDES'}
        </text>
      </svg>
    )
  }

  if (equipment === 'bowflex-2080') {
    const heights = [54, 50, 46, 42, 37, 32]
    const leftPositions = [66, 56.5, 47, 37.5, 28, 18.5]
    const rightPositions = [247, 256.5, 266, 275.5, 285, 294.5]

    return (
      <svg
        viewBox="0 0 320 92"
        className="mx-auto block h-[82px] w-full max-w-[310px]"
        role="img"
        aria-label={`Bowflex 2080 barbell dialed to ${weight} lbs with ${engaged} of 6 plates per side engaged`}
      >
        <defs>
          <linearGradient id={orangePlateGrad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFB340" />
            <stop offset="50%" stopColor="#FF9F0A" />
            <stop offset="100%" stopColor="#C96D00" />
          </linearGradient>
          <linearGradient id={titaniumGrad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6D6D75" />
            <stop offset="50%" stopColor="#3A3A42" />
            <stop offset="100%" stopColor="#1E1E22" />
          </linearGradient>
          <linearGradient id={darkPlateGrad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2A2A30" />
            <stop offset="100%" stopColor="#17171A" />
          </linearGradient>
        </defs>

        {/* Left & right rack cradle rails */}
        <rect x="14" y="76" width="66" height="7" rx="3.5" fill="#101012" stroke="rgba(255,255,255,0.08)" strokeWidth="0.9" />
        <rect x="240" y="76" width="66" height="7" rx="3.5" fill="#101012" stroke="rgba(255,255,255,0.08)" strokeWidth="0.9" />

        {/* Full-length machined barbell shaft */}
        <rect x="10" y="42.5" width="300" height="6" rx="3" fill={`url(#${titaniumGrad})`} />

        {/* Dual grip knurling zones */}
        {[98, 103, 108, 113, 118, 123, 128, 133, 187, 192, 197, 202, 207, 212, 217, 222].map((x) => (
          <line
            key={x}
            x1={x}
            y1="43"
            x2={x}
            y2="48"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1"
          />
        ))}

        {/* Base 20-lb locking collars */}
        <rect
          x="76"
          y="33"
          width="8"
          height="25"
          rx="2.5"
          fill="#2D2D33"
          stroke="#FF9F0A"
          strokeOpacity="0.55"
          strokeWidth="1"
        />
        <rect
          x="236"
          y="33"
          width="8"
          height="25"
          rx="2.5"
          fill="#2D2D33"
          stroke="#FF9F0A"
          strokeOpacity="0.55"
          strokeWidth="1"
        />

        {/* Progressive end plates (6 per side) */}
        {heights.map((h, i) => {
          const active = i < engaged
          const y = 45.5 - h / 2 + (active ? -2.5 : 1.5)
          const fill = active ? `url(#${orangePlateGrad})` : `url(#${darkPlateGrad})`
          const stroke = active ? 'rgba(255,224,160,0.65)' : 'rgba(255,255,255,0.08)'
          return (
            <g key={h} className="transition-all duration-200">
              <rect
                x={leftPositions[i]}
                y={y}
                width="7"
                height={h}
                rx="2"
                fill={fill}
                stroke={stroke}
                strokeWidth="0.85"
                opacity={active ? 1 : 0.65}
              />
              <rect
                x={rightPositions[i]}
                y={y}
                width="7"
                height={h}
                rx="2"
                fill={fill}
                stroke={stroke}
                strokeWidth="0.85"
                opacity={active ? 1 : 0.65}
              />
            </g>
          )
        })}

        {/* Center SelectTech 2080 readout collar */}
        <rect
          x="139"
          y="34"
          width="42"
          height="23"
          rx="8"
          fill="#151518"
          stroke="#FF9F0A"
          strokeWidth="1.6"
        />
        <text
          x="160"
          y="49.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11.5"
          fontWeight="700"
          fontFamily="SF Pro Rounded, -apple-system, system-ui, sans-serif"
        >
          {weight}
        </text>
        <text
          x="160"
          y="20"
          textAnchor="middle"
          fill="#FF9F0A"
          fontSize="9"
          fontWeight="700"
          letterSpacing="0.08em"
        >
          2080 BARBELL · TOTAL LOAD
        </text>
      </svg>
    )
  }

  // bowflex-840 Kettlebell silhouette with 5 internal stacked weight plates + top handle dial
  const stackY = [46, 53.2, 60.4, 67.6, 74.8]

  return (
    <svg
      viewBox="0 0 320 92"
      className="mx-auto block h-[82px] w-full max-w-[310px]"
      role="img"
      aria-label={`Bowflex 840 kettlebell dialed to ${weight} lbs with ${engaged} of 5 internal plates engaged`}
    >
      <defs>
        <linearGradient id={orangePlateGrad} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#D67A00" />
          <stop offset="50%" stopColor="#FF9F0A" />
          <stop offset="100%" stopColor="#FFB340" />
        </linearGradient>
        <linearGradient id={titaniumGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4A4A52" />
          <stop offset="100%" stopColor="#1B1B1F" />
        </linearGradient>
        <linearGradient id={dialRingGrad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF453A" />
          <stop offset="100%" stopColor="#FF9F0A" />
        </linearGradient>
      </defs>

      {/* Left/right subtle spec telemetry */}
      <text
        x="62"
        y="50"
        textAnchor="middle"
        fill="#8E8E93"
        fontSize="8.5"
        fontWeight="600"
        letterSpacing="0.08em"
      >
        SELECTTECH
      </text>
      <text
        x="62"
        y="62"
        textAnchor="middle"
        fill="#FFFFFF"
        fillOpacity="0.85"
        fontSize="11"
        fontWeight="700"
      >
        840 KB
      </text>

      <text
        x="258"
        y="50"
        textAnchor="middle"
        fill="#8E8E93"
        fontSize="8.5"
        fontWeight="600"
        letterSpacing="0.08em"
      >
        RANGE
      </text>
      <text
        x="258"
        y="62"
        textAnchor="middle"
        fill="#FF9F0A"
        fontSize="11"
        fontWeight="700"
      >
        8–40 LB
      </text>

      {/* Base dock */}
      <rect
        x="114"
        y="82"
        width="92"
        height="6"
        rx="3"
        fill="#101012"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="0.9"
      />

      {/* Ergonomic top handle arch */}
      <path
        d="M132 34 C132 9, 188 9, 188 34"
        fill="none"
        stroke={`url(#${titaniumGrad})`}
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <path
        d="M136 33 C136 14, 184 14, 184 33"
        fill="none"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Sculpted kettlebell outer shell */}
      <path
        d="M126 32 H194 C202 32 206 42 204 58 L201 79 C200 83 196 85 191 85 H129 C124 85 120 83 119 79 L116 58 C114 42 118 32 126 32 Z"
        fill="#1C1C20"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1.2"
      />

      {/* Internal cutaway chamber */}
      <rect
        x="126"
        y="43"
        width="68"
        height="39"
        rx="6"
        fill="#0F0F11"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth="0.9"
      />

      {/* Central selector lock pin */}
      <rect x="158" y="38" width="4" height="42" rx="2" fill="#2A2A30" />

      {/* 5 Stacked internal weight plates (engaged top-down from top dial) */}
      {stackY.map((y, idx) => {
        const active = idx < engaged
        return (
          <rect
            key={y}
            x="130"
            y={active ? y - 1.2 : y}
            width="60"
            height="5.2"
            rx="2"
            fill={active ? `url(#${orangePlateGrad})` : '#25252A'}
            stroke={active ? 'rgba(255,224,160,0.65)' : 'rgba(255,255,255,0.07)'}
            strokeWidth="0.8"
            opacity={active ? 1 : 0.65}
            className="transition-all duration-200"
          />
        )
      })}

      {/* Top handle selector dial readout */}
      <circle
        cx="160"
        cy="31"
        r="12"
        fill="#141416"
        stroke={`url(#${dialRingGrad})`}
        strokeWidth="2.2"
      />
      <text
        x="160"
        y="34.8"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="10.5"
        fontWeight="700"
        fontFamily="SF Pro Rounded, -apple-system, system-ui, sans-serif"
      >
        {weight}
      </text>
    </svg>
  )
}

export function BowflexDialPicker({
  equipment,
  exercise,
  weight,
  muted = false,
  onSelectWeight,
  onClose,
}: BowflexDialPickerProps) {
  const increments = getIncrements(equipment)
  const snappedWeight = snapToBowflexWeight(equipment, weight)
  const activeIndex = Math.max(0, increments.indexOf(snappedWeight))
  const totalLoad = getTotalLoadLbs(exercise, snappedWeight)
  const plateInfo = getPlateEngagement(equipment, snappedWeight)

  const wheelRef = useRef<HTMLDivElement | null>(null)
  const initializedEquipmentRef = useRef<BowflexEquipmentId | null>(null)
  const lastReportedWeightRef = useRef<number>(snappedWeight)
  const programmaticTargetLeftRef = useRef<number | null>(null)
  const scrollIdleTimerRef = useRef<number | null>(null)
  const wheelDeltaAccumRef = useRef<number>(0)
  const lastWheelTsRef = useRef<number>(0)

  const clearProgrammaticLock = useCallback(() => {
    programmaticTargetLeftRef.current = null
    if (scrollIdleTimerRef.current !== null) {
      window.clearTimeout(scrollIdleTimerRef.current)
      scrollIdleTimerRef.current = null
    }
  }, [])

  const armProgrammaticIdleUnlock = useCallback(() => {
    if (scrollIdleTimerRef.current !== null) {
      window.clearTimeout(scrollIdleTimerRef.current)
    }
    scrollIdleTimerRef.current = window.setTimeout(() => {
      programmaticTargetLeftRef.current = null
      scrollIdleTimerRef.current = null
    }, 140)
  }, [])

  const startProgrammaticScroll = useCallback(
    (targetLeft: number) => {
      programmaticTargetLeftRef.current = targetLeft
      armProgrammaticIdleUnlock()
    },
    [armProgrammaticIdleUnlock],
  )

  // Detect native scrollend (with cleanup of any pending idle fallback timer)
  useEffect(() => {
    const el = wheelRef.current
    if (!el) return
    const handleScrollEnd = () => {
      if (programmaticTargetLeftRef.current !== null) {
        clearProgrammaticLock()
      }
    }
    el.addEventListener('scrollend', handleScrollEnd)
    return () => {
      el.removeEventListener('scrollend', handleScrollEnd)
      clearProgrammaticLock()
    }
  }, [clearProgrammaticLock])

  // Center wheel on initial mount, equipment switch, and external weight changes
  useEffect(() => {
    const el = wheelRef.current
    if (!el) return
    const targetLeft = activeIndex * ITEM_WIDTH

    if (initializedEquipmentRef.current !== equipment) {
      initializedEquipmentRef.current = equipment
      lastReportedWeightRef.current = snappedWeight
      startProgrammaticScroll(targetLeft)
      el.scrollLeft = targetLeft
      return
    }

    if (snappedWeight !== lastReportedWeightRef.current) {
      lastReportedWeightRef.current = snappedWeight
      startProgrammaticScroll(targetLeft)
      el.scrollTo({ left: targetLeft, behavior: 'smooth' })
    }
  }, [activeIndex, equipment, snappedWeight, startProgrammaticScroll])

  const selectDetent = useCallback(
    (nextWeight: number) => {
      const idx = increments.indexOf(nextWeight)
      if (idx === -1) return
      const targetLeft = idx * ITEM_WIDTH
      playDialClick(muted)
      lastReportedWeightRef.current = nextWeight
      startProgrammaticScroll(targetLeft)
      onSelectWeight(nextWeight)
      wheelRef.current?.scrollTo({ left: targetLeft, behavior: 'smooth' })
    },
    [increments, muted, onSelectWeight, startProgrammaticScroll],
  )

  // Translate desktop vertical mouse wheel smoothly into horizontal detent steps
  useEffect(() => {
    const el = wheelRef.current
    if (!el) return

    const handleNativeWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || event.deltaY === 0) {
        return
      }
      event.preventDefault()

      const now = performance.now()
      if (now - lastWheelTsRef.current > 180) {
        wheelDeltaAccumRef.current = 0
      }
      lastWheelTsRef.current = now
      wheelDeltaAccumRef.current += event.deltaY

      if (Math.abs(wheelDeltaAccumRef.current) < 28) return

      const direction = wheelDeltaAccumRef.current > 0 ? 1 : -1
      wheelDeltaAccumRef.current = 0
      const nextIndex = Math.max(
        0,
        Math.min(increments.length - 1, activeIndex + direction),
      )
      const nextWeight = increments[nextIndex]
      if (nextWeight !== undefined && nextIndex !== activeIndex) {
        selectDetent(nextWeight)
      }
    }

    el.addEventListener('wheel', handleNativeWheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', handleNativeWheel)
    }
  }, [activeIndex, increments, selectDetent])

  const handleWheelScroll = () => {
    const el = wheelRef.current
    if (!el) return

    const targetLeft = programmaticTargetLeftRef.current
    if (targetLeft !== null) {
      if (Math.abs(el.scrollLeft - targetLeft) <= 1.5) {
        clearProgrammaticLock()
      } else {
        armProgrammaticIdleUnlock()
      }
      return
    }

    const idx = Math.max(
      0,
      Math.min(increments.length - 1, Math.round(el.scrollLeft / ITEM_WIDTH)),
    )
    const candidate = increments[idx]
    if (candidate !== undefined && candidate !== lastReportedWeightRef.current) {
      lastReportedWeightRef.current = candidate
      playDialClick(muted)
      onSelectWeight(candidate)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      nextIndex = Math.max(0, activeIndex - 1)
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      nextIndex = Math.min(increments.length - 1, activeIndex + 1)
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = increments.length - 1
    }

    if (nextIndex === null) return
    event.preventDefault()
    const nextWeight = increments[nextIndex]
    if (nextWeight !== undefined && nextWeight !== snappedWeight) {
      selectDetent(nextWeight)
    }
  }

  const minWeight = increments[0]
  const midWeight = increments[Math.floor((increments.length - 1) / 2)]
  const maxWeight = increments[increments.length - 1]
  const atMin = activeIndex <= 0
  const atMax = activeIndex >= increments.length - 1

  const dialInstruction =
    equipment === 'bowflex-552' && !exercise.singleDumbbell
      ? `Dial BOTH 552 handles to ${snappedWeight} · ${totalLoad} lbs total`
      : equipment === 'bowflex-552'
        ? `Dial SINGLE 552 handle to ${snappedWeight} lbs`
        : equipment === 'bowflex-2080'
          ? `Set 2080 Barbell dial to ${snappedWeight} lbs`
          : `Set 840 Kettlebell dial to ${snappedWeight} lbs`

  return (
    <div className="mt-2.5 overflow-hidden rounded-[16px] border border-white/[0.1] bg-gradient-to-b from-[#17171A] via-[#1C1C20] to-[#121214] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      {/* Top machined header + Done button */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold tracking-[0.12em] text-[#FF9F0A]">
              {EQUIPMENT_SERIES_LABEL[equipment]}
            </span>
            <span className="text-[#48484A]">·</span>
            <span className="truncate text-[10px] font-medium text-[#8E8E93] tabular-nums">
              {plateInfo.caption}
            </span>
          </div>
          <div className="font-rounded text-[16px] font-bold text-white tabular-nums">
            {formatDialWeight(exercise, snappedWeight)}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            playDialClick(muted)
            onClose()
          }}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#FF9F0A] px-3 text-[12px] font-semibold text-black transition active:opacity-75"
        >
          <Check className="h-3.5 w-3.5 stroke-[2.8]" />
          <span>Done</span>
        </button>
      </div>

      {/* Dynamic Plate-Engagement SVG Graphic */}
      <div className="mt-2 rounded-[12px] border border-white/[0.05] bg-[#101012]/90 px-2 py-1.5">
        <BowflexPlateGraphic
          equipment={equipment}
          weight={snappedWeight}
          singleDumbbell={exercise.singleDumbbell}
          engaged={plateInfo.engaged}
          isHalfStep={plateInfo.isHalfStep}
        />
      </div>

      {/* Tactile Rotary Click-Stop Detent Wheel */}
      <div className="relative mt-2.5 overflow-hidden rounded-[14px] border border-white/[0.08] bg-gradient-to-b from-[#0C0C0E] via-[#212126] to-[#0C0C0E] shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)]">
        {/* Centered glowing orange index marker */}
        <div
          className="pointer-events-none absolute inset-y-0 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center justify-between"
          aria-hidden="true"
        >
          <div className="h-0 w-0 border-x-[5px] border-t-[6px] border-x-transparent border-t-[#FF9F0A] drop-shadow-[0_0_6px_rgba(255,159,10,0.95)]" />
          <div className="w-[1.5px] flex-1 bg-gradient-to-b from-[#FF9F0A]/75 via-[#FF9F0A]/15 to-[#FF9F0A]/75" />
          <div className="h-0 w-0 border-x-[5px] border-b-[6px] border-x-transparent border-b-[#FF9F0A] drop-shadow-[0_0_6px_rgba(255,159,10,0.95)]" />
        </div>

        {/* Cylindrical metallic edge vignettes */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-[#0C0C0E] via-[#0C0C0E]/80 to-transparent"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#0C0C0E] via-[#0C0C0E]/80 to-transparent"
          aria-hidden="true"
        />

        {/* Snap-scrollable detent ruler */}
        <div
          ref={wheelRef}
          tabIndex={0}
          onScroll={handleWheelScroll}
          onPointerDown={clearProgrammaticLock}
          onTouchStart={clearProgrammaticLock}
          onKeyDown={handleKeyDown}
          role="listbox"
          aria-label={`${EQUIPMENT_SERIES_LABEL[equipment]} weight dial`}
          className="flex snap-x snap-mandatory items-center overflow-x-auto py-2 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#FF9F0A]/70 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div
            className="shrink-0"
            style={{ width: `calc(50% - ${ITEM_WIDTH / 2}px)` }}
            aria-hidden="true"
          />

          {increments.map((step) => {
            const isActive = step === snappedWeight
            return (
              <button
                key={step}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => selectDetent(step)}
                style={{ width: `${ITEM_WIDTH}px` }}
                className="group relative flex h-[54px] shrink-0 snap-center flex-col items-center justify-between py-1 transition active:scale-95"
              >
                {/* Top metallic knurl ruler ticks */}
                <div className="flex w-full items-start justify-center gap-2">
                  <span className="h-1.5 w-[1px] rounded-full bg-white/[0.14]" />
                  <span
                    className={`w-[2px] rounded-full transition-all ${
                      isActive
                        ? 'h-3 bg-[#FF9F0A] shadow-[0_0_8px_rgba(255,159,10,0.85)]'
                        : 'h-2 bg-white/[0.32]'
                    }`}
                  />
                  <span className="h-1.5 w-[1px] rounded-full bg-white/[0.14]" />
                </div>

                {/* Weight detent numeral */}
                <span
                  className={`font-rounded rounded-[8px] px-1.5 py-0.5 text-[14px] font-bold tabular-nums transition-all ${
                    isActive
                      ? 'scale-110 bg-[#FF9F0A]/18 text-[#FF9F0A] ring-1 ring-[#FF9F0A]/50'
                      : 'text-[#A1A1A6] group-hover:text-white'
                  }`}
                >
                  {step}
                </span>

                {/* Bottom subtle tick */}
                <span
                  className={`h-1.5 w-[1.5px] rounded-full ${
                    isActive ? 'bg-[#FF9F0A]/80' : 'bg-white/[0.15]'
                  }`}
                />
              </button>
            )
          })}

          <div
            className="shrink-0"
            style={{ width: `calc(50% - ${ITEM_WIDTH / 2}px)` }}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Quick fine-step +/- and Min / Mid / Max jump pills */}
      <div className="mt-2.5 flex items-center justify-between gap-1.5">
        <button
          type="button"
          disabled={atMin}
          onClick={() => {
            if (!atMin) selectDetent(increments[activeIndex - 1])
          }}
          aria-label="Step down one dial click"
          className="flex h-9 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#2C2C2E] text-white transition active:bg-[#3A3A3C] disabled:opacity-30"
        >
          <Minus className="h-4 w-4 stroke-[2.4]" />
        </button>

        <div className="grid flex-1 grid-cols-3 gap-1">
          {(
            [
              { label: 'Min', value: minWeight },
              { label: 'Mid', value: midWeight },
              { label: 'Max', value: maxWeight },
            ] as const
          ).map((preset) => {
            const isCurrent = preset.value === snappedWeight
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => selectDetent(preset.value)}
                className={`h-9 rounded-[10px] px-1.5 text-[11px] font-semibold tabular-nums transition ${
                  isCurrent
                    ? 'bg-[#FF9F0A]/20 text-[#FF9F0A] ring-1 ring-[#FF9F0A]/45'
                    : 'bg-[#252528] text-[#EBEBF5]/80 active:bg-[#3A3A3C]'
                }`}
              >
                {preset.label} {preset.value}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          disabled={atMax}
          onClick={() => {
            if (!atMax) selectDetent(increments[activeIndex + 1])
          }}
          aria-label="Step up one dial click"
          className="flex h-9 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FF9F0A]/20 text-[#FF9F0A] transition active:bg-[#FF9F0A]/30 disabled:opacity-30"
        >
          <Plus className="h-4 w-4 stroke-[2.4]" />
        </button>
      </div>

      {/* Exact Gym Dial Instruction */}
      <p className="mt-2.5 text-center text-[11px] font-medium text-[#EBEBF5]/75 tabular-nums">
        {dialInstruction}
      </p>
    </div>
  )
}

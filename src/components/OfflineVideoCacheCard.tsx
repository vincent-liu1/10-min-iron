import {
  CheckCircle2,
  Download,
  Film,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CORE_WEEK_VOICE_CLIP_IDS } from '../data/coachVoiceClips'
import {
  ALL_VIDEO_DEMO_IDS,
  clearDemoVideoCache,
  getCoachVideoId,
  getOfflineVideoCacheStatus,
  precacheAllDemoVideos,
  precacheDemoVideoSubset,
  VIDEO_DEMO_IDS,
  type CoachMomentKind,
  type OfflineVideoCacheStatus,
} from '../data/demoVideos'
import { DEFAULT_SCHEDULE, WEEK_DAY_ORDER } from '../data/schedule'
import type { AppDataState } from '../types'

const DEFAULT_VIDEO_COUNT = ALL_VIDEO_DEMO_IDS.length
const COACH_MOMENTS: readonly CoachMomentKind[] = [
  'ready',
  'rest-recover',
  'victory',
]

interface OfflineVideoCacheCardProps {
  state?: AppDataState
}

type DownloadMode = 'week' | 'all'

export function OfflineVideoCacheCard({ state }: OfflineVideoCacheCardProps) {
  const [status, setStatus] = useState<OfflineVideoCacheStatus | null>(null)
  const [downloadMode, setDownloadMode] = useState<DownloadMode | null>(null)
  const [isClearing, setIsClearing] = useState(false)
  const [progress, setProgress] = useState<{ cached: number; total: number }>({
    cached: 0,
    total: DEFAULT_VIDEO_COUNT,
  })
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [cachedRoutineSig, setCachedRoutineSig] = useState<string | null>(null)

  const abortControllerRef = useRef<AbortController | null>(null)
  const mountedRef = useRef(true)

  const customDayExercises = state?.settings.customDayExercises
  const defaultAbsFinisher = state?.settings.defaultAbsFinisher ?? 'dead-bugs'

  const weekRoutineVideoIds = useMemo(() => {
    const ids = new Set<string>()
    for (const dow of WEEK_DAY_ORDER) {
      const base = DEFAULT_SCHEDULE[dow]
      const pair = customDayExercises?.[dow] ?? {
        exerciseAId: base.exerciseAId,
        exerciseBId: base.exerciseBId,
      }
      if (VIDEO_DEMO_IDS.has(pair.exerciseAId)) ids.add(pair.exerciseAId)
      if (VIDEO_DEMO_IDS.has(pair.exerciseBId)) ids.add(pair.exerciseBId)
      if (base.isBikeDay) {
        if (VIDEO_DEMO_IDS.has('stationary-bike-sprint')) {
          ids.add('stationary-bike-sprint')
        }
        if (VIDEO_DEMO_IDS.has('stationary-bike-steady')) {
          ids.add('stationary-bike-steady')
        }
        if (VIDEO_DEMO_IDS.has(defaultAbsFinisher)) {
          ids.add(defaultAbsFinisher)
        }
      }
    }
    for (const kind of COACH_MOMENTS) {
      const coachId = getCoachVideoId(kind)
      if (VIDEO_DEMO_IDS.has(coachId)) ids.add(coachId)
    }
    for (const voiceClipId of CORE_WEEK_VOICE_CLIP_IDS) {
      if (VIDEO_DEMO_IDS.has(voiceClipId)) ids.add(voiceClipId)
    }
    return Array.from(ids)
  }, [customDayExercises, defaultAbsFinisher])

  const weekRoutineSignature = useMemo(
    () => weekRoutineVideoIds.join(','),
    [weekRoutineVideoIds],
  )

  useEffect(() => {
    mountedRef.current = true
    let cancelled = false

    void getOfflineVideoCacheStatus()
      .then((nextStatus) => {
        if (!cancelled && mountedRef.current) {
          setStatus(nextStatus)
        }
      })
      .catch(() => {
        if (!cancelled && mountedRef.current) {
          setStatus({
            cachedCount: 0,
            totalCount: DEFAULT_VIDEO_COUNT,
            supported: false,
          })
        }
      })

    return () => {
      cancelled = true
      mountedRef.current = false
      abortControllerRef.current?.abort()
    }
  }, [])

  const isDownloading = downloadMode !== null
  const totalCount = status?.totalCount || DEFAULT_VIDEO_COUNT
  const approxDownloadMb = Math.round(totalCount * 0.62)
  const approxWeekMb = Math.max(1, Math.round(weekRoutineVideoIds.length * 0.62))
  const cachedCount = status?.cachedCount ?? 0
  const supported = status?.supported ?? true
  const isChecking = status === null
  const allReady = supported && totalCount > 0 && cachedCount >= totalCount
  const weekRoutineReady =
    allReady || (cachedCount >= weekRoutineVideoIds.length && cachedRoutineSig === weekRoutineSignature)

  const handleDownload = async (mode: DownloadMode) => {
    if (isDownloading || isClearing || !supported) return

    const controller = new AbortController()
    abortControllerRef.current = controller
    setDownloadMode(mode)
    setErrorMessage(null)

    const targetTotal =
      mode === 'week' ? weekRoutineVideoIds.length : totalCount
    setProgress({
      cached: mode === 'all' ? cachedCount : 0,
      total: targetTotal,
    })

    let latestSubsetCached = 0

    try {
      const result =
        mode === 'week'
          ? await precacheDemoVideoSubset(
              weekRoutineVideoIds,
              (cached, total) => {
                latestSubsetCached = cached
                if (!mountedRef.current) return
                setProgress({ cached, total })
              },
              controller.signal,
            )
          : await precacheAllDemoVideos((cached, total) => {
              latestSubsetCached = cached
              if (!mountedRef.current) return
              setProgress({ cached, total })
            }, controller.signal)

      let finalStatus: OfflineVideoCacheStatus = result
      if (result.quotaExceeded && result.cachedCount === 0) {
        try {
          const refreshed = await getOfflineVideoCacheStatus()
          if (refreshed.supported) {
            finalStatus = { ...refreshed, quotaExceeded: true }
          }
        } catch {
          // Keep result
        }
      }

      if (mountedRef.current) {
        // Keep supported: true on quota errors so Retry & Clear Cache stay active
        setStatus(
          finalStatus.quotaExceeded
            ? { ...finalStatus, supported: true }
            : finalStatus,
        )

        if (finalStatus.quotaExceeded) {
          setErrorMessage(
            `Device storage limit reached — cached ${finalStatus.cachedCount} / ${finalStatus.totalCount} videos. Clear space or cache just this week's routine.`,
          )
        } else if (!controller.signal.aborted && finalStatus.supported) {
          if (mode === 'week') {
            if (latestSubsetCached >= weekRoutineVideoIds.length) {
              setCachedRoutineSig(weekRoutineSignature)
            } else {
              setErrorMessage(
                `Cached ${latestSubsetCached} / ${weekRoutineVideoIds.length} routine videos — check Wi-Fi and tap again to finish.`,
              )
            }
          } else if (
            finalStatus.totalCount > 0 &&
            finalStatus.cachedCount < finalStatus.totalCount
          ) {
            setErrorMessage(
              `Cached ${finalStatus.cachedCount} / ${finalStatus.totalCount} videos — check Wi-Fi and tap again to finish.`,
            )
          }
        }
      }
    } catch {
      if (mountedRef.current) {
        if (!controller.signal.aborted) {
          setErrorMessage(
            'Download interrupted — check your Wi-Fi connection and retry.',
          )
        }
        try {
          const refreshed = await getOfflineVideoCacheStatus()
          if (mountedRef.current && refreshed.supported) {
            setStatus(refreshed)
          }
        } catch {
          // Keep last known status if refresh fails
        }
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
      }
      if (mountedRef.current) {
        setDownloadMode(null)
      }
    }
  }

  const handleCancelDownload = () => {
    abortControllerRef.current?.abort()
  }

  const handleClearCache = async () => {
    if (isDownloading || isClearing || !supported) return
    setIsClearing(true)
    setErrorMessage(null)

    try {
      await clearDemoVideoCache()
      const refreshed = await getOfflineVideoCacheStatus()
      if (mountedRef.current) {
        setStatus(refreshed)
        setCachedRoutineSig(null)
      }
    } catch {
      if (mountedRef.current) {
        setErrorMessage('Unable to clear cached videos right now.')
      }
    } finally {
      if (mountedRef.current) {
        setIsClearing(false)
      }
    }
  }

  const progressPercent =
    progress.total > 0
      ? Math.min(100, Math.round((progress.cached / progress.total) * 100))
      : 0

  return (
    <section className="ios-card p-4">
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            allReady || weekRoutineReady
              ? 'bg-[#30D158]/15 text-[#30D158]'
              : 'bg-[#FF9F0A]/15 text-[#FF9F0A]'
          }`}
        >
          <Film className="h-4 w-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-[15px] font-semibold text-white">
              Offline Studio Videos
            </h2>

            {isChecking ? (
              <span className="inline-flex items-center rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#8E8E93]">
                Checking…
              </span>
            ) : !supported ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#8E8E93]">
                <WifiOff className="h-3 w-3" /> Unavailable
              </span>
            ) : allReady ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#30D158]/15 px-2 py-0.5 text-[11px] font-semibold text-[#30D158] tabular-nums">
                <CheckCircle2 className="h-3 w-3" />
                {cachedCount} / {totalCount} Ready
              </span>
            ) : weekRoutineReady ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#30D158]/15 px-2 py-0.5 text-[11px] font-semibold text-[#30D158] tabular-nums">
                <CheckCircle2 className="h-3 w-3" />
                Week Ready ({cachedCount}/{totalCount})
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#8E8E93] tabular-nums">
                {cachedCount} / {totalCount} Cached
              </span>
            )}
          </div>

          <p className="mt-1 text-[12px] leading-snug text-[#8E8E93]">
            {supported
              ? `Cache just this week’s active lifts + spoken coach cues (~${approxWeekMb} MB) or pre-download all ${totalCount} studio videos (~${approxDownloadMb} MB) for zero-buffer offline playback.`
              : 'Offline video caching requires a browser with Cache Storage support over HTTPS.'}
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="mt-3 rounded-[12px] bg-[#FF453A]/15 px-3 py-2 text-[12px] font-medium text-[#FF453A]">
          {errorMessage}
        </div>
      )}

      {supported && (
        <div className="mt-3">
          {isDownloading ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[12px] font-medium tabular-nums">
                <span className="text-white">
                  {downloadMode === 'week'
                    ? `Caching Week’s Routine (${progress.cached} / ${progress.total})…`
                    : `Downloading ${progress.cached} / ${progress.total}…`}
                </span>
                <span className="text-[#FF9F0A]">{progressPercent}%</span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-[#2C2C2E]"
                role="progressbar"
                aria-valuenow={progress.cached}
                aria-valuemin={0}
                aria-valuemax={progress.total}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#FF9F0A] to-[#30D158] transition-[width] duration-200 ease-out"
                  style={{ width: `${Math.max(4, progressPercent)}%` }}
                />
              </div>
              <button
                type="button"
                onClick={handleCancelDownload}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#2C2C2E] text-[13px] font-semibold text-white transition active:bg-[#3A3A3C]"
              >
                <X className="h-4 w-4 text-[#8E8E93]" />
                <span>Cancel</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {allReady ? (
                <button
                  type="button"
                  disabled
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#30D158]/15 px-4 text-[13px] font-semibold text-[#30D158]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>All {totalCount} Videos Ready Offline ✓</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isChecking || isClearing || weekRoutineVideoIds.length === 0}
                    onClick={() => void handleDownload('week')}
                    className={`flex h-11 w-full items-center justify-center gap-2 rounded-[12px] px-4 text-[13px] font-semibold transition active:opacity-75 disabled:opacity-40 ${
                      weekRoutineReady
                        ? 'bg-[#30D158]/15 text-[#30D158]'
                        : 'bg-[#FF9F0A] text-black'
                    }`}
                  >
                    {weekRoutineReady ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          This Week&apos;s Routine Ready ({weekRoutineVideoIds.length} clips)
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 stroke-[2.2]" />
                        <span>
                          Cache This Week&apos;s Routine (~{approxWeekMb} MB)
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isChecking || isClearing}
                    onClick={() => void handleDownload('all')}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-[12px] bg-[#2C2C2E] px-4 text-[12.5px] font-semibold text-white transition active:bg-[#3A3A3C] disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5 text-[#FF9F0A]" />
                    <span>
                      Download All {totalCount} (~{approxDownloadMb} MB)
                    </span>
                  </button>
                </>
              )}

              {cachedCount > 0 && (
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={() => void handleClearCache()}
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#2C2C2E]/80 text-[12px] font-medium text-[#8E8E93] transition active:bg-[#3A3A3C] active:text-white disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isClearing ? 'Clearing Cache…' : 'Clear Video Cache'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

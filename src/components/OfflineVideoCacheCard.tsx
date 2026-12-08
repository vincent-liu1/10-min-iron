import {
  CheckCircle2,
  Download,
  Film,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  ALL_VIDEO_DEMO_IDS,
  clearDemoVideoCache,
  getOfflineVideoCacheStatus,
  precacheAllDemoVideos,
  type OfflineVideoCacheStatus,
} from '../data/demoVideos'

const DEFAULT_VIDEO_COUNT = ALL_VIDEO_DEMO_IDS.length

export function OfflineVideoCacheCard() {
  const [status, setStatus] = useState<OfflineVideoCacheStatus | null>(null)
  const [isDownloading, setIsDownloading] = useState(false)
  const [isClearing, setIsClearing] = useState(false)
  const [progress, setProgress] = useState<{ cached: number; total: number }>({
    cached: 0,
    total: DEFAULT_VIDEO_COUNT,
  })
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const abortControllerRef = useRef<AbortController | null>(null)
  const mountedRef = useRef(true)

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

  const totalCount = status?.totalCount || DEFAULT_VIDEO_COUNT
  const approxDownloadMb = Math.round(totalCount * 0.62)
  const cachedCount = status?.cachedCount ?? 0
  const supported = status?.supported ?? true
  const isChecking = status === null
  const allReady = supported && totalCount > 0 && cachedCount >= totalCount

  const handleDownloadAll = async () => {
    if (isDownloading || isClearing || !supported) return

    const controller = new AbortController()
    abortControllerRef.current = controller
    setIsDownloading(true)
    setErrorMessage(null)
    setProgress({ cached: cachedCount, total: totalCount })

    try {
      const result = await precacheAllDemoVideos((cached, total) => {
        if (!mountedRef.current) return
        setProgress({ cached, total })
      }, controller.signal)

      if (mountedRef.current) {
        setStatus(result)
        if (
          !controller.signal.aborted &&
          result.supported &&
          result.totalCount > 0 &&
          result.cachedCount < result.totalCount
        ) {
          setErrorMessage(
            `Cached ${result.cachedCount} / ${result.totalCount} videos — check Wi-Fi and tap again to finish.`,
          )
        }
      }
    } catch {
      if (mountedRef.current) {
        if (!controller.signal.aborted) {
          setErrorMessage('Download interrupted — check your Wi-Fi connection and retry.')
        }
        try {
          const refreshed = await getOfflineVideoCacheStatus()
          if (mountedRef.current) {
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
        setIsDownloading(false)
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
            allReady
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
            ) : (
              <span className="inline-flex items-center rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#8E8E93] tabular-nums">
                {cachedCount} / {totalCount} Cached
              </span>
            )}
          </div>

          <p className="mt-1 text-[12px] leading-snug text-[#8E8E93]">
            {supported
              ? `Pre-download all ${totalCount} studio videos (~${approxDownloadMb} MB) over Wi-Fi for instant zero-buffer offline playback in your gym.`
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
                  Downloading {progress.cached} / {progress.total}…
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
            <>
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
                <button
                  type="button"
                  disabled={isChecking || isClearing}
                  onClick={() => void handleDownloadAll()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#FF9F0A] px-4 text-[13px] font-semibold text-black transition active:opacity-75 disabled:opacity-40"
                >
                  <Download className="h-4 w-4 stroke-[2.2]" />
                  <span>Download All {totalCount} Offline (~{approxDownloadMb} MB)</span>
                </button>
              )}

              {cachedCount > 0 && (
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={() => void handleClearCache()}
                  className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#2C2C2E]/80 text-[12px] font-medium text-[#8E8E93] transition active:bg-[#3A3A3C] active:text-white disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isClearing ? 'Clearing Cache…' : 'Clear Video Cache'}</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

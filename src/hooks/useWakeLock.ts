import { useEffect, useRef, useState } from 'react'

export function useWakeLock(active: boolean): {
  isSupported: boolean
  isLocked: boolean
} {
  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof navigator.wakeLock?.request === 'function'

  const [lockedState, setLockedState] = useState(false)
  const sentinelRef = useRef<WakeLockSentinel | null>(null)

  useEffect(() => {
    if (!active || !isSupported) {
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {})
      }
      sentinelRef.current = null
      return
    }

    let cancelled = false

    const acquire = async () => {
      try {
        if (cancelled || !navigator.wakeLock) return
        if (sentinelRef.current && !sentinelRef.current.released) return
        const sentinel = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void sentinel.release().catch(() => {})
          return
        }
        sentinelRef.current = sentinel
        setLockedState(true)
        sentinel.addEventListener('release', () => {
          if (!cancelled) setLockedState(false)
        })
      } catch {
        if (!cancelled) setLockedState(false)
      }
    }

    void acquire()

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && active) {
        void acquire()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {})
      }
      sentinelRef.current = null
    }
  }, [active, isSupported])

  return { isSupported, isLocked: active && isSupported && lockedState }
}

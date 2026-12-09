import { useEffect, useState } from 'react'

const DESKTOP_MEDIA_QUERY = '(min-width: 768px)'

/**
 * Matches Tailwind's `md:` breakpoint (768px) and `.duo-book-grid` unfolded split view.
 * Allows mounting only one active `<video>` decoder tree on mobile vs desktop/unfolded.
 */
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false
    }
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const mq = window.matchMedia(DESKTOP_MEDIA_QUERY)
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches)
    }
    mq.addEventListener('change', handleChange)
    return () => mq.removeEventListener('change', handleChange)
  }, [])

  return isDesktop
}

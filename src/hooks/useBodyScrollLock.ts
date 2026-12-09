import { useEffect } from 'react'

let activeLocks = 0
let previousBodyOverflow = ''
let previousHtmlOverflow = ''

/**
 * Reference-counted body scroll lock for modals & sheets.
 * Prevents iOS Safari background page scrolling while safely supporting nested modals.
 */
export function useBodyScrollLock(locked = true): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return

    if (activeLocks === 0) {
      previousBodyOverflow = document.body.style.overflow
      previousHtmlOverflow = document.documentElement.style.overflow
      document.body.style.overflow = 'hidden'
      document.documentElement.style.overflow = 'hidden'
    }
    activeLocks += 1

    return () => {
      activeLocks = Math.max(0, activeLocks - 1)
      if (activeLocks === 0) {
        document.body.style.overflow = previousBodyOverflow
        document.documentElement.style.overflow = previousHtmlOverflow
      }
    }
  }, [locked])
}

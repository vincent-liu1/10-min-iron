import { useCallback, useEffect, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  )
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent
  const isAppleMobile = /iPhone|iPad|iPod/i.test(ua)
  const isIPadOS =
    window.navigator.platform === 'MacIntel' &&
    window.navigator.maxTouchPoints > 1
  return isAppleMobile || isIPadOS
}

export interface PWAInstallState {
  isStandalone: boolean
  isIOS: boolean
  isSecureContext: boolean
  canPromptInstall: boolean
  offlineReady: boolean
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
}

export function usePWAInstall(): PWAInstallState {
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandalone())
  const [isIOS] = useState<boolean>(() => detectIOS())
  const [isSecureContext] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.isSecureContext : true,
  )
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [offlineReady, setOfflineReady] = useState<boolean>(false)

  useEffect(() => {
    // Register Workbox offline Service Worker (active on HTTPS & localhost)
    if ('serviceWorker' in navigator && window.isSecureContext) {
      registerSW({
        immediate: true,
        onOfflineReady() {
          setOfflineReady(true)
        },
      })
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setIsStandalone(true)
      setDeferredPrompt(null)
    }

    const mediaQuery = window.matchMedia('(display-mode: standalone)')
    const handleDisplayChange = () => setIsStandalone(detectStandalone())

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleAppInstalled)
    mediaQuery.addEventListener('change', handleDisplayChange)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleAppInstalled)
      mediaQuery.removeEventListener('change', handleDisplayChange)
    }
  }, [])

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) return 'unavailable' as const
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null)
    }
    return choice.outcome
  }, [deferredPrompt])

  return {
    isStandalone,
    isIOS,
    isSecureContext,
    canPromptInstall: deferredPrompt !== null,
    offlineReady,
    triggerInstall,
  }
}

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
  const [offlineReady, setOfflineReady] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return false
    return Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller)
  })

  useEffect(() => {
    let cleanupSW: (() => void) | undefined

    // Register Workbox offline Service Worker (active on HTTPS & localhost)
    if ('serviceWorker' in navigator && window.isSecureContext) {
      const hadController = Boolean(navigator.serviceWorker.controller)
      let refreshing = false
      const handleControllerChange = () => {
        if (!hadController || refreshing) return
        refreshing = true
        window.location.reload()
      }
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange)

      let registrationRef: ServiceWorkerRegistration | undefined
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          void registrationRef?.update()
        }
      }
      document.addEventListener('visibilitychange', handleVisibilityChange)

      registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          registrationRef = registration
          void registration?.update()
        },
        onOfflineReady() {
          setOfflineReady(true)
        },
      })

      cleanupSW = () => {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange)
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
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
      cleanupSW?.()
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleAppInstalled)
      mediaQuery.removeEventListener('change', handleDisplayChange)
    }
  }, [])

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) return 'unavailable' as const
    const promptEvent = deferredPrompt
    setDeferredPrompt(null)
    try {
      await promptEvent.prompt()
      const choice = await promptEvent.userChoice
      return choice.outcome
    } catch {
      return 'dismissed' as const
    }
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

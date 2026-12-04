import {
  CheckCircle2,
  Download,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react'
import type { PWAInstallState } from '../hooks/usePWAInstall'

interface InstallAppCardProps {
  pwa: PWAInstallState
  compact?: boolean
  onDismiss?: () => void
}

export function InstallAppCard({ pwa, compact = false, onDismiss }: InstallAppCardProps) {
  // In compact banner mode, hide if already installed or neither promptable nor mobile/iOS
  if (compact && pwa.isStandalone) return null

  return (
    <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-500/15 via-zinc-900 to-zinc-900 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-black text-zinc-50">
                {pwa.isStandalone
                  ? 'Installed as Phone App'
                  : 'Save 10-Min Iron to Your Phone'}
              </h3>
              {pwa.offlineReady && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <WifiOff className="h-2.5 w-2.5" /> Offline Ready
                </span>
              )}
            </div>

            {pwa.isStandalone ? (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Running in standalone app mode with local data storage.</span>
              </p>
            ) : pwa.canPromptInstall ? (
              <p className="mt-1 text-xs text-zinc-300">
                Install for full-screen gym timers, Home Screen icon, and offline access.
              </p>
            ) : pwa.isIOS ? (
              <p className="mt-1 text-xs text-zinc-300">
                In Safari, tap the{' '}
                <span className="inline-flex items-center gap-0.5 rounded bg-zinc-800 px-1.5 py-0.5 font-bold text-zinc-100">
                  <Share className="h-3 w-3 text-sky-400" /> Share
                </span>{' '}
                button at the bottom, then tap{' '}
                <strong className="text-amber-300">Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="mt-1 text-xs text-zinc-300">
                Open your browser menu and choose{' '}
                <strong className="text-amber-300">Add to Home Screen</strong> /{' '}
                <strong className="text-amber-300">Install App</strong> to save it like a native app.
              </p>
            )}

            {!pwa.isSecureContext && (
              <p className="mt-2 rounded-lg border border-zinc-800 bg-zinc-950/75 px-2.5 py-1.5 text-[11px] text-zinc-400">
                Tip: Over plain HTTP on local Wi-Fi, you can still add to Home Screen, while full offline Service Worker caching &amp; Screen Wake Lock unlock automatically once opened over HTTPS.
              </p>
            )}
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss install banner"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {!pwa.isStandalone && pwa.canPromptInstall && (
        <button
          type="button"
          onClick={() => void pwa.triggerInstall()}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-black text-zinc-950 transition active:scale-[0.98]"
        >
          <Download className="h-4 w-4 stroke-[2.5]" />
          <span>Install 10-Min Iron App</span>
        </button>
      )}
    </div>
  )
}

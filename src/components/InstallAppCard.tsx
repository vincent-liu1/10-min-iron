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
  if (compact && pwa.isStandalone) return null

  return (
    <div className="ios-card p-4">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/15 text-[#0A84FF]">
            <Smartphone className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-semibold text-white">
                {pwa.isStandalone
                  ? 'Installed on Home Screen'
                  : 'Add to Home Screen'}
              </h3>
              {pwa.offlineReady && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#30D158]/15 px-2 py-0.5 text-[11px] font-medium text-[#30D158]">
                  <WifiOff className="h-3 w-3" /> Offline Ready
                </span>
              )}
            </div>

            {pwa.isStandalone ? (
              <p className="mt-1 flex items-center gap-1.5 text-[12px] text-[#30D158]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Running as a standalone app with local storage.</span>
              </p>
            ) : pwa.canPromptInstall ? (
              <p className="mt-1 text-[12px] text-[#8E8E93]">
                Install for full-screen timers, Home Screen icon, and offline use.
              </p>
            ) : pwa.isIOS ? (
              <p className="mt-1 text-[12px] text-[#8E8E93]">
                In Safari, tap{' '}
                <span className="inline-flex items-center gap-0.5 font-semibold text-white">
                  <Share className="h-3 w-3 text-[#0A84FF]" /> Share
                </span>{' '}
                then <strong className="font-semibold text-white">Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="mt-1 text-[12px] text-[#8E8E93]">
                Open your browser menu and select{' '}
                <strong className="font-semibold text-white">Add to Home Screen</strong> to install.
              </p>
            )}
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss install banner"
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition active:bg-[#2C2C2E] active:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {!pwa.isStandalone && pwa.canPromptInstall && (
        <button
          type="button"
          onClick={() => void pwa.triggerInstall()}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#0A84FF] px-4 text-[14px] font-semibold text-white active:opacity-75"
        >
          <Download className="h-4 w-4" />
          <span>Install App</span>
        </button>
      )}
    </div>
  )
}

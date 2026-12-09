import {
  Bike,
  CalendarCheck2,
  Check,
  ChevronLeft,
  Dumbbell,
  Flame,
  Menu,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { stopVoice, unlockAudio, unlockVoice } from '../utils/audio'
import type { StreakStats } from '../utils/overload'

export type NavTab = 'today' | 'history' | 'settings'

interface HeaderProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  streakStats: StreakStats
  muted: boolean
  onToggleMute: () => void
  onQuickLaunchBike: () => void
}

const NAV_ITEMS: readonly {
  id: NavTab
  label: string
  subtitle: string
  icon: typeof Dumbbell
}[] = [
  {
    id: 'today',
    label: 'Today',
    subtitle: 'Workout, dials & timers',
    icon: Dumbbell,
  },
  {
    id: 'history',
    label: 'History & PRs',
    subtitle: 'Streak calendar & records',
    icon: CalendarCheck2,
  },
  {
    id: 'settings',
    label: 'Settings',
    subtitle: 'Schedule, audio & backup',
    icon: Settings,
  },
]

export function Header({
  activeTab,
  onSelectTab,
  streakStats,
  muted,
  onToggleMute,
  onQuickLaunchBike,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { currentWeek, weeklyStreak } = streakStats

  useEffect(() => {
    if (!menuOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [menuOpen])

  const handleNavigate = (tab: NavTab) => {
    onSelectTab(tab)
    setMenuOpen(false)
  }

  return (
    <>
      <header className="ios-glass sticky top-0 z-40 border-b border-white/[0.08] safe-top">
        <div className="duo-shell safe-x relative flex items-center justify-between gap-2 py-2.5">
          {/* Left: Title or Back-to-Today */}
          <div className="min-w-0">
            {activeTab !== 'today' ? (
              <button
                type="button"
                onClick={() => handleNavigate('today')}
                className="flex items-center gap-1 text-left transition active:opacity-60"
              >
                <ChevronLeft className="-ml-1.5 h-5 w-5 text-[#FF9F0A]" />
                <div>
                  <div className="font-display text-[19px] font-bold tracking-tight text-white leading-tight">
                    {activeTab === 'history' ? 'History & PRs' : 'Settings'}
                  </div>
                  <div className="text-[11px] font-medium text-[#FF9F0A]">
                    Back to Today
                  </div>
                </div>
              </button>
            ) : (
              <div>
                <h1 className="font-display truncate text-[20px] font-bold tracking-tight text-white leading-tight">
                  10-Min Iron
                </h1>
                <div className="mt-0.5 flex items-center gap-2 text-[12px] font-medium tabular-nums">
                  <span
                    className={
                      currentWeek.wonWeek ? 'text-[#30D158]' : 'text-[#FF9F0A]'
                    }
                  >
                    {currentWeek.coreCount}/{currentWeek.coreTarget} Core
                  </span>
                  {weeklyStreak > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[#FF9F0A]">
                      <Flame className="h-3 w-3 fill-[#FF9F0A]" />
                      {weeklyStreak}w
                    </span>
                  )}
                  {currentWeek.bonusCount > 0 && (
                    <span className="text-[#64D2FF]">
                      +{currentWeek.bonusCount} Bonus
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right: Bike, Mute, and Collapsible Nav Toggle */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false)
                unlockAudio()
                unlockVoice()
                onQuickLaunchBike()
              }}
              aria-label="Quick launch Stationary Bike"
              className="flex h-10 items-center gap-1.5 rounded-full bg-[#1C1C1E] px-3 text-[13px] font-semibold text-[#64D2FF] transition active:bg-[#2C2C2E]"
            >
              <Bike className="h-4 w-4" />
              <span className="hidden sm:inline">Bike</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!muted) {
                  stopVoice()
                } else {
                  unlockAudio()
                  unlockVoice()
                }
                onToggleMute()
              }}
              aria-label={muted ? 'Unmute timer audio' : 'Mute timer audio'}
              className={`flex h-10 w-10 items-center justify-center rounded-full bg-[#1C1C1E] transition active:bg-[#2C2C2E] ${
                muted ? 'text-[#8E8E93]' : 'text-[#30D158]'
              }`}
            >
              {muted ? (
                <VolumeX className="h-[18px] w-[18px]" />
              ) : (
                <Volume2 className="h-[18px] w-[18px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              className={`flex h-10 w-10 items-center justify-center rounded-full transition active:opacity-75 ${
                menuOpen
                  ? 'bg-white text-black'
                  : 'bg-[#1C1C1E] text-white active:bg-[#2C2C2E]'
              }`}
            >
              {menuOpen ? (
                <X className="h-[18px] w-[18px]" />
              ) : (
                <Menu className="h-[18px] w-[18px]" />
              )}
            </button>
          </div>

          {/* Native Apple Popover Navigation Menu */}
          {menuOpen && (
            <div
              role="menu"
              className="animate-menu-in absolute top-[calc(100%+0.5rem)] right-[max(1rem,env(safe-area-inset-right))] z-50 w-64 overflow-hidden rounded-[20px] border border-white/[0.12] bg-[#1C1C1E]/95 shadow-2xl shadow-black/70 backdrop-blur-2xl"
            >
              <div className="divide-y divide-white/[0.08]">
                {NAV_ITEMS.map(({ id, label, subtitle, icon: Icon }) => {
                  const isActive = activeTab === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleNavigate(id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition active:bg-white/[0.08]"
                    >
                      <div className="flex items-center gap-3">
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 ${
                            isActive ? 'text-[#FF9F0A]' : 'text-[#8E8E93]'
                          }`}
                        />
                        <div>
                          <div
                            className={`text-[15px] font-semibold leading-tight ${
                              isActive ? 'text-[#FF9F0A]' : 'text-white'
                            }`}
                          >
                            {label}
                          </div>
                          <div className="text-[11px] text-[#8E8E93]">
                            {subtitle}
                          </div>
                        </div>
                      </div>
                      {isActive && (
                        <Check className="h-4 w-4 shrink-0 text-[#FF9F0A] stroke-[2.6]" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Tap-outside Backdrop */}
      {menuOpen && (
        <button
          type="button"
          aria-label="Close menu backdrop"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px]"
        />
      )}
    </>
  )
}

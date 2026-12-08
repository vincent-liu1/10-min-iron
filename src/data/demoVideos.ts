import type { ExerciseDefinition, TrainerTheme } from '../types'

const VIDEO_CACHE_NAME = 'exercise-demo-videos'
const POSTER_CACHE_NAME = 'exercise-demo-posters'

export type CoachMomentKind = 'rest-recover' | 'victory' | 'ready'

export interface TrainerThemeOption {
  id: TrainerTheme
  name: string
  tagline: string
  swatchHex: string
  accentHex: string
}

export const TRAINER_THEMES: readonly TrainerThemeOption[] = [
  {
    id: 'wine-burgundy',
    name: 'Wine Burgundy',
    tagline: 'Signature Studio Look',
    swatchHex: '#6E2334',
    accentHex: '#FF9F0A',
  },
  {
    id: 'jet-black',
    name: 'Jet Black',
    tagline: 'Stealth OLED Kit',
    swatchHex: '#1C1C20',
    accentHex: '#64D2FF',
  },
  {
    id: 'warm-ivory',
    name: 'Warm Ivory',
    tagline: 'Editorial Ribbed Set',
    swatchHex: '#E8E0D4',
    accentHex: '#FFD60A',
  },
] as const

export function getTrainerThemePreviewUrl(theme: TrainerTheme): string {
  return `${import.meta.env.BASE_URL}themes/${theme}.jpg`
}

export function getCoachVideoId(kind: CoachMomentKind, theme: TrainerTheme): string {
  const base = `coach-${kind}`
  if (theme === 'wine-burgundy') return base
  return `${base}-${theme}`
}

export const ALL_VIDEO_DEMO_IDS: readonly string[] = [
  'barbell-b-stance-rdl',
  'barbell-bench-press',
  'barbell-bent-over-row',
  'barbell-bicep-curls',
  'barbell-front-squat',
  'barbell-hip-thrust',
  'barbell-overhead-press',
  'barbell-rdl',
  'barbell-shrugs',
  'barbell-skullcrushers',
  'barbell-upright-row',
  'bodyweight-squats',
  'chest-supported-incline-db-row',
  'chin-ups',
  'close-grip-barbell-bench',
  'coach-ready',
  'coach-ready-jet-black',
  'coach-ready-warm-ivory',
  'coach-rest-recover',
  'coach-rest-recover-jet-black',
  'coach-rest-recover-warm-ivory',
  'coach-victory',
  'coach-victory-jet-black',
  'coach-victory-warm-ivory',
  'cooldown-chest-opener',
  'cooldown-childs-pose',
  'cooldown-figure-four',
  'cooldown-hamstring-stretch',
  'db-arnold-press',
  'db-bench-press',
  'db-bulgarian-split-squat',
  'db-calf-raises',
  'db-goblet-squat',
  'db-lateral-raises',
  'db-pullover',
  'db-rdl',
  'db-rear-delt-flyes',
  'db-reverse-lunges',
  'db-shoulder-press',
  'dead-bugs',
  'dip-bar-dips',
  'forearm-plank',
  'glute-bridges',
  'hanging-knee-raises',
  'hanging-leg-raises',
  'heels-elevated-db-squat',
  'hollow-body-hold',
  'incline-db-bench-press',
  'incline-db-bicep-curls',
  'incline-db-chest-flyes',
  'kb-russian-twists',
  'kb-sumo-squat',
  'kettlebell-swings',
  'mobility-shoulder-sweeps',
  'mobility-squat-to-stand',
  'mobility-thoracic-rotations',
  'mobility-worlds-greatest',
  'mountain-climbers',
  'overhead-db-tricep-extension',
  'overhead-kb-tricep-extension',
  'pull-ups',
  'push-ups',
  'side-plank',
  'stationary-bike-sprint',
  'stationary-bike-steady',
  'two-arm-db-bent-over-row',
  'two-arm-db-bicep-curls',
  'two-arm-db-hammer-curls',
] as const

export const VIDEO_DEMO_IDS: ReadonlySet<string> = new Set(ALL_VIDEO_DEMO_IDS)

export function hasDemoVideo(
  exercise: Pick<ExerciseDefinition, 'id' | 'isCustom'>,
): boolean {
  return !exercise.isCustom && VIDEO_DEMO_IDS.has(exercise.id)
}

export function getDemoVideoUrl(exerciseId: string): string {
  return `${import.meta.env.BASE_URL}demos/${exerciseId}.mp4`
}

export function getDemoPosterUrl(exerciseId: string): string {
  return `${import.meta.env.BASE_URL}demos/${exerciseId}.jpg`
}

export interface OfflineVideoCacheStatus {
  cachedCount: number
  totalCount: number
  supported: boolean
}

function isCacheApiSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window
}

function extractDemoIdFromUrl(url: string, ext: 'mp4' | 'jpg'): string | null {
  let pathname = url
  try {
    pathname = new URL(url).pathname
  } catch {
    // Keep raw URL string if parsing fails
  }
  const marker = '/demos/'
  const markerIdx = pathname.lastIndexOf(marker)
  if (markerIdx === -1) return null
  const filename = pathname.slice(markerIdx + marker.length)
  const suffix = `.${ext}`
  if (!filename.endsWith(suffix)) return null
  const id = filename.slice(0, -suffix.length)
  return VIDEO_DEMO_IDS.has(id) ? id : null
}

async function getCachedIds(cache: Cache, ext: 'mp4' | 'jpg'): Promise<Set<string>> {
  const keys = await cache.keys()
  const ids = new Set<string>()
  for (const request of keys) {
    const id = extractDemoIdFromUrl(request.url, ext)
    if (id) ids.add(id)
  }
  return ids
}

export async function getOfflineVideoCacheStatus(): Promise<OfflineVideoCacheStatus> {
  const totalCount = ALL_VIDEO_DEMO_IDS.length
  if (!isCacheApiSupported()) {
    return { cachedCount: 0, totalCount, supported: false }
  }

  try {
    const videoCache = await window.caches.open(VIDEO_CACHE_NAME)
    const cachedVideoIds = await getCachedIds(videoCache, 'mp4')
    return {
      cachedCount: cachedVideoIds.size,
      totalCount,
      supported: true,
    }
  } catch {
    return { cachedCount: 0, totalCount, supported: false }
  }
}

export async function precacheAllDemoVideos(
  onProgress?: (cached: number, total: number) => void,
  signal?: AbortSignal,
): Promise<OfflineVideoCacheStatus> {
  const totalCount = ALL_VIDEO_DEMO_IDS.length
  if (!isCacheApiSupported()) {
    return { cachedCount: 0, totalCount, supported: false }
  }

  try {
    const [videoCache, posterCache] = await Promise.all([
      window.caches.open(VIDEO_CACHE_NAME),
      window.caches.open(POSTER_CACHE_NAME),
    ])

    const [cachedVideoIds, cachedPosterIds] = await Promise.all([
      getCachedIds(videoCache, 'mp4'),
      getCachedIds(posterCache, 'jpg'),
    ])

    onProgress?.(cachedVideoIds.size, totalCount)

    const queue = ALL_VIDEO_DEMO_IDS.filter(
      (id) => !cachedVideoIds.has(id) || !cachedPosterIds.has(id),
    )

    if (queue.length === 0 || signal?.aborted) {
      return {
        cachedCount: cachedVideoIds.size,
        totalCount,
        supported: true,
      }
    }

    let cursor = 0
    const concurrency = Math.min(3, queue.length)

    const worker = async () => {
      while (!signal?.aborted) {
        const index = cursor
        if (index >= queue.length) break
        cursor += 1

        const id = queue[index]

        if (!cachedPosterIds.has(id) && !signal?.aborted) {
          const posterUrl = getDemoPosterUrl(id)
          try {
            const res = await fetch(posterUrl, { signal, cache: 'reload' })
            if (res.ok && res.status === 200) {
              await posterCache.put(posterUrl, res)
              cachedPosterIds.add(id)
            }
          } catch {
            if (signal?.aborted) break
          }
        }

        if (!cachedVideoIds.has(id) && !signal?.aborted) {
          const videoUrl = getDemoVideoUrl(id)
          try {
            const res = await fetch(videoUrl, { signal, cache: 'reload' })
            if (res.ok && res.status === 200) {
              await videoCache.put(videoUrl, res)
              cachedVideoIds.add(id)
            }
          } catch {
            if (signal?.aborted) break
          }
        }

        if (!signal?.aborted) {
          onProgress?.(cachedVideoIds.size, totalCount)
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()))

    return {
      cachedCount: cachedVideoIds.size,
      totalCount,
      supported: true,
    }
  } catch {
    return { cachedCount: 0, totalCount, supported: false }
  }
}

export async function clearDemoVideoCache(): Promise<void> {
  if (!isCacheApiSupported()) return
  try {
    await Promise.all([
      window.caches.delete(VIDEO_CACHE_NAME),
      window.caches.delete(POSTER_CACHE_NAME),
    ])
  } catch {
    // Ignore storage restriction errors
  }
}

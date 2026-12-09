export type CoachVoiceClipId =
  | 'voice-workout-complete'
  | 'voice-ramp-intro'
  | 'voice-ten-seconds'
  | 'voice-go-work'
  | 'voice-switch-minute'
  | 'voice-halfway'
  | 'voice-final-ten'
  | 'voice-rest-done'
  | 'voice-bike-sprint-prep'
  | 'voice-bike-sprint'
  | 'voice-bike-recover'
  | 'voice-bike-cooldown'
  | 'voice-bike-complete'
  | 'voice-abs-checkin'
  | 'voice-abs-complete'
  | 'voice-mobility-complete'
  | 'voice-mobility-thoracic'
  | 'voice-mobility-shoulders'
  | 'voice-mobility-worlds-greatest'
  | 'voice-mobility-squat-to-stand'
  | 'voice-cooldown-chest'
  | 'voice-cooldown-figure-four'
  | 'voice-cooldown-hamstring'
  | 'voice-cooldown-childs-pose'

export interface CoachVoiceClipMeta {
  id: CoachVoiceClipId
  badge: string
  caption: string
  accent: 'amber' | 'green' | 'blue'
}

export const ALL_COACH_VOICE_CLIP_IDS: readonly CoachVoiceClipId[] = [
  'voice-abs-checkin',
  'voice-abs-complete',
  'voice-bike-complete',
  'voice-bike-cooldown',
  'voice-bike-recover',
  'voice-bike-sprint',
  'voice-bike-sprint-prep',
  'voice-cooldown-chest',
  'voice-cooldown-childs-pose',
  'voice-cooldown-figure-four',
  'voice-cooldown-hamstring',
  'voice-final-ten',
  'voice-go-work',
  'voice-halfway',
  'voice-mobility-complete',
  'voice-mobility-shoulders',
  'voice-mobility-squat-to-stand',
  'voice-mobility-thoracic',
  'voice-mobility-worlds-greatest',
  'voice-ramp-intro',
  'voice-rest-done',
  'voice-switch-minute',
  'voice-ten-seconds',
  'voice-workout-complete',
] as const

export const COACH_VOICE_CLIPS: Record<CoachVoiceClipId, CoachVoiceClipMeta> = {
  'voice-workout-complete': {
    id: 'voice-workout-complete',
    badge: 'Workout Complete',
    caption: 'Ten minutes done — great work showing up today!',
    accent: 'green',
  },
  'voice-ramp-intro': {
    id: 'voice-ramp-intro',
    badge: 'Coach Ready',
    caption: 'Check your Bowflex dials, take a deep breath, and let’s work.',
    accent: 'amber',
  },
  'voice-ten-seconds': {
    id: 'voice-ten-seconds',
    badge: '10s Warning',
    caption: 'Ten seconds — get in position, next round coming right up.',
    accent: 'amber',
  },
  'voice-go-work': {
    id: 'voice-go-work',
    badge: 'Go Time',
    caption: 'Let’s go! Strong reps, clean form — you’ve got this.',
    accent: 'green',
  },
  'voice-switch-minute': {
    id: 'voice-switch-minute',
    badge: 'EMOM Switch',
    caption: 'New minute — switch exercises! Stay locked in, crisp reps.',
    accent: 'amber',
  },
  'voice-halfway': {
    id: 'voice-halfway',
    badge: 'Halfway',
    caption: 'Halfway there! Keep your form sharp and stay steady.',
    accent: 'blue',
  },
  'voice-final-ten': {
    id: 'voice-final-ten',
    badge: 'Final 10s',
    caption: 'Final ten seconds! Finish strong — empty the tank!',
    accent: 'amber',
  },
  'voice-rest-done': {
    id: 'voice-rest-done',
    badge: 'Rest Complete',
    caption: 'Rest is done — grab your weights and hit the next set!',
    accent: 'green',
  },
  'voice-bike-sprint-prep': {
    id: 'voice-bike-sprint-prep',
    badge: 'Sprint Prep',
    caption: 'Ten seconds to sprint — hands on the bars, get ready!',
    accent: 'amber',
  },
  'voice-bike-sprint': {
    id: 'voice-bike-sprint',
    badge: 'Sprint Push',
    caption: 'Sprint! Twenty seconds all out — drive those legs!',
    accent: 'amber',
  },
  'voice-bike-recover': {
    id: 'voice-bike-recover',
    badge: 'Easy Spin',
    caption: 'Easy spin! Catch your breath and flush those legs.',
    accent: 'blue',
  },
  'voice-bike-cooldown': {
    id: 'voice-bike-cooldown',
    badge: 'Cool-Down',
    caption: 'Great sprints! Bring it down into a smooth easy cool-down.',
    accent: 'green',
  },
  'voice-bike-complete': {
    id: 'voice-bike-complete',
    badge: 'Ride Done',
    caption: 'Ride complete! Ready to knock out that quick abs finisher?',
    accent: 'green',
  },
  'voice-abs-checkin': {
    id: 'voice-abs-checkin',
    badge: 'Core Finisher',
    caption: 'Core braced tight — stay locked in, you’re crushing it!',
    accent: 'blue',
  },
  'voice-abs-complete': {
    id: 'voice-abs-complete',
    badge: 'Core Complete',
    caption: 'Abs finisher done! Core is fired up — great work today!',
    accent: 'green',
  },
  'voice-mobility-complete': {
    id: 'voice-mobility-complete',
    badge: 'Mobility Done',
    caption: 'Mobility complete — shoulders open, hips loose, feeling fresh!',
    accent: 'green',
  },
  'voice-mobility-thoracic': {
    id: 'voice-mobility-thoracic',
    badge: 'Warm-Up · 1/4',
    caption: 'Half-kneeling thoracic openers — hips square, open wide.',
    accent: 'amber',
  },
  'voice-mobility-shoulders': {
    id: 'voice-mobility-shoulders',
    badge: 'Warm-Up · 2/4',
    caption: 'Standing shoulder sweeps — ribs tucked, smooth overhead circles.',
    accent: 'amber',
  },
  'voice-mobility-worlds-greatest': {
    id: 'voice-mobility-worlds-greatest',
    badge: 'Warm-Up · 3/4',
    caption: 'World’s greatest stretch — deep lunge, reach high to the sky.',
    accent: 'amber',
  },
  'voice-mobility-squat-to-stand': {
    id: 'voice-mobility-squat-to-stand',
    badge: 'Warm-Up · 4/4',
    caption: 'Squat-to-stand flow — sink deep, lift chest, press hips high.',
    accent: 'amber',
  },
  'voice-cooldown-chest': {
    id: 'voice-cooldown-chest',
    badge: 'Cool-Down · 1/4',
    caption: 'Standing chest opener — clasp behind back and breathe deep.',
    accent: 'green',
  },
  'voice-cooldown-figure-four': {
    id: 'voice-cooldown-figure-four',
    badge: 'Cool-Down · 2/4',
    caption: 'Supine figure-four stretch — let those outer glutes relax.',
    accent: 'green',
  },
  'voice-cooldown-hamstring': {
    id: 'voice-cooldown-hamstring',
    badge: 'Cool-Down · 3/4',
    caption: 'Seated hamstring fold — long spine, soften on each exhale.',
    accent: 'green',
  },
  'voice-cooldown-childs-pose': {
    id: 'voice-cooldown-childs-pose',
    badge: 'Cool-Down · 4/4',
    caption: 'Extended child’s pose — sink hips back and decompress.',
    accent: 'green',
  },
}

export const MOBILITY_STEP_VOICE_CLIP: Record<string, CoachVoiceClipId> = {
  'mobility-thoracic-rotations': 'voice-mobility-thoracic',
  'mobility-shoulder-sweeps': 'voice-mobility-shoulders',
  'mobility-worlds-greatest': 'voice-mobility-worlds-greatest',
  'mobility-squat-to-stand': 'voice-mobility-squat-to-stand',
  'cooldown-chest-opener': 'voice-cooldown-chest',
  'cooldown-figure-four': 'voice-cooldown-figure-four',
  'cooldown-hamstring-stretch': 'voice-cooldown-hamstring',
  'cooldown-childs-pose': 'voice-cooldown-childs-pose',
}

/** Core voiced cues cached automatically with "Cache This Week's Routine" */
export const CORE_WEEK_VOICE_CLIP_IDS: readonly CoachVoiceClipId[] = [
  'voice-ramp-intro',
  'voice-ten-seconds',
  'voice-go-work',
  'voice-switch-minute',
  'voice-halfway',
  'voice-final-ten',
  'voice-rest-done',
  'voice-workout-complete',
] as const

export function getCoachVoiceVideoUrl(id: CoachVoiceClipId): string {
  return `${import.meta.env.BASE_URL}demos/${id}.mp4`
}

export function getCoachVoicePosterUrl(id: CoachVoiceClipId): string {
  return `${import.meta.env.BASE_URL}demos/${id}.jpg`
}

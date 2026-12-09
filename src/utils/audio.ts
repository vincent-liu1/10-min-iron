/**
 * Synthesized Web Audio API cues for gym timers.
 * Zero external audio assets; handles mobile Safari AudioContext unlocking gracefully.
 */

let sharedCtx: AudioContext | null = null

function needsAudioResume(ctx: AudioContext): boolean {
  const state = ctx.state as string
  return state === 'suspended' || state === 'interrupted'
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null
  if (!sharedCtx) {
    sharedCtx = new AudioCtx()
  }
  if (needsAudioResume(sharedCtx)) {
    void sharedCtx.resume().catch(() => {})
  }
  return sharedCtx
}

/** Call inside any user click/tap handler to unlock mobile audio before timer ticks */
export function unlockAudio(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  if (needsAudioResume(ctx)) {
    void ctx.resume().catch(() => {})
  }
  // Tiny silent buffer keeps iOS audio session warm
  try {
    const buffer = ctx.createBuffer(1, 1, 22050)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start(0)
  } catch {
    // Ignore unlock errors
  }
}

interface ToneSpec {
  freq: number
  startOffset: number
  duration: number
  type?: OscillatorType
  gain?: number
}

function scheduleTones(ctx: AudioContext, tones: ToneSpec[]): void {
  const now = ctx.currentTime
  for (const tone of tones) {
    const osc = ctx.createOscillator()
    const gainNode = ctx.createGain()

    osc.type = tone.type ?? 'triangle'
    osc.frequency.setValueAtTime(tone.freq, now + tone.startOffset)

    const peak = tone.gain ?? 0.22
    const start = now + tone.startOffset
    const end = start + tone.duration

    gainNode.gain.setValueAtTime(0.0001, start)
    gainNode.gain.exponentialRampToValueAtTime(peak, start + 0.012)
    gainNode.gain.exponentialRampToValueAtTime(0.0001, end)

    osc.connect(gainNode)
    gainNode.connect(ctx.destination)

    osc.start(start)
    osc.stop(end + 0.02)
  }
}

function playSequence(tones: ToneSpec[], muted: boolean): void {
  if (muted) return
  const ctx = getAudioContext()
  if (!ctx) return

  if (needsAudioResume(ctx)) {
    void ctx
      .resume()
      .then(() => scheduleTones(ctx, tones))
      .catch(() => {})
    return
  }

  scheduleTones(ctx, tones)
}

/** Short crisp pip for 3, 2, 1 countdowns */
export function playCountdownBeep(muted: boolean): void {
  playSequence([{ freq: 660, startOffset: 0, duration: 0.09, type: 'sine', gain: 0.22 }], muted)
}

/** Bright GO / transition chime (EMOM minute switch or Ramp-Up -> Working Block) */
export function playTransitionChime(muted: boolean): void {
  playSequence(
    [
      { freq: 880, startOffset: 0, duration: 0.12, type: 'triangle', gain: 0.26 },
      { freq: 1174.66, startOffset: 0.11, duration: 0.22, type: 'triangle', gain: 0.28 },
    ],
    muted,
  )
}

/** Crisp double-bell when Density 25s rest timer completes */
export function playRestComplete(muted: boolean): void {
  playSequence(
    [
      { freq: 783.99, startOffset: 0, duration: 0.1, type: 'sine', gain: 0.22 },
      { freq: 1046.5, startOffset: 0.11, duration: 0.18, type: 'sine', gain: 0.24 },
    ],
    muted,
  )
}

/** High-energy ascending cue for Bike HIIT 20s SPRINT */
export function playSprintCue(muted: boolean): void {
  playSequence(
    [
      { freq: 880, startOffset: 0, duration: 0.09, type: 'sawtooth', gain: 0.14 },
      { freq: 1174.66, startOffset: 0.09, duration: 0.09, type: 'sawtooth', gain: 0.15 },
      { freq: 1396.91, startOffset: 0.18, duration: 0.22, type: 'triangle', gain: 0.26 },
    ],
    muted,
  )
}

/** Mellow descending cue for Bike HIIT 40s Easy Spin / Cool-down */
export function playRecoverCue(muted: boolean): void {
  playSequence(
    [
      { freq: 659.25, startOffset: 0, duration: 0.12, type: 'sine', gain: 0.2 },
      { freq: 493.88, startOffset: 0.12, duration: 0.24, type: 'sine', gain: 0.2 },
    ],
    muted,
  )
}

/** Celebratory chord arpeggio on workout finish */
export function playCompletionFanfare(muted: boolean): void {
  playSequence(
    [
      { freq: 523.25, startOffset: 0, duration: 0.13, type: 'triangle', gain: 0.22 },
      { freq: 659.25, startOffset: 0.1, duration: 0.13, type: 'triangle', gain: 0.22 },
      { freq: 783.99, startOffset: 0.2, duration: 0.14, type: 'triangle', gain: 0.24 },
      { freq: 1046.5, startOffset: 0.31, duration: 0.38, type: 'triangle', gain: 0.28 },
    ],
    muted,
  )
}

/** Subtle confirmation tap for quick-log actions */
export function playTapTick(muted: boolean): void {
  playSequence([{ freq: 520, startOffset: 0, duration: 0.04, type: 'sine', gain: 0.09 }], muted)
}

let cachedClickNoiseBuffer: AudioBuffer | null = null
let cachedClickNoiseRate = 0

function getClickNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedClickNoiseBuffer && cachedClickNoiseRate === ctx.sampleRate) {
    return cachedClickNoiseBuffer
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.016))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    const decay = Math.exp((-i / length) * 6.5)
    data[i] = (Math.random() * 2 - 1) * decay
  }
  cachedClickNoiseBuffer = buffer
  cachedClickNoiseRate = ctx.sampleRate
  return buffer
}

/**
 * Tactile Bowflex mechanical click-stop detent tick (~22ms):
 * High-frequency crisp metallic snap + bandpass transient + subtle low thud body,
 * paired with a light haptic pulse where supported.
 */
export function playDialClick(muted = false): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(8)
    } catch {
      // Ignore vibration errors on unsupported or restricted browsers
    }
  }

  if (muted) return
  const ctx = getAudioContext()
  if (!ctx) return

  try {
    const now = ctx.currentTime

    // 1. Crisp metallic detent transient (filtered micro noise burst, ~14ms)
    const noiseSrc = ctx.createBufferSource()
    noiseSrc.buffer = getClickNoiseBuffer(ctx)
    const bandpass = ctx.createBiquadFilter()
    bandpass.type = 'bandpass'
    bandpass.frequency.setValueAtTime(3200, now)
    bandpass.Q.setValueAtTime(1.8, now)
    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(0.22, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015)

    noiseSrc.connect(bandpass)
    bandpass.connect(noiseGain)
    noiseGain.connect(ctx.destination)
    noiseSrc.start(now)
    noiseSrc.stop(now + 0.018)

    // 2. High-frequency machined click snap (~12ms rapid pitch drop)
    const snapOsc = ctx.createOscillator()
    const snapGain = ctx.createGain()
    snapOsc.type = 'triangle'
    snapOsc.frequency.setValueAtTime(2400, now)
    snapOsc.frequency.exponentialRampToValueAtTime(820, now + 0.012)
    snapGain.gain.setValueAtTime(0.0001, now)
    snapGain.gain.exponentialRampToValueAtTime(0.11, now + 0.0015)
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014)

    snapOsc.connect(snapGain)
    snapGain.connect(ctx.destination)
    snapOsc.start(now)
    snapOsc.stop(now + 0.018)

    // 3. Subtle low anodized-body detent thud (~22ms)
    const thudOsc = ctx.createOscillator()
    const thudGain = ctx.createGain()
    thudOsc.type = 'sine'
    thudOsc.frequency.setValueAtTime(215, now)
    thudOsc.frequency.exponentialRampToValueAtTime(72, now + 0.022)
    thudGain.gain.setValueAtTime(0.0001, now)
    thudGain.gain.exponentialRampToValueAtTime(0.16, now + 0.002)
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024)

    thudOsc.connect(thudGain)
    thudGain.connect(ctx.destination)
    thudOsc.start(now)
    thudOsc.stop(now + 0.028)
  } catch {
    // Fail gracefully if Web Audio is unavailable or blocked
  }
}

/* ==================== SPOKEN VOICE CUES (WEB SPEECH API) ==================== */

export function isVoiceSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

let cachedEnglishVoice: SpeechSynthesisVoice | null = null

function pickVoice(): SpeechSynthesisVoice | null {
  if (!isVoiceSupported()) return null
  if (cachedEnglishVoice) return cachedEnglishVoice
  try {
    const voices = window.speechSynthesis.getVoices()
    if (!voices || voices.length === 0) return null
    const preferred =
      voices.find((v) => /samantha|ava|allison|alex|daniel/i.test(v.name) && v.lang.startsWith('en')) ??
      voices.find((v) => v.lang.startsWith('en-US') && v.localService) ??
      voices.find((v) => v.lang.startsWith('en')) ??
      null
    cachedEnglishVoice = preferred
    return preferred
  } catch {
    return null
  }
}

let voicePrimed = false

/** Call inside a user click/tap handler to prime mobile Safari SpeechSynthesis */
export function unlockVoice(): void {
  if (!isVoiceSupported()) return
  try {
    pickVoice()
    if (!voicePrimed) {
      voicePrimed = true
      const silent = new SpeechSynthesisUtterance('')
      silent.volume = 0
      window.speechSynthesis.speak(silent)
    }
  } catch {
    // Ignore speech synthesis unlock errors
  }
}

/** Immediately stop any in-progress voice announcement */
export function stopVoice(): void {
  if (!isVoiceSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // Ignore errors
  }
}

/** Speak a concise coaching cue during timers (respects both mute & voice toggle) */
export function speakCue(
  text: string,
  muted: boolean,
  voiceEnabled: boolean,
): void {
  if (muted || !voiceEnabled || !isVoiceSupported() || !text.trim()) return
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    const voice = pickVoice()
    if (voice) utterance.voice = voice
    utterance.lang = 'en-US'
    utterance.rate = 1.08
    utterance.pitch = 1.0
    utterance.volume = 1.0
    window.speechSynthesis.speak(utterance)
  } catch {
    // Fail gracefully on restricted browsers
  }
}

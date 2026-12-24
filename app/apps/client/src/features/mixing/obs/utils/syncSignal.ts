import type { SyncPattern } from '../types'

/**
 * The flash + beep test signal on this screen, as the phone page plays it
 * (server obs/page/signalPageHtml.ts): beeps scheduled on the audio clock,
 * each flash drawn on the frame that reaches the screen when its beep
 * reaches the speaker.
 */
export interface SignalFrame {
  lit: boolean
  /** Seconds left before the first flash; null once flashing. */
  countdown: number | null
}

export function createAudioContext(): AudioContext {
  const Context =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext
  return new Context({ latencyHint: 'interactive' })
}

function beep(ctx: AudioContext, at: number, pattern: SyncPattern) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const length = pattern.beepMs / 1000
  osc.frequency.value = pattern.beepHz
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(0.8, at + 0.001)
  gain.gain.setValueAtTime(0.8, at + length - 0.001)
  gain.gain.linearRampToValueAtTime(0, at + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + length + 0.01)
  return osc
}

/** The audio clock's time being heard at `displayAt` (a performance.now() time). */
function heardAt(ctx: AudioContext, displayAt: number): number {
  const stamp = ctx.getOutputTimestamp?.()
  if (stamp?.performanceTime && stamp.contextTime !== undefined) {
    return stamp.contextTime + (displayAt - stamp.performanceTime) / 1000
  }
  const latency = ctx.outputLatency || ctx.baseLatency || 0
  return ctx.currentTime - latency + (displayAt - performance.now()) / 1000
}

/** Plays the pattern; `onFrame` runs on every display frame, `onSwitch` when the second sound takes over. Resolves after the last flash, or when aborted. */
export function playSignal(
  ctx: AudioContext,
  pattern: SyncPattern,
  onFrame: (frame: SignalFrame) => void,
  onSwitch: () => void,
  signal?: AbortSignal,
): Promise<void> {
  const first = ctx.currentTime + pattern.countdownMs / 1000
  const starts = pattern.offsetsMs.map((ms) => first + ms / 1000)
  const oscillators = starts.map((at) => beep(ctx, at, pattern))
  const end =
    (starts[starts.length - 1] ?? first) + pattern.flashMs / 1000 + 0.3
  return new Promise((resolve) => {
    let frameMs = 16.7
    let last = 0
    let switchAt =
      pattern.switchAtMs === undefined
        ? Number.POSITIVE_INFINITY
        : first + pattern.switchAtMs / 1000
    const tick = (now: number) => {
      if (signal?.aborted) {
        for (const osc of oscillators) {
          try {
            osc.stop()
          } catch {
            // Not started yet.
          }
        }
        onFrame({ lit: false, countdown: null })
        resolve()
        return
      }
      if (last) frameMs = 0.9 * frameMs + 0.1 * Math.min(50, now - last)
      last = now
      const heard = heardAt(ctx, now + frameMs)
      onFrame({
        lit: starts.some(
          (at) => heard >= at && heard < at + pattern.flashMs / 1000,
        ),
        countdown: heard < first ? Math.ceil(first - heard) : null,
      })
      if (heard >= switchAt) {
        switchAt = Number.POSITIVE_INFINITY
        onSwitch()
      }
      if (heard < end) requestAnimationFrame(tick)
      else {
        onFrame({ lit: false, countdown: null })
        resolve()
      }
    }
    requestAnimationFrame(tick)
  })
}

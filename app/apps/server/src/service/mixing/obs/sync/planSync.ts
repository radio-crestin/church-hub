import type { SyncPlan } from '../types'

/** OBS's limits: input audio sync offset and the Render Delay filter. */
export const AUDIO_OFFSET_MIN_MS = -950
export const AUDIO_OFFSET_MAX_MS = 20_000
export const RENDER_DELAY_MAX_MS = 500

export interface CameraNow {
  name: string
  /** Picture after sound, as measured with the current settings. */
  delayMs: number
  /** Render Delay on this camera now (all its Render Delay filters together). */
  renderDelayMs: number
  /** What of it is the user's own filters: the camera can't get less. */
  userDelayMs: number
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/**
 * What to set in OBS so every camera lines up with the mixer audio. The
 * measured delays already include the current settings: the audio is
 * delayed to match the slowest camera (with the user's own Render Delay on
 * it), and each faster camera gets a Render Delay to match it; whatever all
 * cameras share stays on the audio.
 */
export function planSync(
  audio: { name: string; syncOffsetMs: number },
  cameras: CameraNow[],
): SyncPlan {
  const warnings: string[] = []
  // For each camera, render delay - audio offset must equal this for its
  // picture to meet the sound. OBS takes whole milliseconds.
  const target = (c: CameraNow) =>
    Math.round(c.renderDelayMs - audio.syncOffsetMs - c.delayMs)
  let audioTo = Math.max(...cameras.map((c) => c.userDelayMs - target(c)))
  if (audioTo > AUDIO_OFFSET_MAX_MS || audioTo < AUDIO_OFFSET_MIN_MS) {
    const limited = clamp(audioTo, AUDIO_OFFSET_MIN_MS, AUDIO_OFFSET_MAX_MS)
    warnings.push(
      `The audio would need ${audioTo} ms; OBS allows ${AUDIO_OFFSET_MIN_MS} to ${AUDIO_OFFSET_MAX_MS} ms, so it gets ${limited} ms.`,
    )
    audioTo = limited
  }
  const planned = cameras.map((c) => {
    let renderDelayToMs = target(c) + audioTo
    if (renderDelayToMs > RENDER_DELAY_MAX_MS || renderDelayToMs < 0) {
      const limited = clamp(renderDelayToMs, 0, RENDER_DELAY_MAX_MS)
      warnings.push(
        `${c.name} would need a ${renderDelayToMs} ms Render Delay; it gets ${limited} ms (OBS allows 0 to ${RENDER_DELAY_MAX_MS}).`,
      )
      renderDelayToMs = limited
    }
    const afterMs =
      c.delayMs +
      (renderDelayToMs - c.renderDelayMs) -
      (audioTo - audio.syncOffsetMs)
    return {
      name: c.name,
      beforeMs: c.delayMs,
      renderDelayFromMs: c.renderDelayMs,
      renderDelayToMs,
      afterMs: Math.round(afterMs * 10) / 10,
    }
  })
  return {
    audio: { name: audio.name, fromMs: audio.syncOffsetMs, toMs: audioTo },
    cameras: planned,
    warnings,
  }
}

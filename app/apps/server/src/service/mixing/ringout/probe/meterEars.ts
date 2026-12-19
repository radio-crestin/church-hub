import { getRtaFrequencies } from '@church-hub/mixer-osc'

import { MixingInputError } from '../../console/mixingErrors'
import {
  onMeterFrame,
  rtaSourceNow,
  syncConsoleMeters,
} from '../../meters/consoleMeters'
import { clearMeterWatch, setMeterWatch } from '../../meters/meterWatches'
import type { SpectrumFrame } from '../detect/types'

/** The analyser or the mic's meter silent this long: the console stopped sending. */
export const STALE_MS = 2000

export class MetersStaleError extends Error {}

export interface Ears {
  /** The next analyser frame of the mic (a new one, at least `frameMs` after the last read) and the mic's loudest level since. */
  read(): Promise<{ frame: SpectrumFrame; levelDbfs: number }>
  stop(): void
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * The ring-out's ears: the console's analyser pointed at the mic (a pinned watch, so a page on screen can't move it)
 * and the mic's meter, streamed only while the run listens (CH-259). Refused when the console can't point its
 * analyser at the mic.
 */
export async function meterEars(
  id: string,
  strip: string,
  frameMs: number,
): Promise<Ears> {
  const started = Date.now()
  let rta: { bins: number[]; atMs: number } | null = null
  let level: { db: number; atMs: number } | null = null
  let loudest = -Infinity
  let lastFrameAt = 0
  const unsubscribe = onMeterFrame((event) => {
    const atMs = Date.now()
    if (event.set === 'rta') {
      if (event.frame.source === strip) rta = { bins: event.frame.bins, atMs }
      return
    }
    const value = event.frame.levels[strip]
    if (value === undefined) return
    const db = Array.isArray(value) ? Math.max(...value) : value
    level = { db, atMs }
    loudest = Math.max(loudest, db)
  })
  const stop = () => {
    unsubscribe()
    clearMeterWatch(id)
    void syncConsoleMeters()
  }
  setMeterWatch(id, ['levels', 'rta'], strip, { pinned: true })
  await syncConsoleMeters()
  if (rtaSourceNow() !== strip) {
    stop()
    throw new MixingInputError(
      `This console's analyser can't listen to ${strip}: a ring-out needs it`,
    )
  }
  const stale = (atMs: number | undefined) =>
    Date.now() - (atMs ?? started) > STALE_MS
  return {
    async read() {
      while (true) {
        await sleep(frameMs)
        const heard = rta
        const meter = level
        if (heard && meter && heard.atMs > lastFrameAt) {
          lastFrameAt = heard.atMs
          const levelDbfs = Number.isFinite(loudest) ? loudest : meter.db
          loudest = -Infinity
          return {
            frame: {
              hz: getRtaFrequencies(heard.bins.length),
              db: heard.bins,
              atMs: heard.atMs,
            },
            levelDbfs,
          }
        }
        if (stale(heard?.atMs) || stale(meter?.atMs)) {
          throw new MetersStaleError(
            `The console stopped sending the ${heard && !stale(heard.atMs) ? "mic's meter" : 'analyser'} for ${STALE_MS / 1000} s: it may be unreachable`,
          )
        }
      }
    },
    stop,
  }
}

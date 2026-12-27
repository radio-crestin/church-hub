import { type APIRequestContext, expect } from '@playwright/test'

/** Parts of the practice band that sound unlike each other every time, by the channel that takes them. */
const CHANNEL_OF = { kick: 1, snare: 2, hihat: 3, bass: 5 }
export type BandPart = keyof typeof CHANNEL_OF

/**
 * A sound: its level per band against its loudest, and its loudness. A held note's bands are all alike: the analysis
 * takes it for the track's own noise and measures none.
 */
interface Print {
  bands: number[]
  lufs: number
}

const FLOOR_DB = -50

/** Prints this close are one sound; two parts are at least twice as far apart. */
const SAME = 2

/** Bars of the band's song that have every part in them. */
export const LISTEN_SECONDS = 5

async function data<T>(
  request: APIRequestContext,
  name: string,
  input: object,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

/** Each track of a capture as its print; null, a silent one. */
async function printsOf(
  request: APIRequestContext,
  captureId: string,
): Promise<(Print | null)[]> {
  const { tracks } = await data<{
    tracks: {
      silent: boolean
      bands: { db: number | null }[]
      lufsIntegrated: number | null
    }[]
  }>(request, 'audio_analyze', { captureId, masking: false })
  return tracks.map(({ silent, bands, lufsIntegrated }) => {
    if (silent || lufsIntegrated === null) return null
    const levels = bands.map((band) => band.db ?? -200)
    const top = Math.max(...levels)
    return {
      bands: levels.map((db) => Math.max(FLOOR_DB, db - top)),
      lufs: lufsIntegrated,
    }
  })
}

/** How far apart two sounds are, in dB: by their bands or their loudness, whichever differs more. */
const distance = (a: Print, b: Print) =>
  Math.max(
    Math.abs(a.lufs - b.lufs),
    Math.sqrt(
      a.bands.reduce(
        (sum, db, i) => sum + (db - (b.bands[i] ?? FLOOR_DB)) ** 2,
        0,
      ) / a.bands.length,
    ),
  )

/**
 * Learns how each part of the practice band sounds from the console's input sockets, captured as routed (a stock
 * practice mixer has them on USB 1-16), then names the part each track of a capture really holds, by measuring it.
 */
export async function bandPrints(request: APIRequestContext) {
  const parts = Object.keys(CHANNEL_OF) as BandPart[]
  const capture = await data<{ id: string }>(request, 'audio_capture', {
    channels: Object.values(CHANNEL_OF),
    seconds: LISTEN_SECONDS,
  })
  const prints = await printsOf(request, capture.id)
  const known = parts.map((part, i) => {
    const print = prints[i]
    if (!print) throw new Error(`the band's ${part} is silent`)
    return { part, print }
  })
  // They must be told apart for the answers to mean anything.
  for (const a of known)
    for (const b of known)
      if (a !== b) expect(distance(a.print, b.print)).toBeGreaterThan(2 * SAME)

  return async (
    request: APIRequestContext,
    captureId: string,
  ): Promise<(BandPart | 'silence' | null)[]> =>
    (await printsOf(request, captureId)).map((print) => {
      if (!print) return 'silence'
      const [best] = known
        .map((k) => ({ part: k.part, off: distance(k.print, print) }))
        .sort((a, b) => a.off - b.off)
      // Nothing close: a mix of several, or another sound altogether.
      return best && best.off < SAME ? best.part : null
    })
}

export type PartsIn = Awaited<ReturnType<typeof bandPrints>>

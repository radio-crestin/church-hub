import { type APIRequestContext, expect } from '@playwright/test'

/** What the practice band plays on its first inputs, by the channel that takes it. */
const CHANNEL_OF = { kick: 1, snare: 2, hihat: 3, bass: 5, keys: 6, guitar: 8 }
export type BandPart = keyof typeof CHANNEL_OF

/** A part's sound as levels per band, against its loudest. */
type Print = number[]

const FLOOR_DB = -50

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
    tracks: { silent: boolean; bands: { db: number | null }[] }[]
  }>(request, 'audio_analyze', { captureId, masking: false })
  return tracks.map(({ silent, bands }) => {
    if (silent) return null
    const levels = bands.map((band) => band.db ?? -200)
    const top = Math.max(...levels)
    return levels.map((db) => Math.max(FLOOR_DB, db - top))
  })
}

const distance = (a: Print, b: Print) =>
  Math.sqrt(
    a.reduce((sum, db, i) => sum + (db - (b[i] ?? FLOOR_DB)) ** 2, 0) /
      a.length,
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
      if (a !== b) expect(distance(a.print, b.print)).toBeGreaterThan(5)

  return async (captureId: string): Promise<(BandPart | 'silence' | null)[]> =>
    (await printsOf(request, captureId)).map((print) => {
      if (!print) return 'silence'
      const [best] = known
        .map((k) => ({ part: k.part, off: distance(k.print, print) }))
        .sort((a, b) => a.off - b.off)
      // Nothing close: a mix of several, or another sound altogether.
      return best && best.off < 4 ? best.part : null
    })
}

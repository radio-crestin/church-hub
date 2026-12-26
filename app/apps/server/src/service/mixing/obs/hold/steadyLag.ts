import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import type { ObsRequester } from '../obsRequester'

const LOOKS = 5
const APART_MS = 60
/** An answer read this soon says where OBS is now. */
const QUICK_MS = 10
/** One read later than this says too little: Church Hub is busy, as while it starts. */
const SLOW_MS = 40
/** The looks it takes at most, waiting for quick answers. */
const TRIES = 25

interface Lag {
  /** How far OBS is behind the feed: the sound that reached it against where OBS says it plays. */
  ms: number
  tookMs: number
}

async function lag(
  obs: ObsRequester,
  firstSoundAtMs: number,
): Promise<Lag | null> {
  const asked = Date.now()
  const { mediaCursor } = await obs.request<{ mediaCursor?: number | null }>(
    'GetMediaInputStatus',
    { inputName: OBS_FEED },
  )
  if (!mediaCursor) return null
  const tookMs = Date.now() - asked
  return { ms: asked + tookMs / 2 - firstSoundAtMs - mediaCursor, tookMs }
}

/** How far OBS is behind the feed, by its quickest answers, in ms; null when it doesn't play, or they all came late. */
export async function steadyLag(
  obs: ObsRequester,
  firstSoundAtMs: number,
): Promise<number | null> {
  const looks: Lag[] = []
  for (let n = 0; n < TRIES; n++) {
    const look = await lag(obs, firstSoundAtMs)
    if (!look) return null
    looks.push(look)
    if (looks.filter(({ tookMs }) => tookMs <= QUICK_MS).length === LOOKS) break
    await Bun.sleep(APART_MS)
  }
  const quickest = looks
    .sort((a, b) => a.tookMs - b.tookMs)
    .slice(0, LOOKS)
    .filter(({ tookMs }) => tookMs <= SLOW_MS)
  if (quickest.length < LOOKS) return null
  return quickest.sort((a, b) => a.ms - b.ms)[LOOKS >> 1]?.ms ?? null
}

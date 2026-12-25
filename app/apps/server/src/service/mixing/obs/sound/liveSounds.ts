import { aiMixingNames } from './aiMixingNames'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { FEED_KINDS, LIVE_AUDIO_KINDS } from '../inventory/inputKinds'
import { readAudioState } from '../inventory/readAudioState'
import { USED_RANKS, useRank } from '../inventory/useRank'
import type { ObsRequester } from '../obsRequester'
import type { ObsInventory, SceneUse } from '../types'

const used = (use: SceneUse) => USED_RANKS.includes(useRank(use))
const plainKind = (kind: string) => kind.replace(/_v\d+$/, '')

/**
 * The inputs that bring the room's sound into OBS and aren't muted: the mixer's (hidden ones too: shown, they would
 * play), a microphone, a camera's own. Not Church Hub's mix, nor AI Mixing's sources, whose plug-in unmutes them.
 */
export async function liveSounds(
  obs: ObsRequester,
  { audioInputs, cameras }: ObsInventory,
): Promise<{ name: string; mixer: boolean }[]> {
  const heard = audioInputs
    .filter(
      (input) =>
        !input.muted &&
        (input.looksLikeMixer ||
          (used(input) && LIVE_AUDIO_KINDS.has(plainKind(input.kind)))),
    )
    .map(({ name, looksLikeMixer }) => ({ name, mixer: looksLikeMixer }))
  const listed = new Set(audioInputs.map(({ name }) => name))
  const ownSound = await Promise.all(
    cameras
      .filter(
        (camera) =>
          used(camera) &&
          !listed.has(camera.name) &&
          !FEED_KINDS.has(plainKind(camera.kind)),
      )
      .map(async ({ name }) => ({
        name,
        muted: (await readAudioState(obs, name))?.muted ?? true,
      })),
  )
  const ours = await aiMixingNames(obs)
  return [
    ...heard,
    ...ownSound
      .filter((c) => !c.muted)
      .map(({ name }) => ({ name, mixer: false })),
  ].filter(({ name }) => name !== OBS_FEED && !ours.has(name))
}

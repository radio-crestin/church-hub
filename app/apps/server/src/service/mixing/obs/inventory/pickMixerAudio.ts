import { describeAudio } from './describeAudio'
import { readAudioState } from './readAudioState'
import { readSettings } from './readSettings'
import { toAudioInput } from './toAudioInput'
import { MixingInputError } from '../../console/mixingErrors'
import type { ObsRequester } from '../obsRequester'
import type { ObsAudioInput, ObsInventory } from '../types'

/** A camera's or other input's own sound, when it is named as the audio input. */
async function readNamedAudio(
  obs: ObsRequester,
  inventory: ObsInventory,
  name: string,
): Promise<ObsAudioInput | null> {
  const other = [...inventory.cameras, ...inventory.otherVideo].find(
    (v) => v.name === name,
  )
  if (!other) return null
  const audio = await readAudioState(obs, name)
  if (!audio) return null
  const { usedInScenes, hiddenInScenes, onProgram, global } = other
  return toAudioInput(
    { name, kind: other.kind },
    { usedInScenes, hiddenInScenes, onProgram, ...(global && { global }) },
    audio,
    await readSettings(obs, name),
    true,
  )
}

/**
 * The audio input to measure against: the one named (any input with sound),
 * else the mixer input the stream uses (mixerCandidate `default`). Otherwise
 * it refuses with every candidate, where it is used and its offset, so the
 * agent or the page can ask the user.
 */
export async function pickMixerAudio(
  obs: ObsRequester,
  inventory: ObsInventory,
  name?: string,
): Promise<ObsAudioInput> {
  if (name) {
    const named =
      inventory.audioInputs.find((a) => a.name === name) ??
      (await readNamedAudio(obs, inventory, name))
    if (!named) {
      const names = inventory.audioInputs.map((a) => a.name).join(', ')
      throw new MixingInputError(
        `OBS has no audio input "${name}". Audio inputs: ${names || 'none'}.`,
      )
    }
    return named
  }
  const chosen = inventory.audioInputs.find(
    (a) => a.mixerCandidate === 'default',
  )
  if (chosen) return chosen
  const list = (inputs: ObsAudioInput[]) =>
    inputs.map((a) => describeAudio(a, inventory.scenes)).join('; ')
  const ask =
    'Ask the user which input the stream takes the mixer from (the one on program is usually it), then pass it as audioInput.'
  const candidates = inventory.audioInputs.filter((a) => a.looksLikeMixer)
  const others = inventory.audioInputs.filter((a) => !a.looksLikeMixer)
  const otherText = others.length ? ` Other audio inputs: ${list(others)}.` : ''
  if (candidates.some((a) => a.mixerCandidate === 'ask')) {
    throw new MixingInputError(
      `Several OBS audio inputs carry the mixer: ${list(candidates)}. ${ask}`,
    )
  }
  if (candidates.length) {
    throw new MixingInputError(
      `No audio input the stream uses looks like the mixer: ${list(candidates)}. The stream doesn't hear an input that is hidden in every scene.${otherText} ${ask}`,
    )
  }
  throw new MixingInputError(
    `No OBS audio input looks like the mixer.${otherText || ' OBS has no audio inputs.'} ${ask}`,
  )
}

import { type ObsDevice, pickMixerDevice } from './pickMixerDevice'
import { likeStraight } from './pickStraight'
import { OBS_STRAIGHT } from '../../../broadcast/output/obsFeedNames'
import { readBroadcast } from '../../../broadcast/store/readBroadcast'
import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'
import { readSettings } from '../../inventory/readSettings'
import { removeInput } from '../../inventory/removeInput'
import type { ObsRequester } from '../../obsRequester'
import { obsMark } from '../../owner/obsMark'
import { syncState } from '../../run/syncState'
import { setAudioOffset } from '../../sync/setAudioOffset'
import type { ObsInventory } from '../../types'
import { setMuted } from '../setMuted'
import type { ObsBefore } from '../types'

/** OBS's own capture of a sound device, on each system; the first one it has. */
const CAPTURE_KINDS = [
  'wasapi_input_capture',
  'coreaudio_input_capture',
  'pulse_input_capture',
  'alsa_input_capture',
]

/** Points the new input at the mixer among the devices OBS offers it. */
async function chooseDevice(obs: ObsRequester): Promise<void> {
  const { propertyItems } = await obs.request<{ propertyItems: ObsDevice[] }>(
    'GetInputPropertiesListPropertyItems',
    { inputName: OBS_STRAIGHT, propertyName: 'device_id' },
  )
  const { backup } = readBroadcast().config.output
  const device = pickMixerDevice(propertyItems, backup)
  if (!device) {
    throw new MixingConflictError(
      "OBS has no input from the mixer, and which of the computer's sound devices is the mixer can't be told.",
      text('obsSound.noMixerInput'),
    )
  }
  await obs.request('SetInputSettings', {
    inputName: OBS_STRAIGHT,
    inputSettings: { device_id: device.itemValue },
  })
}

async function captureKind(obs: ObsRequester): Promise<string> {
  const { inputKinds } = await obs.request<{ inputKinds: string[] }>(
    'GetInputKindList',
    { unversioned: true },
  )
  const kind = CAPTURE_KINDS.find((known) => inputKinds.includes(known))
  if (kind) return kind
  throw new MixingConflictError(
    'OBS has no kind of input that captures a sound device.',
    text('obsSound.noMixerInput'),
  )
}

/**
 * Makes the input for the sound straight from the mixer, in the scene on program and muted: like one OBS has already but that
 * can't be used itself (AI Mixing's backup, one hidden everywhere), else from the mixer's sound device.
 */
export async function makeStraight(
  obs: ObsRequester,
  inventory: ObsInventory,
  before: ObsBefore | null,
): Promise<string> {
  const like = likeStraight(inventory, before)
  const kind = like?.kind ?? (await captureKind(obs))
  const inputSettings = like ? await readSettings(obs, like.name) : {}
  const { sceneItemId } = await obs.request<{ sceneItemId: number }>(
    'CreateInput',
    {
      sceneName: inventory.programScene,
      inputName: OBS_STRAIGHT,
      inputKind: kind,
      inputSettings: { ...inputSettings, ...obsMark() },
      // Muted before it is shown: it isn't heard next to the sound OBS still plays.
      sceneItemEnabled: false,
    },
  )
  try {
    await setMuted(obs, OBS_STRAIGHT, true)
    if (!like) await chooseDevice(obs)
    const held = syncState().sounds?.find(({ name }) => name === OBS_STRAIGHT)
    const offsetMs = held?.setMs ?? like?.syncOffsetMs ?? 0
    if (offsetMs !== 0) await setAudioOffset(obs, OBS_STRAIGHT, offsetMs)
    await obs.request('SetSceneItemEnabled', {
      sceneName: inventory.programScene,
      sceneItemId,
      sceneItemEnabled: true,
    })
    return OBS_STRAIGHT
  } catch (error) {
    await removeInput(obs, OBS_STRAIGHT)
    throw error
  }
}

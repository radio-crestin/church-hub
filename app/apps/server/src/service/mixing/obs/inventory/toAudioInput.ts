import { looksLikeMixer } from './looksLikeMixer'
import type { AudioState } from './readAudioState'
import type { InputSettings } from './readSettings'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import type { ObsAudioInput, SceneUse } from '../types'

/**
 * Settings that name an input's sound device: device_id (OBS's own
 * captures), device_name or driver (obs-asio and its forks), audio_device_id
 * (a camera's own sound).
 */
const DEVICE_SETTINGS = [
  'device_id',
  'device_name',
  'driver',
  'audio_device_id',
]

/** The sound device an input's settings name, if any. */
export function deviceOf(settings: InputSettings): string | undefined {
  return DEVICE_SETTINGS.map((key) => settings[key]).find(
    (value): value is string => typeof value === 'string' && value !== '',
  )
}

/** One audio input as the inventory lists it; `video` for a camera's own sound. */
export function toAudioInput(
  entry: { name: string; kind: string },
  use: SceneUse,
  audio: AudioState,
  settings: InputSettings,
  video: boolean,
): ObsAudioInput {
  const device = deviceOf(settings)
  return {
    ...entry,
    ...(device && { device }),
    ...audio,
    // A camera's name says nothing about its sound: only its device counts. Church Hub's mix is the mixer's sound too.
    looksLikeMixer:
      entry.name === OBS_FEED ||
      [...(video ? [] : [entry.name]), device ?? ''].some(looksLikeMixer),
    ...use,
    ...(video && { video: true as const }),
  }
}

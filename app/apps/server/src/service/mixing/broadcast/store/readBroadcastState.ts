import { readBroadcast } from './readBroadcast'
import { DEFAULT_BUFFER_FRAMES } from '../../hostfx/engine/engineSettings'
import { readHostFxSettings } from '../../hostfx/settings/readHostFxSettings'
import { readConsoleAudioDevices } from '../../recordings/consoleAudioDevices'
import type { BroadcastState } from '../types'

/** A virtual mixer's mix with the sound card settings it runs on: what a change of it starts from. */
export function readBroadcastState(mixerId?: string): BroadcastState {
  const { bufferFrames } = readHostFxSettings().interface
  return {
    ...readBroadcast(mixerId),
    card: {
      consoles: readConsoleAudioDevices(),
      bufferFrames: bufferFrames ?? DEFAULT_BUFFER_FRAMES,
    },
  }
}

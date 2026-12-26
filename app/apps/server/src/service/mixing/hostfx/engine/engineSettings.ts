import { engineDeviceId } from './engineDeviceId'
import { readHostFxSettings } from '../settings/readHostFxSettings'
import { voiceIsolatorStatus } from '../voiceIsolator/voiceIsolatorStatus'

/** The engine's buffer when none is chosen (1.3 ms at 48 kHz). */
export const DEFAULT_BUFFER_FRAMES = 64

export interface EngineSettings {
  /** '' = none: the slots wait for a device. */
  deviceId: string
  /** 0 = the device's own rate. */
  sampleRate: number
  bufferFrames: number
  ortLibPath?: string
  modelPath?: string
}

/**
 * What `fx.configure` tells the engine of this computer, every field given
 * so nothing stale stays: the sound card it plays through (the chosen one,
 * else the console's USB interface), its rate and buffer, and where the
 * voice isolator's downloads are, once they are.
 */
export async function engineSettings(): Promise<EngineSettings> {
  const chosen = readHostFxSettings().interface
  const isolator = voiceIsolatorStatus()
  return {
    deviceId: (await engineDeviceId(chosen.deviceId)) ?? '',
    sampleRate: chosen.sampleRate ?? 0,
    bufferFrames: chosen.bufferFrames ?? DEFAULT_BUFFER_FRAMES,
    ...(isolator.installed && {
      ortLibPath: isolator.ortLibPath,
      modelPath: isolator.modelPath,
    }),
  }
}

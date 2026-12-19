import type { TFunction } from 'i18next'

import type { HostFxLive } from '../types'

/** The engine's sound card in words: "practice · 48 kHz · 64 samples". */
export function deviceText(
  device: NonNullable<HostFxLive['engine']['device']>,
  t: TFunction,
): string {
  return t('hostFx.engine.device', {
    id: device.id,
    rate: device.sampleRate / 1000,
    n: device.bufferFrames,
  })
}

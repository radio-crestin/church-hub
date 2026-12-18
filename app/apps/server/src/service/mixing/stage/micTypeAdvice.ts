import type { StageMic } from './types'

/** What the mic type adds to its channel's setup: phantom, gain, proximity. */
export function micTypeAdvice(mic: StageMic): string[] {
  return [
    ...(mic.micType === 'ribbon'
      ? [
          'ribbon: never send phantom power; needs a lot of gain (often 50-60 dB)',
        ]
      : []),
    ...(mic.micType === 'condenser'
      ? ['condenser: needs phantom power on its input']
      : []),
    ...(mic.micType === 'dynamic'
      ? ['dynamic: no phantom needed; expect 35-50 dB gain on a quiet source']
      : []),
    ...(mic.pattern && mic.pattern !== 'omni'
      ? [
          `${mic.pattern}: proximity effect boosts the lows when it is close; raise the HPF if it booms`,
        ]
      : []),
  ]
}

import { readSwitch } from './readSwitch'
import type { ChannelRead } from './types'

/** The gate's and the compressor's stages in CHANNEL_CHAIN: a track past the gate has been through 4 stages. */
const PAST_GATE = 4

/**
 * Said when a gain before the gate and compressor changes on a track that already went through them (on): the
 * change is rendered after them, so how they would react to the new level isn't.
 */
export function gainBeforeDynamics(
  changed: Set<string>,
  through: number,
  before: ChannelRead,
): string[] {
  const gain = changed.has('headamp/gain') || changed.has('preamp/trim')
  const dynamics =
    readSwitch(before, 'gate/on') ||
    (readSwitch(before, 'dyn/on') && through > PAST_GATE + 2) ||
    (readSwitch(before, 'dyn/on') && before('dyn/pos') === 'PRE')
  return gain && through >= PAST_GATE && dynamics
    ? [
        'Gain change: rendered after the gate and compressor the capture already went through, so how they react to the new level is not.',
      ]
    : []
}

import { dynamicsStage } from './dynamicsStage'
import { eqStage } from './eqStage'
import { gainStage } from './gainStage'
import { gateStage } from './gateStage'
import { lowCutStage } from './lowCutStage'
import type { ChainStage } from './types'

/**
 * An X32 or X Air channel's processing as the simulation renders it, in signal order: the preamp's gain, the trim
 * (X32), the low cut, the gate, the compressor when it runs before the EQ, the EQ, the compressor after it, the fader.
 */
export const CHANNEL_CHAIN: ChainStage[] = [
  gainStage('Preamp gain', 'headamp/gain', false),
  gainStage('Trim', 'preamp/trim', true),
  lowCutStage,
  gateStage,
  dynamicsStage(true),
  eqStage,
  dynamicsStage(false),
  gainStage('Fader', 'mix/fader', false),
]

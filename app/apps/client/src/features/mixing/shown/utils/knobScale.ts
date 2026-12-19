import type { ShownKnobValue } from '../../question-ui/types'
import {
  FADER_SCALE,
  linearScale,
  logScale,
  type ValueScale,
} from '../../utils/valueScale'

/** How a shown knob turns: a fader's law, a log scale (frequencies, times), or straight across its range. */
export function knobScale(knob: ShownKnobValue): ValueScale {
  if (knob.scale === 'fader') return FADER_SCALE
  if (knob.scale === 'log') return logScale(Math.max(knob.min, 0.01), knob.max)
  return linearScale(knob.min, knob.max, 1)
}

import type { TapAt } from '../types'

/** The X32 output tap (X32_OUTPUT_TAPS) that takes a channel at `at`: IN/LC is its input after the low cut. */
export const X32_TAP_OF: Record<TapAt, string> = {
  input: 'IN/LC',
  'pre-eq': '<-EQ',
  'post-eq': 'EQ->',
  'pre-fader': 'PRE',
  'post-fader': 'POST',
}

import { pad2 } from '../../capture/mixer/pad'
import { stripSteps } from '../../capture/mixer/stripSteps'
import type { ConsoleKind } from '../../types'
import type { MeasureStep } from '../types'

/** The name the console shows on the stimulus channel while it plays sweeps. */
export const TEST_SIGNAL_NAME = 'TEST SIG'

/** A main assign or a send: feedSteps decides those. */
const isFeed = (address: string) =>
  /\/mix\/(st|lr|mono|\d{2}\/(on|level))$/.test(address)

/**
 * The stimulus channel taken over for the sweep: labelled TEST SIG, on an
 * X Air playing its USB return instead of its input, its processing out of
 * the path (the measurement mic's list), unity fader, unmuted. Where it
 * goes (main, sends) is feedSteps'.
 */
export function stimulusSteps(
  kind: ConsoleKind,
  channel: number,
): MeasureStep[] {
  const ch = `/ch/${pad2(channel)}`
  return [
    {
      address: `${ch}/config/name`,
      value: TEST_SIGNAL_NAME,
      purpose: 'label the test channel',
    },
    ...(kind === 'xair'
      ? [
          {
            address: `${ch}/preamp/rtnsw`,
            value: true,
            purpose: 'the channel plays its USB return',
          },
        ]
      : []),
    ...stripSteps(kind, channel).filter((step) => !isFeed(step.address)),
    { address: `${ch}/mix/fader`, value: 0, purpose: 'unity fader' },
    { address: `${ch}/mix/on`, value: true, purpose: 'unmuted' },
  ]
}

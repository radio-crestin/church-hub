import { pad2 } from './pad'
import type { MicInputStep } from './types'
import { consoleLayout } from '../../console/consoleLayout'
import { parameterMeta } from '../../console/consoleParameters'
import type { ConsoleKind } from '../../types'

/** The console's -∞ (dB): an X Air send has no on switch, so off is this. */
const OFF_DB = -90

/**
 * The mic channel's own processing out of the path (polarity, low cut, gate,
 * dynamics, EQ, insert, the X Air automix) and the channel kept out of the
 * PA (main and every send off; the fader stays, so a post-fader USB tap
 * still works). Only the addresses this console has.
 */
export function stripSteps(kind: ConsoleKind, channel: number): MicInputStep[] {
  const ch = `/ch/${pad2(channel)}`
  const xair = kind === 'xair'
  const sends = Array.from(
    { length: consoleLayout(kind).sends },
    (_, i): MicInputStep =>
      xair
        ? {
            address: `${ch}/mix/${pad2(i + 1)}/level`,
            value: OFF_DB,
            purpose: `send ${i + 1} off`,
          }
        : {
            address: `${ch}/mix/${pad2(i + 1)}/on`,
            value: false,
            purpose: `send ${i + 1} off`,
          },
  )
  const steps: MicInputStep[] = [
    {
      address: `${ch}/preamp/invert`,
      value: false,
      purpose: 'no polarity flip',
    },
    { address: `${ch}/preamp/hpon`, value: false, purpose: 'low cut off' },
    { address: `${ch}/gate/on`, value: false, purpose: 'gate off' },
    { address: `${ch}/dyn/on`, value: false, purpose: 'dynamics off' },
    { address: `${ch}/eq/on`, value: false, purpose: 'EQ off' },
    { address: `${ch}/insert/on`, value: false, purpose: 'insert off' },
    {
      address: `${ch}/automix/group`,
      value: 'OFF',
      purpose: 'out of the automix',
    },
    ...(xair
      ? [{ address: `${ch}/mix/lr`, value: false, purpose: 'not on main LR' }]
      : [
          {
            address: `${ch}/mix/st`,
            value: false,
            purpose: 'not on main stereo',
          },
          {
            address: `${ch}/mix/mono`,
            value: false,
            purpose: 'not on mono/center',
          },
        ]),
    ...sends,
  ]
  return steps.filter((step) => parameterMeta(kind, step.address))
}

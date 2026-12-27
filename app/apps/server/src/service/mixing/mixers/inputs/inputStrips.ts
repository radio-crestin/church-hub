import { listMixerInputs } from './listMixerInputs'
import type { MixerInput } from './types'
import { STRIP_DEFAULTS } from '../../broadcast/defaults'
import type { Strip } from '../../broadcast/types'
import { MixingInputError } from '../../console/mixingErrors'

/** An input someone chose for a mixer: which card (`console`, or a sound input's id or name), and which of its inputs. */
export interface ChosenInput {
  device: string
  /** One of the card's inputs, 1-based; all of them when omitted. */
  input?: number
  /** What the channel is called; the input's own name when omitted. */
  name?: string
}

const match = (inputs: MixerInput[], device: string) =>
  inputs.find((input) =>
    input.device
      ? input.device.id === device || input.device.name === device
      : device === 'console',
  )

/** What is plugged in, looked at again when one of the chosen isn't in the list: it may have come since. */
async function inputsFor(chosen: ChosenInput[]): Promise<MixerInput[]> {
  const inputs = await listMixerInputs()
  return chosen.every(({ device }) => match(inputs, device))
    ? inputs
    : listMixerInputs(true)
}

function find(inputs: MixerInput[], device: string): MixerInput {
  const found = match(inputs, device)
  if (found) return found
  const known = inputs
    .map(({ device }) => (device ? `"${device.name}"` : '"console"'))
    .join(', ')
  throw new MixingInputError(
    `No sound input "${device}" on this computer: ${known || 'none is plugged in'} (mixer_inputs)`,
  )
}

/** A name no other channel has: channels are told apart by it. */
function freeName(name: string, taken: Set<string>): string {
  let next = name
  for (let n = 2; taken.has(next.toLowerCase()); n++) next = `${name} ${n}`
  taken.add(next.toLowerCase())
  return next
}

/** The channels the chosen inputs make on a mixer whose nodes are called `taken`: heard at once, 0 dB, in the first group. */
export async function inputStrips(
  chosen: ChosenInput[],
  taken: string[],
): Promise<Strip[]> {
  const inputs = await inputsFor(chosen)
  const names = new Set(taken.map((name) => name.toLowerCase()))
  return chosen.flatMap(({ device, input, name }) => {
    const from = find(inputs, device)
    const channels =
      input === undefined
        ? from.channels
        : [
            from.channels.find((c) => c.source === input) ?? {
              source: input,
              name: `${from.name} ${input}`,
              pan: 0,
            },
          ]
    return channels.map(
      (channel): Strip => ({
        name: freeName(
          name && channels.length > 1
            ? `${name} ${channel.source}`
            : (name ?? channel.name),
          names,
        ),
        ...(from.device && { device: from.device }),
        source: channel.source,
        follow: from.device ? 'alwaysOn' : 'console',
        strip: { ...STRIP_DEFAULTS, pan: channel.pan },
        inserts: [],
      }),
    )
  })
}

import type { StimulusFeed } from './types'
import { pad2 } from '../../capture/mixer/pad'
import { OFF_DB } from '../../changes/guard/safetyLimits'
import { consoleLayout } from '../../console/consoleLayout'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixerOutputRef } from '../../rooms/types'
import type { ConsoleKind } from '../../types'
import type { MeasureStep } from '../types'

/** X Air: a hard-panned linked send reaches its side this much above an unlinked send at 0 dB (XR18, AI Mixing OSC-057). */
const XAIR_LINKED_PAN_LAW_DB = 3

interface Feed {
  steps: MeasureStep[]
  routing: StimulusFeed
  notes: string[]
}

function mainFeed(kind: ConsoleKind, ch: string, output: MixerOutputRef): Feed {
  const xair = kind === 'xair'
  const assign = xair ? `${ch}/mix/lr` : `${ch}/mix/st`
  if (output.kind === 'main-c') {
    if (xair)
      throw new MixingInputError('X Air mixers have no centre/mono main')
    return {
      steps: [
        { address: assign, value: false, purpose: 'not on main L/R' },
        {
          address: `${ch}/mix/mono`,
          value: true,
          purpose: 'on the centre/mono main',
        },
        {
          address: `${ch}/mix/mlevel`,
          value: 0,
          purpose: 'mono level at unity',
        },
      ],
      routing: { feed: 'the centre/mono main at unity' },
      notes: [],
    }
  }
  const pan =
    output.kind === 'main-l' ? -100 : output.kind === 'main-r' ? 100 : 0
  const side = pan < 0 ? 'left' : pan > 0 ? 'right' : 'both sides'
  return {
    steps: [
      { address: assign, value: true, purpose: 'on main' },
      {
        address: `${ch}/mix/pan`,
        value: pan,
        purpose: 'pan to the speaker side',
      },
    ],
    routing: { feed: `main L/R, pan ${pan} (${side})` },
    notes: [],
  }
}

function busFeed(
  kind: ConsoleKind,
  ch: string,
  bus: number,
  linked: ReadonlySet<number>,
): Feed {
  const xair = kind === 'xair'
  const odd = bus % 2 === 1 ? bus : bus - 1
  const send = (n: number) => `${ch}/mix/${pad2(n)}`
  const mainOff = {
    address: xair ? `${ch}/mix/lr` : `${ch}/mix/st`,
    value: false,
    purpose: 'not on main',
  }
  if (!linked.has(odd)) {
    return {
      steps: [
        mainOff,
        ...(xair
          ? []
          : [
              {
                address: `${send(bus)}/on`,
                value: true,
                purpose: 'send to the speaker bus',
              },
            ]),
        {
          address: `${send(bus)}/level`,
          value: 0,
          purpose: `bus ${bus} send at unity`,
        },
      ],
      routing: { bus, feed: `Bus ${bus} send at 0 dB` },
      notes: [],
    }
  }
  // One control for the pair: the odd send only, panned to the speaker's side.
  const pan = bus === odd ? -100 : 100
  const pair = `${odd}-${odd + 1}`
  return {
    steps: [
      mainOff,
      ...(xair
        ? []
        : [
            {
              address: `${send(odd)}/on`,
              value: true,
              purpose: `bus ${pair} send on`,
            },
            // Else the send pan follows the channel pan and the hard pan does nothing.
            {
              address: `${send(odd)}/panFollow`,
              value: false,
              purpose: 'send pan not following the channel pan',
            },
          ]),
      {
        address: `${send(odd)}/level`,
        value: 0,
        purpose: `bus ${pair} send at unity`,
      },
      {
        address: `${send(odd)}/pan`,
        value: pan,
        purpose: `pan the pair's send to Bus ${bus}`,
      },
    ],
    routing: {
      bus,
      linkedPair: pair,
      feed: `Bus ${pair} send at 0 dB, pan ${pan} (${pan < 0 ? 'left' : 'right'} = Bus ${bus})`,
      ...(xair && { panLawDb: XAIR_LINKED_PAN_LAW_DB }),
    },
    notes: [
      `Bus ${pair} is a linked pair: one send feeds both, so it is panned ${pan} to reach Bus ${bus} alone. The link is not touched.`,
    ],
  }
}

/** Every other send off; a linked pair is one control, written once (its odd send). */
function otherSendsOff(
  kind: ConsoleKind,
  ch: string,
  bus: number | undefined,
  linked: ReadonlySet<number>,
): MeasureStep[] {
  const { sends, counts } = consoleLayout(kind)
  const targetOdd =
    bus === undefined ? undefined : bus % 2 === 1 ? bus : bus - 1
  const steps: MeasureStep[] = []
  for (let n = 1; n <= sends; n++) {
    const odd = n % 2 === 1 ? n : n - 1
    const pairLinked = n <= counts.bus && linked.has(odd)
    if (n === bus || (pairLinked && odd === targetOdd)) continue
    if (pairLinked && n !== odd) continue
    steps.push(
      kind === 'xair'
        ? {
            address: `${ch}/mix/${pad2(n)}/level`,
            value: OFF_DB,
            purpose: `send ${n} off`,
          }
        : {
            address: `${ch}/mix/${pad2(n)}/on`,
            value: false,
            purpose: `send ${n} off`,
          },
    )
  }
  return steps
}

/**
 * Where the stimulus channel goes: exactly one speaker feed (its main side,
 * the centre, or its bus at unity) and nothing else. A linked bus pair
 * (`linked`: its odd numbers) shares one send, so that send is written once
 * and hard-panned to the speaker's side; the link itself is never written.
 */
export function feedSteps(
  kind: ConsoleKind,
  ch: string,
  output: MixerOutputRef,
  linked: ReadonlySet<number>,
): Feed {
  let feed: Feed
  if (output.kind.startsWith('main-')) {
    feed = mainFeed(kind, ch, output)
  } else if (output.kind === 'bus') {
    const buses = consoleLayout(kind).counts.bus
    const bus = output.number ?? 0
    if (bus < 1 || bus > buses)
      throw new MixingInputError(`Bus must be 1-${buses}`)
    feed = busFeed(kind, ch, bus, linked)
  } else {
    throw new MixingInputError(
      `Speakers fed by "${output.kind}" can't be routed automatically: feed the test signal to them by hand, or drive them from a bus or main`,
    )
  }
  return {
    ...feed,
    steps: [
      ...otherSendsOff(kind, ch, feed.routing.bus, linked),
      ...feed.steps,
    ],
  }
}

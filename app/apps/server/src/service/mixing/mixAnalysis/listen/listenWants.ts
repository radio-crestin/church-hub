import { pad2 } from '@church-hub/mixer-osc'

import { mixSourceOf } from './mixSourceOf'
import type { ListenPoint, ListenSource, ListenWant } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { OutputFamily, OutputOption } from '../../rooms/outputs/types'
import type { MixerOutputRef, PhysicalPort, Room } from '../../rooms/types'
import { channelLabel } from '../channelLabel'
import { X32_TAP_OF } from '../taps/x32TapOf'

/** What the console and the room are now, for turning what was asked into what the routing can bring. */
export interface ListenContext {
  family: OutputFamily
  consoleId: string | undefined
  names: Record<string, string>
  /** The console's mixes and sockets with their names and feeds (liveOutputs). */
  outputs: OutputOption[]
  room: Room
}

const X32_TAPS: Record<ListenPoint, string[]> = {
  socket: [],
  ...tapLists(X32_TAP_OF),
}
const XAIR_TAPS: Record<ListenPoint, string[]> = {
  socket: ['AIN'],
  input: ['IN'],
  'pre-eq': ['PREEQ'],
  'post-eq': ['POSTEQ'],
  'pre-fader': ['PRE'],
  'post-fader': ['POST'],
}
/** No point asked: a channel as its processing leaves it, before the fader, as a solo gives it; else the nearest to that. */
const NEAREST: ListenPoint[] = [
  'pre-fader',
  'post-fader',
  'post-eq',
  'pre-eq',
  'input',
]

/** A mix is taken after its fader, as it leaves for the speaker. */
const MIX_TAPS = ['POST', 'PRE', 'EQ->', '<-EQ', 'IN/LC']

/** One source asked for, as the sounds to bring: Main is two (L and R), everything else one. */
export function listenWants(
  source: ListenSource,
  context: ListenContext,
): ListenWant[] {
  const mix = (ref: Pick<MixerOutputRef, 'kind' | 'number'>, goesTo?: string) =>
    mixWant(ref, context, goesTo)
  if (source.channel !== undefined) return [channelWant(source, context)]
  if (source.main) return [mix({ kind: 'main-l' }), mix({ kind: 'main-r' })]
  if (source.bus !== undefined)
    return [mix({ kind: 'bus', number: source.bus })]
  if (source.matrix !== undefined)
    return [mix({ kind: 'matrix', number: source.matrix })]
  if (source.output) return [socketWant(source.output, context)]
  return speakerWants(source.speaker as string, context)
}

function channelWant(
  { channel = 0, point }: ListenSource,
  { family, names }: ListenContext,
): ListenWant {
  const last = family === 'x32' ? 32 : 16
  if (channel > last) {
    throw new MixingInputError(`This console's channels are 1-${last}.`)
  }
  const taps = family === 'x32' ? X32_TAPS : XAIR_TAPS
  return {
    label: channelLabel(channel, names),
    channel,
    source: family === 'x32' ? 25 + channel : channel - 1,
    taps: point ? taps[point] : NEAREST.flatMap((p) => taps[p]),
    orSocket: point === undefined || point === 'socket',
  }
}

function mixWant(
  ref: Pick<MixerOutputRef, 'kind' | 'number'>,
  { family, outputs }: ListenContext,
  goesTo?: string,
): ListenWant {
  const source = mixSourceOf(family, ref)
  const option = outputs.find(
    (o) =>
      o.group !== 'physical' &&
      o.ref.kind === ref.kind &&
      (o.ref.number ?? 0) === (ref.number ?? 0),
  )
  if (source === null || !option) {
    throw new MixingInputError(
      `This console has no ${ref.kind.replace('-', ' ')} ${ref.number ?? ''}`.trim() +
        `: ${family === 'x32' ? 'it has Main L/R/C, Bus 1-16 and Matrix 1-6' : 'it has Main L/R and Bus 1-6, and no matrices'}.`,
    )
  }
  return {
    label: option.label,
    ...(goesTo && { goesTo }),
    source,
    taps: family === 'x32' ? MIX_TAPS : ['POST'],
  }
}

/** A socket: on an X32 exactly what that output sends; on an X Air the mix that feeds it. */
function socketWant(
  port: PhysicalPort,
  context: ListenContext,
  goesTo?: string,
): ListenWant {
  const option = context.outputs.find(
    (o) =>
      o.ref.physical?.port === port.port &&
      o.ref.physical.number === port.number,
  )
  if (!option) {
    throw new MixingInputError(
      `This console has no ${port.port} output ${port.number} (room_list_outputs lists them).`,
    )
  }
  const to = goesTo ? `${goesTo} (${socketName(option)})` : socketName(option)
  if (context.family === 'x32') {
    const base = port.port === 'local' ? 'main' : port.port
    return {
      label: option.feeds ?? option.label,
      goesTo: to,
      source: 0,
      taps: [],
      output: `/outputs/${base}/${pad2(port.number)}`,
    }
  }
  if (!option.feeds) {
    throw new MixingInputError(
      `${option.label}: a listen brings mixes and channels of an X Air. Ask for the channel that feeds it.`,
    )
  }
  return mixWant(option.ref, context, to)
}

/** What a speaker of the room gets: its socket's feed, else its mix. */
function speakerWants(wanted: string, context: ListenContext): ListenWant[] {
  const { speakers } = context.room
  const same = (text: string) =>
    text.trim().toLowerCase() === wanted.trim().toLowerCase()
  const speaker = speakers.find((s) => same(s.id) || same(s.name))
  if (!speaker) {
    throw new MixingInputError(
      `No speaker "${wanted}" in the room${speakers.length ? `: ${speakers.map((s) => s.name).join(', ')}` : ' (none is set up yet)'}. Ask for an output or a bus instead (room_list_outputs lists them).`,
    )
  }
  const { output, name } = speaker
  if (!output) {
    throw new MixingInputError(
      `"${name}" has no output chosen yet (room_set_speaker), so what feeds it isn't known: ask which output it is on, or listen to the output or bus itself.`,
    )
  }
  if (output.deviceId && output.deviceId !== context.consoleId) {
    throw new MixingInputError(
      `"${name}" is fed by another mixer than the connected one: connect that one to listen to it.`,
    )
  }
  if (output.kind === 'usb-interface') {
    throw new MixingInputError(
      `"${name}" is fed by a sound card of this computer, not by the mixer.`,
    )
  }
  if (output.physical) return [socketWant(output.physical, context, name)]
  if (output.kind === 'main-lr')
    return [
      mixWant({ kind: 'main-l' }, context, name),
      mixWant({ kind: 'main-r' }, context, name),
    ]
  return [mixWant(output, context, name)]
}

/** "Out 9 ← Bus 3" → "Out 9" */
const socketName = (option: OutputOption) =>
  option.label.split(/ [←(]/)[0] ?? option.label

function tapLists(taps: typeof X32_TAP_OF) {
  return Object.fromEntries(
    Object.entries(taps).map(([point, tap]) => [point, [tap]]),
  ) as Record<Exclude<ListenPoint, 'socket'>, string[]>
}

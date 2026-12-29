import { wingPreampOf } from '@church-hub/mixer-osc'

import type { LiveInput } from './liveInput'
import { x32SourceLabel } from './x32SourceLabel'
import type { ConsoleSession } from '../console/consoleSession'
import { currentValue } from '../console/currentValue'
import { mixingLogger } from '../logger'
import { readWingSource } from '../routing/wing/readWingSource'
import { wingSourceName } from '../routing/wing/wingSource'

const pad2 = (n: number) => String(n).padStart(2, '0')
const pad3 = (n: number) => String(n).padStart(3, '0')

const toNumber = (value: string | number | undefined) =>
  value === undefined || Number.isNaN(Number(value)) ? undefined : Number(value)

const isOn = (value: string | number | undefined) =>
  value === undefined ? undefined : value === 'ON' || value === 1

/** A value the console may not have (an older firmware, a model without it): undefined, logged. */
async function read(
  session: ConsoleSession,
  address: string,
): Promise<string | number | undefined> {
  try {
    return await currentValue(session, address)
  } catch (error) {
    mixingLogger.debug('The console has no value here', {
      address,
      error: String(error),
    })
    return undefined
  }
}

/** Where a channel's signal comes from, and the preamp behind it. */
async function patchOf(
  session: ConsoleSession,
  channel: number,
): Promise<
  Pick<LiveInput, 'source' | 'input' | 'note'> & { headamp?: string }
> {
  const ch = `/ch/${pad2(channel)}`
  if (session.address.kind === 'wing') {
    const source = await readWingSource(channel, (address) =>
      read(session, address),
    )
    if (!source) return { source: 'off' }
    const preamp = wingPreampOf(source.group, source.input)
    return {
      source: wingSourceName(source),
      ...(source.group === 'LCL' && { input: source.input }),
      ...(preamp !== null && { headamp: `/headamp/${pad3(preamp)}` }),
    }
  }
  if (session.address.kind !== 'xair') {
    const index = toNumber(await read(session, `${ch}/config/source`))
    if (index === undefined) return {}
    const local = index >= 1 && index <= 32
    return {
      source: x32SourceLabel(index),
      ...(local && { input: index, headamp: `/headamp/${pad3(index - 1)}` }),
    }
  }
  if (isOn(await read(session, `${ch}/preamp/rtnsw`))) {
    const rtn = String((await read(session, `${ch}/config/rtnsrc`)) ?? '')
    const usb = /(\d+)/.exec(rtn)?.[1]
    return { source: `USB ${usb ? Number(usb) : channel}` }
  }
  const socket = (await read(session, `${ch}/config/insrc`)) as
    | string
    | undefined
  if (socket === undefined)
    return {
      note: "The console did not report this channel's input patch: gain and phantom not read.",
    }
  const input = /^In(\d+)$/.exec(socket)?.[1]
  if (socket === 'L' || socket === 'R') return { source: `Aux ${socket}` }
  if (!input) return { source: 'off' }
  return {
    source: `In ${Number(input)}`,
    input: Number(input),
    headamp: `/headamp/${pad2(Number(input))}`,
  }
}

/**
 * The console's input channels now: each one's name, what it takes its
 * signal from (on an X Air or a WING any channel can take any socket, so Ch N is not
 * always In N) and its preamp (gain, phantom), read through the input patch.
 * Asked for only when someone opens the input list: no traffic otherwise.
 */
export async function readLiveInputs(
  session: ConsoleSession,
  channelCount: number,
): Promise<LiveInput[]> {
  const inputs: LiveInput[] = []
  for (let channel = 1; channel <= channelCount; channel++) {
    const name = await read(session, `/ch/${pad2(channel)}/config/name`)
    const { headamp, ...patch } = await patchOf(session, channel)
    const gainDb = headamp
      ? toNumber(await read(session, `${headamp}/gain`))
      : undefined
    const phantom = headamp
      ? isOn(await read(session, `${headamp}/phantom`))
      : undefined
    const label = `Ch ${channel}${name ? ` '${name}'` : ''}${patch.source ? ` ← ${patch.source}` : ''}`
    inputs.push({
      channel,
      label,
      ...(name && { name: String(name) }),
      ...patch,
      ...(gainDb !== undefined && { gainDb }),
      ...(phantom !== undefined && { phantom }),
    })
  }
  return inputs.map((entry) => {
    const others = inputs
      .filter((o) => o !== entry && entry.input && o.input === entry.input)
      .map((o) => o.channel)
    return others.length ? { ...entry, sharesInputWith: others } : entry
  })
}

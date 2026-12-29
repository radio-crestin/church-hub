import { channelHeadamp } from '../../console/channelHeadamp'
import { currentSession } from '../../console/consoleConnection'
import type { ConsoleSession } from '../../console/consoleSession'
import { currentValue } from '../../console/currentValue'
import { mixingLogger } from '../../logger'

const pad = (n: number, width: number) => String(n).padStart(width, '0')

/** A value the console reports, or undefined when it can't say (logged). */
async function read(address: string): Promise<string | number | undefined> {
  const session = currentSession()
  if (!session) return undefined
  try {
    return await currentValue(session, address)
  } catch (error) {
    mixingLogger.debug('A line-check read failed', {
      address,
      error: String(error),
    })
    return undefined
  }
}

const numberOf = (value: string | number | undefined) =>
  value === undefined || Number.isNaN(Number(value)) ? undefined : Number(value)

/**
 * A channel's preamp gain in dB, through its patch: the X32's headamp of its
 * source (1-32 are the local inputs), the X Air's headamp of its socket (none
 * while it plays a USB return). Undefined when the console can't say.
 */
export async function channelGainDb(
  channel: number,
): Promise<number | undefined> {
  const kind = currentSession()?.address.kind
  if (!kind) return undefined
  const ch = `/ch/${pad(channel, 2)}`
  if (kind === 'xair') {
    const usb = await read(`${ch}/preamp/rtnsw`)
    if (usb === 'ON' || usb === 1) return undefined
    const socket = /^In0*(\d+)$/.exec(String(await read(`${ch}/config/insrc`)))
    return socket
      ? numberOf(await read(`/headamp/${pad(Number(socket[1]), 2)}/gain`))
      : undefined
  }
  if (kind === 'wing') {
    const preamp = await channelHeadamp(
      currentSession() as ConsoleSession,
      channel,
    )
    return preamp === null
      ? undefined
      : numberOf(await read(`/headamp/${pad(preamp, 3)}/gain`))
  }
  const source = numberOf(await read(`${ch}/config/source`))
  if (source === undefined || source < 1 || source > 32) return undefined
  return numberOf(await read(`/headamp/${pad(source - 1, 3)}/gain`))
}

/** The X32's and the WING's digital trim on top of the gain (±18 dB); the X Air has none on an analog input. */
export async function channelTrimDb(
  channel: number,
): Promise<number | undefined> {
  const kind = currentSession()?.address.kind
  if (!kind || kind === 'xair') return kind ? 0 : undefined
  return numberOf(await read(`/ch/${pad(channel, 2)}/preamp/trim`))
}

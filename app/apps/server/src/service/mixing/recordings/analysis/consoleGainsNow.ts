import type { InputGain } from './gainTypes'
import { channelHeadamp } from '../../console/channelHeadamp'
import { consoleLayout } from '../../console/consoleLayout'
import type { ConsoleSession } from '../../console/consoleSession'
import { currentValue } from '../../console/currentValue'

/** Today's preamp and gain of each channel, read from the connected console. */
export async function consoleGainsNow(
  session: ConsoleSession,
  channels: number[],
): Promise<Map<number, InputGain>> {
  const layout = consoleLayout(session.address.kind)
  const gains = new Map<number, InputGain>()
  for (const channel of channels) {
    if (channel > layout.counts.channel) continue
    const input = await channelHeadamp(session, channel)
    if (input === null) continue
    const gain = Number(
      await currentValue(session, `/${layout.headampId(input)}/gain`),
    )
    gains.set(channel, {
      input,
      ...(Number.isFinite(gain) && { gainDb: gain }),
    })
  }
  return gains
}

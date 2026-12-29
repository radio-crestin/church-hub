import { wingPreampOf } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import { currentValue } from './currentValue'
import { readWingSource } from '../routing/wing/readWingSource'

/** X Air's aux in: its two line inputs are preamps 17 and 18. */
const XAIR_AUX = { L: 17, R: 18 } as const

/**
 * The preamp a channel takes: on an X Air its input socket (insrc: In05 →
 * 5, L/R → 17/18, OFF → none); on a WING that of its source, when it has one
 * (a local input, a stagebox's); on an X32, the local input of the same
 * number (preamp 000 feeds channel 1, as its default routing has it).
 */
export async function channelHeadamp(
  session: ConsoleSession,
  channel: number,
): Promise<number | null> {
  if (session.address.kind === 'wing') {
    const source = await readWingSource(channel, (address) =>
      currentValue(session, address),
    )
    return source && wingPreampOf(source.group, source.input)
  }
  if (session.address.kind !== 'xair') return channel - 1
  const socket = String(
    await currentValue(
      session,
      `/ch/${String(channel).padStart(2, '0')}/config/insrc`,
    ),
  )
  if (socket === 'L' || socket === 'R') return XAIR_AUX[socket]
  const input = /^In(\d+)$/.exec(socket)?.[1]
  return input ? Number(input) : null
}

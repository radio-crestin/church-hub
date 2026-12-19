import { readNumber } from './readNumber'
import type { ChannelRead } from './types'

export interface EqBand {
  band: number
  /** LCut, LShv, PEQ, VEQ, HShv, HCut. */
  type: string
  hz: number
  db: number
  q: number
}

/** The channel's EQ bands (4 on a channel, up to 6 on an X32 bus), as `read` sets them. */
export function eqBands(read: ChannelRead): EqBand[] {
  const bands: EqBand[] = []
  for (let band = 1; read(`eq/${band}/type`) !== undefined; band++) {
    bands.push({
      band,
      type: String(read(`eq/${band}/type`)),
      hz: readNumber(read, `eq/${band}/f`, 1000),
      db: readNumber(read, `eq/${band}/g`),
      q: readNumber(read, `eq/${band}/q`, 2),
    })
  }
  return bands
}

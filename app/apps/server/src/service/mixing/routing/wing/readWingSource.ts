import { wingAddress } from './wingRoutingAddresses'
import {
  type WingSource,
  wingConnectionInUse,
  wingSourceAt,
} from './wingSource'

/** What a WING's channel takes now (its main source, or its alternative one while it is switched to it), read by `read`. */
export async function readWingSource(
  channel: number,
  read: (address: string) => Promise<string | number | undefined>,
): Promise<WingSource | null> {
  const values: Record<string, string | number> = {}
  for (const address of [
    wingAddress.playsAlternative(channel),
    ...Object.values(wingAddress.source(channel)),
    ...Object.values(wingAddress.alternative(channel)),
  ]) {
    const value = await read(address)
    if (value !== undefined) values[address] = value
  }
  return wingSourceAt(values, wingConnectionInUse(values, channel))
}

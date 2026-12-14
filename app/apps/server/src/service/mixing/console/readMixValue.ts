import { connectedSession } from './consoleConnection'
import type { ConsoleSession } from './consoleSession'
import { mixValueAddress } from './mixValueAddress'
import type { MixValue } from '../types'

/** A console value as a mix value holds it: `on` as a boolean, `level` in dB. */
export const fromConsole = (
  param: MixValue['param'],
  value: string | number,
) => (param === 'on' ? value === 'ON' : Number(value))

/** What the console has at an address: the strip cache, else asked (sends aren't cached). */
export async function currentValue(session: ConsoleSession, address: string) {
  const known = session.values.get(address)
  if (known !== undefined) return known
  return (await session.driver.getParameter(address)).value
}

/** What the connected console has for a mix value's target and param (its own value is ignored). */
export async function readMixValue(value: MixValue): Promise<boolean | number> {
  const session = connectedSession()
  const address = mixValueAddress(session.address.kind, value)
  return fromConsole(value.param, await currentValue(session, address))
}

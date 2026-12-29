import { WING_PORT, X32_PORT, XAIR_PORT } from '@church-hub/mixer-osc'

import { discoverConsoles } from '../../console/discoverConsoles'
import { MixingInputError } from '../../console/mixingErrors'
import type { ConsoleAddress } from '../../types'

const PORTS = { x32: X32_PORT, xair: XAIR_PORT, wing: WING_PORT }

/**
 * A console's address from AI Mixing's inputs: `mock` and `practice` are the
 * practice mixer; `auto` asks the address which console answers.
 */
export async function consoleAddressOf(input: {
  deviceType: 'auto' | 'x32' | 'xair' | 'wing' | 'mock' | 'practice'
  ip?: string
  port?: number
}): Promise<ConsoleAddress> {
  const { deviceType, port } = input
  if (deviceType === 'mock' || deviceType === 'practice') {
    return { kind: 'practice', host: 'practice', port: 0 }
  }
  const host = input.ip?.trim()
  if (!host) throw new MixingInputError("`ip` is the console's IP address")
  if (deviceType !== 'auto') {
    return { kind: deviceType, host, port: port ?? PORTS[deviceType] }
  }
  const [found] = await discoverConsoles({ host, port })
  if (!found) {
    throw new MixingInputError(
      `No X32, X Air or WING answered at ${host}: check it is on and on this network, or give its deviceType`,
    )
  }
  return { kind: found.kind, host: found.host, port: found.port }
}

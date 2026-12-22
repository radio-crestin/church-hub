import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { FIREWALL_SCRIPT } from './firewallScript'
import { createLogger } from '../../utils/logger'
import { getExternalInterfaces } from '../network'

const logger = createLogger('lan-access')
const run = promisify(execFile)

/**
 * Whether Windows' firewall keeps phones on the church network from this
 * program. Null when it can't be told (no rule yet, or the rules can't be
 * read), so nobody is told the way is free.
 */
export async function isFirewallBlocking(): Promise<boolean | null> {
  try {
    const { stdout } = await run(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', FIREWALL_SCRIPT],
      {
        timeout: 15_000,
        windowsHide: true,
        env: {
          ...process.env,
          CHURCH_HUB_PROGRAM: process.execPath,
          CHURCH_HUB_NETWORK: getExternalInterfaces()[0]?.name ?? '',
        },
      },
    )
    const answer = stdout.trim()
    if (answer === 'blocked') return true
    if (answer === 'allowed') return false
    if (answer === 'unknown') return null
    throw new Error(`unexpected answer "${answer}"`)
  } catch (error) {
    logger.warning(`Firewall rules not read: ${error}`)
    return null
  }
}

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { createLogger } from '../../utils/logger'

const logger = createLogger('lan-access')
const run = promisify(execFile)

/**
 * Whether an enabled inbound Block rule of Windows' firewall covers this
 * program on the network it is on now: what "Cancel" in its "allow on
 * networks" dialog leaves behind. Property values (Block, Inbound, Private)
 * are the same in every Windows language.
 */
const SCRIPT = `
$ErrorActionPreference = 'Stop'
$categories = @(Get-NetConnectionProfile | ForEach-Object { ([string]$_.NetworkCategory) -replace 'DomainAuthenticated', 'Domain' })
$rules = @(Get-NetFirewallApplicationFilter -Program $env:CHURCH_HUB_PROGRAM -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { [string]$_.Enabled -eq 'True' -and [string]$_.Direction -eq 'Inbound' -and [string]$_.Action -eq 'Block' })
$blocking = @($rules | Where-Object { $ruleProfile = [string]$_.Profile; $ruleProfile -eq 'Any' -or @($categories | Where-Object { $ruleProfile -match $_ }).Count -gt 0 })
if ($blocking.Count -gt 0) { 'blocked' } else { 'allowed' }
`

export async function isFirewallBlocking(): Promise<boolean> {
  try {
    const { stdout } = await run(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', SCRIPT],
      {
        timeout: 15_000,
        windowsHide: true,
        env: { ...process.env, CHURCH_HUB_PROGRAM: process.execPath },
      },
    )
    return stdout.trim() === 'blocked'
  } catch (error) {
    logger.warning(`Firewall rules not read: ${error}`)
    return false
  }
}

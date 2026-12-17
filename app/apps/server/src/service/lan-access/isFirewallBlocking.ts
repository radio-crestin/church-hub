import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { createLogger } from '../../utils/logger'

const logger = createLogger('lan-access')
const run = promisify(execFile)

/**
 * Whether an enabled inbound Block rule of Windows' firewall covers this
 * program on the network it is on now: what "Cancel" in its "allow on
 * networks" dialog leaves behind. The rule's program is compared as a full
 * path, ignoring case and expanding %ProgramFiles%-style variables, as Windows
 * does. Property values (Block, Inbound, Private) are the same in every
 * Windows language.
 */
const SCRIPT = `
$ErrorActionPreference = 'Stop'
$categories = @(Get-NetConnectionProfile | ForEach-Object { ([string]$_.NetworkCategory) -replace 'DomainAuthenticated', 'Domain' })
$program = [IO.Path]::GetFullPath($env:CHURCH_HUB_PROGRAM)
$rules = @(Get-NetFirewallRule -Direction Inbound -Action Block -Enabled True -ErrorAction SilentlyContinue | Where-Object { $ruleProgram = [string]($_ | Get-NetFirewallApplicationFilter).Program; try { $ruleProgram -and $ruleProgram -ne 'Any' -and [IO.Path]::GetFullPath([Environment]::ExpandEnvironmentVariables($ruleProgram)) -ieq $program } catch { $false } })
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

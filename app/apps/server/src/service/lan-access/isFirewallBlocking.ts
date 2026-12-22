import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { createLogger } from '../../utils/logger'

const logger = createLogger('lan-access')
const run = promisify(execFile)

/**
 * Whether an enabled inbound Block rule of Windows' firewall covers this
 * program on a network it is on now: what "Cancel" in its "allow on
 * networks" dialog leaves behind. The rules are read through the firewall's
 * COM interface, open to every user: Get-NetFirewallRule refuses one who
 * isn't an administrator. Its values are numbers, the same in every Windows
 * language: direction 1 is inbound, action 0 is Block, and a rule's profiles
 * and the current ones are bit masks (domain 1, private 2, public 4). The
 * rule's program is compared as a full path, ignoring case and expanding
 * %ProgramFiles%-style variables, as Windows does.
 */
const SCRIPT = `
$ErrorActionPreference = 'Stop'
$program = [IO.Path]::GetFullPath($env:CHURCH_HUB_PROGRAM)
$policy = New-Object -ComObject HNetCfg.FwPolicy2
$current = $policy.CurrentProfileTypes
$rules = @($policy.Rules)
if ($rules.Count -eq 0) { throw 'no firewall rule is readable' }
$blocking = @($rules | Where-Object {
  $_.Enabled -and $_.Direction -eq 1 -and $_.Action -eq 0 -and $_.ApplicationName -and ($_.Profiles -band $current)
} | Where-Object {
  try { [IO.Path]::GetFullPath([Environment]::ExpandEnvironmentVariables($_.ApplicationName)) -ieq $program } catch { $false }
})
if ($blocking.Count -gt 0) { 'blocked' } else { 'allowed' }
`

/** Null when the rules can't be read, so nobody is told the way is free. */
export async function isFirewallBlocking(): Promise<boolean | null> {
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
    const answer = stdout.trim()
    if (answer === 'blocked') return true
    if (answer === 'allowed') return false
    throw new Error(`unexpected answer "${answer}"`)
  } catch (error) {
    logger.warning(`Firewall rules not read: ${error}`)
    return null
  }
}

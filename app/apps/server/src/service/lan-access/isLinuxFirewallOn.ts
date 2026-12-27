import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** Where ufw (Ubuntu, Mint, Debian) says whether it is on; anyone may read it. */
const UFW_SETTINGS = '/etc/ufw/ufw.conf'

/**
 * Whether this Linux computer has a firewall on, ufw or firewalld (Fedora,
 * openSUSE). Which ports it lets in, only root may read.
 */
export async function isLinuxFirewallOn(
  ufwSettings = UFW_SETTINGS,
): Promise<boolean> {
  const ufw = await readFile(ufwSettings, 'utf8').catch(() => '')
  if (/^ENABLED=yes/m.test(ufw)) return true
  return run('systemctl', ['is-active', '--quiet', 'firewalld'], {
    timeout: 5_000,
  }).then(
    () => true,
    () => false,
  )
}

// TEMPORARY (T-452): GitHub's Windows runs only the web page check, with and
// without the proxy, before it installs anything; every other job ends here.
import { spawnSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

if (process.env.CI && process.platform === 'win32' && process.env.GITHUB_JOB === 'e2e') {
  const tauri = fileURLToPath(new URL('../tauri/', import.meta.url))
  const cwd = `${tauri}crates/web-page-check`
  copyFileSync(`${tauri}Cargo.lock`, `${cwd}/Cargo.lock`)
  const addresses = Object.values(os.networkInterfaces())
    .flatMap((of) => of ?? [])
    .filter(({ internal }) => !internal)
    .map(({ address, family }) => ({ address: address.split('%')[0] as string, family }))
  const v4 = addresses.filter(({ family }) => family === 'IPv4').map(({ address }) => address)
  const name = os.hostname().toLowerCase()
  const hosts = [
    ...['localhost', 'localhost.', 'here.localhost', '127.0.0.3', '0.0.0.0'],
    ...['[::1]', '[::]', '[::ffff:127.0.0.1]', '127.0.0.1.nip.io'],
    ...[name, `${name}.`, `${name}.local`],
    ...addresses.map(({ address, family }) => (family === 'IPv6' ? `[${address}]` : address)),
    ...v4.flatMap((address) => [`[::ffff:${address}]`, `${address}.nip.io`]),
  ]
  process.stdout.write(`trial hosts ${hosts.join(' ')}\n`)
  for (const TRIAL of ['proxy', 'without', 'proxy']) {
    const { status } = spawnSync('cargo', ['run', '--quiet'], {
      cwd,
      env: {
        ...process.env,
        TRIAL,
        TRIAL_HOSTS: hosts.join(','),
        TRIAL_BIND: addresses.map(({ address }) => address).join(','),
      },
      stdio: 'inherit',
      timeout: 20 * 60_000,
    })
    process.stdout.write(`trial ${TRIAL} ended with ${status}\n`)
  }
}
if (process.env.CI) process.exit(1)

import { execFile } from 'node:child_process'
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * What Church Hub makes of Windows' answer about its firewall rules
 * (CH-352): a refusal once read as "no rule blocks", so the app said phones
 * could come in while the firewall kept them out. Whatever goes wrong, the
 * answer is "unknown" (null), never "not blocked". A stand-in
 * powershell.exe answers; the rules themselves are read on a real Windows.
 */

const run = promisify(execFile)
const READING = fileURLToPath(
  new URL('./helpers/firewall-reading.ts', import.meta.url),
)

const ANSWERS: { name: string; script: string | null; reading: string }[] = [
  { name: 'blocked', script: 'echo blocked', reading: 'true' },
  { name: 'allowed', script: 'echo allowed', reading: 'false' },
  { name: 'no rule yet', script: 'echo unknown', reading: 'null' },
  {
    name: 'access denied',
    script: 'echo "Access is denied." >&2; exit 1',
    reading: 'null',
  },
  {
    name: 'an answer, then a failure',
    script: 'echo allowed; exit 1',
    reading: 'null',
  },
  { name: 'no answer at all', script: 'exit 0', reading: 'null' },
  {
    name: 'something else printed',
    script: 'echo "not allowed"',
    reading: 'null',
  },
  { name: 'no PowerShell', script: null, reading: 'null' },
  { name: 'PowerShell hanging', script: 'exec sleep 60', reading: 'null' },
]

test('the firewall reads as blocked or not only on a clear answer; anything else is unknown', async () => {
  // Windows runs only a real .exe under that name.
  test.skip(process.platform === 'win32', 'the stand-in is a shell script')
  test.setTimeout(60_000)
  const folder = makeTempDir('church-hub-firewall-')
  try {
    const readings = await Promise.all(
      ANSWERS.map(async ({ name, script }, index) => {
        const bin = join(folder, String(index))
        mkdirSync(bin)
        if (script) {
          const powershell = join(bin, 'powershell.exe')
          writeFileSync(powershell, `#!/bin/sh\n${script}\n`)
          chmodSync(powershell, 0o755)
        }
        const { stdout } = await run('bun', [READING], {
          env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
          timeout: 50_000,
        })
        return [name, stdout.match(/^reading=(.*)$/m)?.[1]]
      }),
    )
    expect(Object.fromEntries(readings)).toEqual(
      Object.fromEntries(ANSWERS.map(({ name, reading }) => [name, reading])),
    )
  } finally {
    removeTempDir(folder)
  }
})

/** ufw's settings file, what systemctl says of firewalld, and the reading. */
const LINUX_FIREWALLS = [
  { name: 'ufw on', ufw: 'ENABLED=yes', firewalld: 3, reading: 'true' },
  { name: 'ufw off', ufw: 'ENABLED=no', firewalld: 3, reading: 'false' },
  { name: 'firewalld on', ufw: null, firewalld: 0, reading: 'true' },
  { name: 'no firewall', ufw: null, firewalld: 3, reading: 'false' },
]

test('a Linux firewall that is on is found, ufw or firewalld', async () => {
  test.skip(process.platform === 'win32', 'the stand-in is a shell script')
  const folder = makeTempDir('church-hub-linux-firewall-')
  const reading = fileURLToPath(
    new URL('./helpers/linux-firewall-reading.ts', import.meta.url),
  )
  try {
    const readings = await Promise.all(
      LINUX_FIREWALLS.map(async ({ name, ufw, firewalld }, index) => {
        const bin = join(folder, String(index))
        mkdirSync(bin)
        const systemctl = join(bin, 'systemctl')
        writeFileSync(systemctl, `#!/bin/sh\nexit ${firewalld}\n`)
        chmodSync(systemctl, 0o755)
        const settings = join(bin, 'ufw.conf')
        if (ufw) writeFileSync(settings, `# ufw\n${ufw}\nLOGLEVEL=low\n`)
        const { stdout } = await run('bun', [reading, settings], {
          env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
          timeout: 50_000,
        })
        return [name, stdout.match(/^reading=(.*)$/m)?.[1]]
      }),
    )
    expect(Object.fromEntries(readings)).toEqual(
      Object.fromEntries(
        LINUX_FIREWALLS.map(({ name, reading }) => [name, reading]),
      ),
    )
  } finally {
    removeTempDir(folder)
  }
})

import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * The agents' Python and Rust when the app moved to another CPU (CH-416): the
 * Intel version of Church Hub on an Apple silicon Mac downloaded Intel ones,
 * and the Apple version kept starting them through Rosetta, which macOS 28 no
 * longer has. Now neither counts as ready, nothing of them is started, and
 * Python installs again by itself with the libraries agents had added.
 *
 * "Another CPU" is a file whose header says so, and uv is a stand-in script
 * that makes the venv without the network.
 */

test.skip(
  process.platform === 'win32',
  'the uv stand-in is a shell script; the move happens on Macs only',
)

const server = new ExtraServer()
test.afterAll(() => server.dispose())

/** A Mach-O header for the CPU this test does not run on. */
function writeForeignProgram(file: string) {
  const header = Buffer.alloc(512)
  header.writeUInt32LE(0xfeedfacf, 0)
  header.writeUInt32LE(process.arch === 'arm64' ? 0x01000007 : 0x0100000c, 4)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, header, { mode: 0o755 })
}

/** Answers what the install asks of uv, and logs what it was asked for. */
function writeUvStandIn(file: string, log: string) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(
    file,
    `#!/bin/sh
echo "$*" >> "${log}"
case "$1 $2" in
  "venv "*)
    mkdir -p "$2/bin" "$2/site-packages"
    printf '#!/bin/sh\\necho "%s/site-packages"\\n' "$2" > "$2/bin/python"
    chmod 755 "$2/bin/python" ;;
  "pip list") echo '[{"name":"numpy","version":"2.0.0"}]' ;;
esac
`,
  )
  chmodSync(file, 0o755)
}

async function tool<T>(
  api: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await api.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

type Env = { status: string; error?: string }

test('Python and Rust left by the Intel version are not used, and Python installs again with the added libraries', async () => {
  // Installs are turned off on this computer.
  await server.start()
  const before = await server.adminRequest()
  await tool(before, 'app_python_settings', { allowed: false })
  await before.dispose()
  await server.stop()

  const mixing = join(server.dataDir, 'mixing')
  const python = join(mixing, 'python')
  const venvPython = join(python, 'venv', 'bin', 'python')
  const oldInterpreter = join(python, 'pythons', 'cpython-old', 'python3')
  const uvLog = join(server.dataDir, 'uv.log')
  const uv = join(server.dataDir, 'uv-stand-in')
  const at = new Date().toISOString()
  writeForeignProgram(venvPython)
  writeForeignProgram(oldInterpreter)
  writeForeignProgram(join(mixing, 'rust', 'cargo', 'bin', 'cargo'))
  writeUvStandIn(uv, uvLog)
  writeFileSync(
    join(python, 'packages.json'),
    JSON.stringify([{ spec: 'madmom', use: 'beats', addedAt: at }]),
  )
  writeFileSync(
    join(python, 'state.json'),
    JSON.stringify({
      status: 'ready',
      python: venvPython,
      versions: {},
      failed: [],
      updatedAt: at,
    }),
  )
  writeFileSync(
    join(mixing, 'rust', 'state.json'),
    JSON.stringify({ status: 'ready', version: 'rustc 1.0', updatedAt: at }),
  )

  await server.start({ CHURCH_HUB_UV: uv })
  const api = await server.adminRequest()
  try {
    for (const name of ['python_env', 'rust_env']) {
      const env = await tool<Env>(api, name)
      expect(env.status, name).toBe('failed')
      expect(env.error, name).toContain('another kind of processor')
    }
    // Installs are off, so nothing was removed either.
    expect(existsSync(oldInterpreter)).toBe(true)

    await tool(api, 'app_python_settings', { allowed: true })
    await expect
      .poll(async () => (await tool<Env>(api, 'python_env')).status, {
        timeout: 30_000,
      })
      .toBe('ready')
    expect(readFileSync(venvPython, 'utf8')).toContain('#!/bin/sh')
    expect(existsSync(oldInterpreter)).toBe(false)
    expect(readFileSync(uvLog, 'utf8')).toMatch(/pip install .* madmom\n/)
  } finally {
    await api.dispose()
  }
})
